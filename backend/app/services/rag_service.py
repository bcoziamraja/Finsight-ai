
import os
import re
import gc
import time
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
    raise ValueError("GEMINI_API_KEY is missing from .env file")

client = genai.Client(api_key=GEMINI_API_KEY)

MODEL_NAME = "Xenova/all-MiniLM-L6-v2"

GEMINI_MODEL = "gemini-3.5-flash-lite"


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

    _embedding_session = ort.InferenceSession(
        model_path,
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

    # Handle documents containing page markers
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

        # Handle plain text without page markers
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
# 4. GENERATE EMBEDDINGS
# ==================================================

def generate_embeddings(chunks, batch_size=8):

    if not chunks:
        return []

    session, tokenizer = get_embedding_model()

    # Convert all inputs into plain strings
    clean_chunks = []

    for chunk in chunks:

        if chunk is None:
            clean_chunks.append("")

        elif isinstance(chunk, str):
            clean_chunks.append(chunk)

        else:
            clean_chunks.append(str(chunk))

    all_embeddings = []

    for start in range(0, len(clean_chunks), batch_size):

        batch = clean_chunks[start:start + batch_size]

        # Ensure tokenizer receives a list of strings
        batch = [str(text) for text in batch]

        encodings = tokenizer.encode_batch(batch)

        input_ids = np.array(
            [e.ids for e in encodings],
            dtype=np.int64
        )

        attention_mask = np.array(
            [e.attention_mask for e in encodings],
            dtype=np.int64
        )

        inputs = {
            "input_ids": input_ids,
            "attention_mask": attention_mask
        }

        model_inputs = {
            item.name for item in session.get_inputs()
        }

        if "token_type_ids" in model_inputs:

            inputs["token_type_ids"] = np.zeros_like(
                input_ids,
                dtype=np.int64
            )

        outputs = session.run(
            None,
            inputs
        )

        token_embeddings = outputs[0]

        mask = attention_mask[:, :, None]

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

        all_embeddings.extend(
            embeddings.tolist()
        )

        del inputs
        del outputs

        gc.collect()

    return all_embeddings


# ==================================================
# 5. COSINE SIMILARITY
# ==================================================

def cosine_similarity(vec1, vec2):

    vec1 = np.array(
        vec1,
        dtype=np.float32
    )

    vec2 = np.array(
        vec2,
        dtype=np.float32
    )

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
# 6. STORE DOCUMENT CHUNKS
# ==================================================

def store_chunks(
    db: Session,
    document_id: int,
    user_id: int,
    chunks
):

    if not chunks:
        return 0

    # Validate chunk content before embedding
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

    print(
        f"Generating embeddings for {len(clean_chunks)} chunks..."
    )

    embeddings = generate_embeddings(
        [chunk["content"] for chunk in clean_chunks]
    )

    if len(embeddings) != len(clean_chunks):
        raise ValueError(
            "Embedding count does not match chunk count"
        )

    db.query(DocumentChunk).filter(
        DocumentChunk.document_id == document_id,
        DocumentChunk.user_id == user_id
    ).delete(
        synchronize_session=False
    )

    total_saved = 0

    try:

        for start in range(0, len(clean_chunks), 50):

            batch_chunks = clean_chunks[start:start + 50]

            batch_embeddings = embeddings[start:start + 50]

            for chunk, embedding in zip(
                batch_chunks,
                batch_embeddings
            ):

                db_chunk = DocumentChunk(
                    document_id=document_id,
                    user_id=user_id,
                    page_number=chunk["page_number"],
                    chunk_text=chunk["content"],
                    embedding=embedding
                )

                db.add(db_chunk)

                total_saved += 1

            db.flush()

            print(
                f"Stored {total_saved}/{len(clean_chunks)} chunks"
            )

        db.commit()

        print(
            f"Successfully stored {total_saved} chunks"
        )

        return total_saved

    except Exception:

        db.rollback()

        raise


# ==================================================
# 7. SEMANTIC SEARCH
# ==================================================

def search_similar_chunks(
    db: Session,
    document_id: int,
    user_id: int,
    question: str,
    top_k=5
):

    query_embedding = generate_embeddings(
        [str(question)]
    )[0]

    chunks = db.query(DocumentChunk).filter(
        DocumentChunk.document_id == document_id,
        DocumentChunk.user_id == user_id
    ).all()

    results = []

    for chunk in chunks:

        similarity = cosine_similarity(
            query_embedding,
            chunk.embedding
        )

        results.append({

            "content": chunk.chunk_text,

            "page_number": chunk.page_number,

            "similarity_score": similarity

        })

    results.sort(
        key=lambda x: x["similarity_score"],
        reverse=True
    )

    return results[:top_k]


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

    context = ""

    for result in search_results:

        context += (
            f"\nPage {result['page_number']}:\n"
            f"{result['content']}\n"
        )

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
9. Explain the financial implications when supported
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

    # Retry Gemini for temporary errors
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

            # Permanent errors should not be retried
            if any(code in error_message for code in [
                "400",
                "403",
                "404"
            ]):
                break

            # Retry temporary errors
            if attempt < 2:

                wait_time = 2 ** (attempt + 1)

                print(
                    f"Retrying after {wait_time} seconds..."
                )

                time.sleep(wait_time)

    # Gemini failure response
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

    # Successful Gemini response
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
