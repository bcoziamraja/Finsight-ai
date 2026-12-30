
import os
import re
import gc
import time
import heapq
import numpy as np

from dotenv import load_dotenv
from google import genai
from sqlalchemy.orm import Session
from huggingface_hub import hf_hub_download
from tokenizers import Tokenizer
import onnxruntime as ort

from app.models.document_chunk import DocumentChunk


# ==================================================
# 1. CONFIGURATION
# ==================================================

load_dotenv()

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

if not GEMINI_API_KEY:
    raise ValueError("GEMINI_API_KEY is missing from environment")

client = genai.Client(api_key=GEMINI_API_KEY)

MODEL_NAME = "Xenova/all-MiniLM-L6-v2"
GEMINI_MODEL = "gemini-3.5-flash-lite"

# Memory-conscious batch settings
EMBEDDING_BATCH_SIZE = 8
DATABASE_BATCH_SIZE = 50
SEARCH_BATCH_SIZE = 100


# ==================================================
# 2. LOAD ONNX EMBEDDING MODEL
# ==================================================

_embedding_session = None
_tokenizer = None


def get_embedding_model():

    global _embedding_session, _tokenizer

    if _embedding_session is not None:
        return _embedding_session, _tokenizer

    print("Loading ONNX embedding model...")

    tokenizer_path = hf_hub_download(
        repo_id=MODEL_NAME,
        filename="tokenizer.json"
    )

    model_path = hf_hub_download(
        repo_id=MODEL_NAME,
        filename="onnx/model.onnx"
    )

    _tokenizer = Tokenizer.from_file(tokenizer_path)

    _tokenizer.enable_truncation(max_length=256)

    _tokenizer.enable_padding(
        pad_id=0,
        pad_token="[PAD]"
    )

    # Limit ONNX CPU threads to reduce resource usage.
    session_options = ort.SessionOptions()
    session_options.intra_op_num_threads = 1
    session_options.inter_op_num_threads = 1
    session_options.execution_mode = ort.ExecutionMode.ORT_SEQUENTIAL

    _embedding_session = ort.InferenceSession(
        model_path,
        sess_options=session_options,
        providers=["CPUExecutionProvider"]
    )

    print("ONNX embedding model loaded successfully")

    return _embedding_session, _tokenizer


# ==================================================
# 3. SPLIT DOCUMENT INTO CHUNKS
# ==================================================

def split_text_into_chunks(
    text,
    chunk_size=1500,
    overlap=200
):

    if not text:
        return []

    text = str(text)

    pages = re.split(
        r"--- Page (\d+) ---",
        text
    )

    chunks = []

    if len(pages) >= 3:

        for i in range(1, len(pages), 2):

            page_number = int(pages[i])
            page_text = pages[i + 1].strip()

            start = 0

            while start < len(page_text):

                end = start + chunk_size
                chunk_text = page_text[start:end]

                if chunk_text.strip():
                    chunks.append({
                        "page_number": page_number,
                        "content": chunk_text
                    })

                if end >= len(page_text):
                    break

                start = end - overlap

    else:

        start = 0

        while start < len(text):

            end = start + chunk_size
            chunk_text = text[start:end]

            if chunk_text.strip():
                chunks.append({
                    "page_number": 1,
                    "content": chunk_text
                })

            if end >= len(text):
                break

            start = end - overlap

    return chunks


# ==================================================
# 4. GENERATE EMBEDDINGS IN SMALL BATCHES
# ==================================================

