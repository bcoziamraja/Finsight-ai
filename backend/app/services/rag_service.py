
import os
import re
import math
import gc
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
    raise ValueError("GEMINI_API_KEY is missing from .env")

client = genai.Client(api_key=GEMINI_API_KEY)

MODEL_NAME = "Xenova/all-MiniLM-L6-v2"

tokenizer = None
embedding_session = None


# ==================================================
# 2. LOAD ONNX MODEL
# ==================================================

def get_embedding_model():

    global tokenizer, embedding_session

    if tokenizer is None or embedding_session is None:

        print("Loading local ONNX embedding model...")

        tokenizer_path = hf_hub_download(
            repo_id=MODEL_NAME,
            filename="tokenizer.json"
        )

        model_path = hf_hub_download(
            repo_id=MODEL_NAME,
            filename="onnx/model.onnx"
        )

        tokenizer = Tokenizer.from_file(tokenizer_path)

        tokenizer.enable_truncation(max_length=256)

        tokenizer.enable_padding(
            pad_id=tokenizer.token_to_id("[PAD]") or 0,
            pad_token="[PAD]"
        )

        embedding_session = ort.InferenceSession(
            model_path,
            providers=["CPUExecutionProvider"]
        )

        print("ONNX embedding model loaded successfully.")

    return tokenizer, embedding_session


# ==================================================
# 3. SPLIT PDF TEXT INTO CHUNKS
# ==================================================

def split_text_into_chunks(
    text,
    chunk_size=1500,
    overlap=200
):

    chunks = []

    if not text:
        return chunks

    pages = re.split(r"--- Page (\d+) ---", text)

    for i in range(1, len(pages), 2):

        page_number = int(pages[i])
        page_text = pages[i + 1].strip()

        if not page_text:
            continue

        start = 0

        while start < len(page_text):

            end = start + chunk_size

            chunk = page_text[start:end].strip()

            if chunk:

                chunks.append({
                    "page_number": page_number,
                    "text": chunk
                })

            start += chunk_size - overlap

    return chunks


# ==================================================
# 4. GENERATE LOCAL ONNX EMBEDDINGS
# ==================================================

def generate_embeddings(chunks, batch_size=8):

    if not chunks:
        return []

    local_tokenizer, session = get_embedding_model()

    all_embeddings = []

    input_names = {
        item.name for item in session.get_inputs()
    }

    print(
        f"Generating embeddings for {len(chunks)} chunks..."
    )

    for start in range(0, len(chunks), batch_size):

        batch = chunks[start:start + batch_size]

        texts = [
            chunk["text"] for chunk in batch
        ]

        encoded = local_tokenizer.encode_batch(texts)

        input_feed = {
            "input_ids": np.array(
                [item.ids for item in encoded],
                dtype=np.int64
            ),
            "attention_mask": np.array(
                [item.attention_mask for item in encoded],
                dtype=np.int64
            )
        }

        if "token_type_ids" in input_names:

            input_feed["token_type_ids"] = np.array(
                [item.type_ids for item in encoded],
                dtype=np.int64
            )

        output = session.run(None, input_feed)[0]

        # Mean pooling
        if output.ndim == 3:

            mask = input_feed["attention_mask"][:, :, np.newaxis]

            summed = np.sum(
                output * mask,
                axis=1
            )

            counts = np.maximum(
                np.sum(mask, axis=1),
                1e-9
            )

            embeddings = summed / counts

        else:

            embeddings = output

        # Normalize embeddings
        norms = np.linalg.norm(
            embeddings,
            axis=1,
            keepdims=True
        )

        norms = np.maximum(norms, 1e-12)

        embeddings = embeddings / norms

        all_embeddings.extend(
            embeddings.astype(float).tolist()
        )

        print(
            f"Processed {min(start + batch_size, len(chunks))}"
            f" / {len(chunks)} chunks"
        )

        del encoded
        del input_feed
        del output
        del embeddings

        gc.collect()

    print(
        f"Generated {len(all_embeddings)} embeddings."
    )

    return all_embeddings


# ==================================================
# 5. COSINE SIMILARITY
# ==================================================

