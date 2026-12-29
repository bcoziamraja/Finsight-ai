
from app.database import SessionLocal
from app.models.document import Document

from app.services.rag_service import (
    search_similar_chunks,
    generate_rag_answer
)

db = SessionLocal()

try:
    document = db.query(Document).filter(
        Document.id == 3
    ).first()

    if not document:
        print("Document not found")

    else:
        question = "What is the revenue of Infosys in Q1 FY2027?"

        # Step 1: Retrieve relevant chunks
        results = search_similar_chunks(
            question=question,
            document_id=3,
            user_id=document.user_id,
            db=db,
            top_k=5
        )

        # Step 2: Generate answer using Gemini
        answer = generate_rag_answer(
            question,
            results
        )

        print("\nFIN SIGHT AI ANSWER\n")
        print(answer["answer"])

        print("\nSOURCE PAGES\n")

        for source in answer["sources"]:
            print(
                "Page:",
                source["page_number"],
                "| Similarity:",
                source["similarity_score"]
            )

finally:
    db.close()