def generate_embeddings(chunks, batch_size=EMBEDDING_BATCH_SIZE):

    if not chunks:
        return []

    session, tokenizer = get_embedding_model()

    clean_chunks = []

    for chunk in chunks:

        if chunk is None:
            clean_chunks.append("")

        elif isinstance(chunk, str):
            clean_chunks.append(chunk)

        else:
            clean_chunks.append(str(chunk))

    all_embeddings = []

    model_inputs = {
        item.name for item in session.get_inputs()
    }

    for start in range(0, len(clean_chunks), batch_size):

        batch = clean_chunks[start:start + batch_size]

        encodings = tokenizer.encode_batch(batch)

        input_ids = np.asarray(
            [e.ids for e in encodings],
            dtype=np.int64
        )

        attention_mask = np.asarray(
            [e.attention_mask for e in encodings],
            dtype=np.int64
        )

        inputs = {
            "input_ids": input_ids,
            "attention_mask": attention_mask
        }

        if "token_type_ids" in model_inputs:

            inputs["token_type_ids"] = np.zeros_like(
                input_ids,
                dtype=np.int64
            )

        outputs = session.run(None, inputs)

        token_embeddings = outputs[0]

        mask = attention_mask[:, :, None].astype(np.float32)

        summed = np.sum(
            token_embeddings * mask,
            axis=1
        )

        counts = np.maximum(
            mask.sum(axis=1),
            1e-9
        )

        embeddings = summed / counts

        norms = np.linalg.norm(
            embeddings,
            axis=1,
            keepdims=True
        )

        embeddings = embeddings / np.maximum(
            norms,
            1e-12
        )

        all_embeddings.extend(embeddings.tolist())

        # Release temporary batch memory.
        del encodings
        del input_ids
        del attention_mask
        del inputs
        del outputs
        del token_embeddings
        del mask
        del summed
        del counts
        del embeddings
        del norms

    del clean_chunks

    return all_embeddings


# ==================================================
# 5. COSINE SIMILARITY
# ==================================================

def cosine_similarity(vec1, vec2):

    vec1 = np.asarray(vec1, dtype=np.float32)
    vec2 = np.asarray(vec2, dtype=np.float32)

    denominator = (
        np.linalg.norm(vec1) *
        np.linalg.norm(vec2)
    )

    if denominator == 0:
        return 0.0

    return float(
        np.dot(vec1, vec2) / denominator
    )


# ==================================================
# 6. STORE CHUNKS IN SMALL BATCHES
# ==================================================

def store_chunks(
    db: Session,
    document_id: int,
    user_id: int,
    chunks
):

    if not chunks:
        return 0

    clean_chunks = []

    for chunk in chunks:

        content = chunk.get("content")

        if content is None:
            continue

        content = str(content).strip()

        if not content:
            continue

        clean_chunks.append({
            "page_number": int(chunk.get("page_number", 1)),
            "content": content
        })

    if not clean_chunks:
        return 0

    total_chunks = len(clean_chunks)

    print(f"Starting indexing for {total_chunks} chunks...")

    total_saved = 0

    try:

        # Delete previous index inside the same transaction.
        # If indexing fails, rollback restores the previous index.
        db.query(DocumentChunk).filter(
            DocumentChunk.document_id == document_id,
            DocumentChunk.user_id == user_id
        ).delete(
            synchronize_session=False
        )

        for start in range(0, total_chunks, DATABASE_BATCH_SIZE):

            batch_chunks = clean_chunks[
                start:start + DATABASE_BATCH_SIZE
            ]

            batch_embeddings = []

            # Generate embeddings in smaller groups.
            for embedding_start in range(
                0,
                len(batch_chunks),
                EMBEDDING_BATCH_SIZE
            ):

                embedding_batch = batch_chunks[
                    embedding_start:
                    embedding_start + EMBEDDING_BATCH_SIZE
                ]

                embeddings = generate_embeddings(
                    [item["content"] for item in embedding_batch],
                    batch_size=EMBEDDING_BATCH_SIZE
                )

                batch_embeddings.extend(embeddings)

                del embeddings

            if len(batch_embeddings) != len(batch_chunks):
                raise ValueError(
                    "Embedding count does not match chunk count"
                )

            for chunk, embedding in zip(
                batch_chunks,
                batch_embeddings
            ):

                db.add(DocumentChunk(
                    document_id=document_id,
                    user_id=user_id,
                    page_number=chunk["page_number"],
                    chunk_text=chunk["content"],
                    embedding=embedding
                ))

            db.flush()

            total_saved += len(batch_chunks)

            print(
                f"Indexed {total_saved}/{total_chunks} chunks"
            )

            # Release each completed batch.
            del batch_embeddings
            del batch_chunks

            gc.collect()

        db.commit()

        print(
            f"Successfully indexed {total_saved} chunks"
        )

        return total_saved

    except Exception:

        db.rollback()
        raise

    finally:

        del clean_chunks
        gc.collect()


