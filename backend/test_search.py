
from app.database import SessionLocal
from app.models.document import Document
from app.services.rag_service import search_similar_chunks

db = SessionLocal()

try:
    # Get the owner of document ID 3
    document = db.query(Document).filter(
        Document.id == 3
    ).first()

    if not document:
        print("Document not found")
    else:
        results = search_similar_chunks(
            question="What is the revenue of Infosys?",
            document_id=3,
            user_id=document.user_id,
            db=db,
            top_k=5
        )

        print("\nSEMANTIC SEARCH RESULTS\n")

        for result in results:
            print("Page:", result["page_number"])
            print("Similarity:", result["similarity_score"])
            print("Text:", result["text"][:300])
            print("-" * 50)

finally:
    db.close()