def cosine_similarity(vector_a, vector_b):

    if len(vector_a) != len(vector_b):

        raise ValueError(
            "Embedding dimensions do not match. "
            "Please re-index this document."
        )

    dot_product = sum(
        a * b for a, b in zip(vector_a, vector_b)
    )

    magnitude_a = math.sqrt(
        sum(a * a for a in vector_a)
    )

    magnitude_b = math.sqrt(
        sum(a * a for a in vector_b)
    )

    if magnitude_a == 0 or magnitude_b == 0:
        return 0.0

    return dot_product / (
        magnitude_a * magnitude_b
    )


# ==================================================
# 6. STORE CHUNKS IN POSTGRESQL
# ==================================================

def store_chunks(
    chunks,
    embeddings,
    document_id,
    user_id,
    db: Session
):

    if len(chunks) != len(embeddings):

        raise ValueError(
            "Chunks and embeddings count do not match"
        )

    try:

        # Delete old chunks
        db.query(DocumentChunk).filter(
            DocumentChunk.document_id == document_id,
            DocumentChunk.user_id == user_id
        ).delete(
            synchronize_session=False
        )

        # Insert chunks in smaller database batches
        batch_size = 50

        for start in range(0, len(chunks), batch_size):

            batch_chunks = chunks[start:start + batch_size]

            batch_embeddings = embeddings[start:start + batch_size]

            for chunk, embedding in zip(
                batch_chunks,
                batch_embeddings
            ):

                new_chunk = DocumentChunk(
                    document_id=document_id,
                    user_id=user_id,
                    page_number=chunk["page_number"],
                    chunk_text=chunk["text"],
                    embedding=embedding
                )

                db.add(new_chunk)

            db.flush()

            print(
                f"Stored {min(start + batch_size, len(chunks))}"
                f" / {len(chunks)} chunks"
            )

        db.commit()

        return {
            "message": "Chunks stored successfully",
            "total_chunks": len(chunks),
            "embedding_model": MODEL_NAME,
            "embedding_dimensions": (
                len(embeddings[0]) if embeddings else 0
            )
        }

    except Exception:

        db.rollback()
        raise


# ==================================================
# 7. SEARCH SIMILAR CHUNKS
# ==================================================

def search_similar_chunks(
    question,
    document_id,
    user_id,
    db: Session,
    top_k=5
):

    if not question or not question.strip():
        return []

    question_embeddings = generate_embeddings([
        {"text": question.strip()}
    ])

    question_embedding = question_embeddings[0]

    stored_chunks = db.query(DocumentChunk).filter(
        DocumentChunk.document_id == document_id,
        DocumentChunk.user_id == user_id
    ).all()

    results = []

    for chunk in stored_chunks:

        if chunk.embedding is None:
            continue

        score = cosine_similarity(
            question_embedding,
            chunk.embedding
        )

        results.append({
            "chunk_id": chunk.id,
            "page_number": chunk.page_number,
            "text": chunk.chunk_text,
            "similarity_score": round(score, 4)
        })

    results.sort(
        key=lambda item: item["similarity_score"],
        reverse=True
    )

    return results[:top_k]


# ==================================================
# 8. GENERATE RAG ANSWER USING GEMINI
# ==================================================

def generate_rag_answer(question, search_results):

    if not search_results:

        return {
            "answer": (
                "No relevant information found in the uploaded "
                "document. Please check whether the document "
                "has been indexed."
            ),
            "sources": []
        }

    context = ""

    for result in search_results:

        context += (
            f"\nPage {result['page_number']}:\n"
            f"{result['text']}\n"
        )

    prompt = f"""
You are FinSight AI, a financial report analysis assistant.

Answer using ONLY the provided document context.

Rules:
1. Do not invent financial figures.
2. Preserve currency and reporting periods.
3. Do not mix INR and USD.
4. If information is unavailable, clearly say so.
5. Mention source page numbers.
6. Give a clear and simple explanation.
7. Distinguish current and previous financial years.
8. Explain conflicting figures rather than guessing.

Document Context:
{context}

User Question:
{question}

Provide your answer:
"""

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt
    )

    answer = response.text or (
        "Unable to generate an AI answer."
    )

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