# ==================================================
# 7. SEMANTIC SEARCH WITHOUT LOADING ALL CHUNKS
# ==================================================

def search_similar_chunks(
    db: Session,
    document_id: int,
    user_id: int,
    question: str,
    top_k=5
):

    if top_k <= 0:
        return []

    query_embeddings = generate_embeddings([str(question)])

    if not query_embeddings:
        return []

    query_embedding = np.asarray(
        query_embeddings[0],
        dtype=np.float32
    )

    del query_embeddings

    # Keep only the best top_k results.
    best_results = []

    offset = 0

    while True:

        chunks = db.query(DocumentChunk).filter(
            DocumentChunk.document_id == document_id,
            DocumentChunk.user_id == user_id
        ).order_by(
            DocumentChunk.id
        ).offset(offset).limit(
            SEARCH_BATCH_SIZE
        ).all()

        if not chunks:
            break

        for chunk in chunks:

            if not chunk.embedding:
                continue

            similarity = cosine_similarity(
                query_embedding,
                chunk.embedding
            )

            result = {
                "content": chunk.chunk_text,
                "page_number": chunk.page_number,
                "similarity_score": similarity
            }

            item = (similarity, result)

            if len(best_results) < top_k:

                heapq.heappush(best_results, item)

            elif similarity > best_results[0][0]:

                heapq.heapreplace(best_results, item)

        offset += len(chunks)

        del chunks

    results = [
        item[1]
        for item in best_results
    ]

    results.sort(
        key=lambda x: x["similarity_score"],
        reverse=True
    )

    del query_embedding
    gc.collect()

    return results


# ==================================================
# 8. GENERATE FINANCIAL INSIGHTS USING GEMINI
# ==================================================

def generate_rag_answer(
    question: str,
    search_results
):

    if not search_results:

        return {
            "answer": (
                "No relevant information was found "
                "in this financial report."
            ),
            "sources": []
        }

    context_parts = []

    for result in search_results:

        context_parts.append(
            f"\nPage {result['page_number']}:\n"
            f"{result['content']}\n"
        )

    context = "".join(context_parts)

    prompt = f"""
You are FinSight AI, an expert financial report
analysis assistant.

Answer the user's question using ONLY the
financial report context provided below.

Instructions:

1. Give accurate and clear answers.
2. Do not invent financial numbers.
3. Mention currency and units when available.
4. Explain financial ratios in simple language.
5. If information is missing, clearly say so.
6. Include relevant page numbers.
7. Use professional financial language.
8. Use headings and bullet points where useful.
9. Explain financial implications when supported
   by the report.

FINANCIAL REPORT CONTEXT:

{context}

USER QUESTION:

{question}

Provide a detailed and easy-to-understand
financial analysis.
"""

    answer = None
    last_error = None

    for attempt in range(3):

        try:

            print(
                f"Generating Gemini answer: attempt {attempt + 1}"
            )

            response = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=prompt
            )

            answer = response.text

            if answer and answer.strip():
                break

            last_error = "Gemini returned an empty response"

        except Exception as e:

            last_error = e
            error_message = str(e)

            print(f"Gemini error: {error_message}")

            if any(code in error_message for code in [
                "400",
                "403",
                "404"
            ]):
                break

            if attempt < 2:

                wait_time = 2 ** (attempt + 1)

                print(
                    f"Retrying after {wait_time} seconds..."
                )

                time.sleep(wait_time)

    if not answer:

        print(f"Gemini failed: {last_error}")

        return {
            "answer": (
                "AI financial insights are temporarily "
                "unavailable. Please try again later."
            ),
            "sources": [
                {
                    "page_number": result["page_number"],
                    "similarity_score": result["similarity_score"]
                }
                for result in search_results
            ]
        }

    return {
        "answer": answer,
        "sources": [
            {
                "page_number": result["page_number"],
                "similarity_score": result["similarity_score"]
            }
            for result in search_results
        ]
    }
