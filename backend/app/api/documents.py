
from pathlib import Path
import os
import shutil
from uuid import uuid4

import fitz

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.document import Document
from app.models.user import User
from app.models.financial_metric import FinancialMetric
from app.models.document_chunk import DocumentChunk

from app.core.security import get_current_user

from app.services.financial_extractor import (
    extract_financial_metrics,
    extract_company_metadata
)

from app.services.financial_calculator import calculate_financial_ratios

from app.services.rag_service import (
    split_text_into_chunks,
    store_chunks
)


# ==================================================
# CONFIGURATION
# ==================================================

router = APIRouter(
    prefix="/api/documents",
    tags=["Documents"]
)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ==================================================
# 1. UPLOAD PDF AND SAVE FINANCIAL METRICS
# ==================================================

@router.post("/upload")
def upload_document(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed"
        )

    unique_filename = f"{uuid4()}.pdf"
    file_path = os.path.join(UPLOAD_FOLDER, unique_filename)

    try:

        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        new_document = Document(
            user_id=current_user.id,
            filename=file.filename,
            file_path=file_path,
            file_type="PDF"
        )

        db.add(new_document)
        db.commit()
        db.refresh(new_document)

    except Exception as e:

        db.rollback()

        if os.path.exists(file_path):
            os.remove(file_path)

        raise HTTPException(
            status_code=500,
            detail=f"Document upload failed: {str(e)}"
        )

    finally:
        file.file.close()

    # Extract and save financial metrics
    try:

        with fitz.open(file_path) as pdf:
            extracted_text = "\n".join(
                page.get_text() for page in pdf
            )

        metrics = extract_financial_metrics(extracted_text)
        metadata = extract_company_metadata(extracted_text)

        saved_count = 0

        if metrics:

            for metric_name, metric_value in metrics.items():

                existing_metric = db.query(FinancialMetric).filter(
                    FinancialMetric.document_id == new_document.id,
                    FinancialMetric.metric_name == metric_name
                ).first()

                if existing_metric:

                    existing_metric.metric_value = metric_value

                    existing_metric.company_name = (
                        metadata.get("company_name") or "Unknown"
                    )

                    existing_metric.financial_year = metadata.get(
                        "financial_year"
                    )

                    existing_metric.unit = metadata.get("unit")

                    existing_metric.reporting_period = metadata.get(
                        "reporting_period"
                    )

                else:

                    new_metric = FinancialMetric(
                        document_id=new_document.id,
                        company_name=(
                            metadata.get("company_name") or "Unknown"
                        ),
                        financial_year=metadata.get("financial_year"),
                        metric_name=metric_name,
                        metric_value=metric_value,
                        unit=metadata.get("unit"),
                        reporting_period=metadata.get("reporting_period")
                    )

                    db.add(new_metric)

                saved_count += 1

            db.commit()

        return {
            "message": "Document uploaded successfully",
            "document_id": new_document.id,
            "filename": new_document.filename,
            "metrics_saved": saved_count > 0,
            "total_metrics_saved": saved_count,
            "financial_message": (
                "Financial metrics saved successfully"
                if saved_count > 0
                else "PDF uploaded, but no financial metrics were extracted"
            )
        }

    except Exception as e:

        db.rollback()

        return {
            "message": "Document uploaded successfully",
            "document_id": new_document.id,
            "filename": new_document.filename,
            "metrics_saved": False,
            "total_metrics_saved": 0,
            "financial_message": f"Metric extraction failed: {str(e)}"
        }


# ==================================================
# 2. GET ALL USER DOCUMENTS
# ==================================================

@router.get("/")
def get_documents(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    return db.query(Document).filter(
        Document.user_id == current_user.id
    ).all()


# ==================================================
# 3. EXTRACT PDF TEXT
# ==================================================

@router.get("/{document_id}/extract")
def extract_pdf_text(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    if not os.path.exists(document.file_path):
        raise HTTPException(
            status_code=404,
            detail="PDF file not found"
        )

    try:

        with fitz.open(document.file_path) as pdf:

            total_pages = len(pdf)
            extracted_text = ""

            for page_number, page in enumerate(pdf, start=1):

                extracted_text += (
                    f"\n--- Page {page_number} ---\n"
                    + page.get_text()
                )

        return {
            "document_id": document.id,
            "filename": document.filename,
            "total_pages": total_pages,
            "extracted_text": extracted_text
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=f"PDF extraction failed: {str(e)}"
        )


# ==================================================
# 4. EXTRACT FINANCIAL METRICS
# ==================================================

@router.get("/{document_id}/metrics")
def get_financial_metrics(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    if not os.path.exists(document.file_path):
        raise HTTPException(
            status_code=404,
            detail="PDF file not found"
        )

    try:

        with fitz.open(document.file_path) as pdf:

            extracted_text = "\n".join(
                page.get_text() for page in pdf
            )

        metrics = extract_financial_metrics(extracted_text)

        metadata = extract_company_metadata(extracted_text)

        return {
            "document_id": document.id,
            "filename": document.filename,
            "company_metadata": metadata,
            "extracted_metrics": metrics,
            "total_metrics_found": len(metrics)
        }

    except Exception as e:

        raise HTTPException(
            status_code=500,
            detail=f"Financial extraction failed: {str(e)}"
        )


# ==================================================
# 5. SAVE FINANCIAL METRICS
# ==================================================

@router.post("/{document_id}/save-metrics")
def save_financial_metrics(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    if not os.path.exists(document.file_path):
        raise HTTPException(
            status_code=404,
            detail="PDF file not found"
        )

    try:

        with fitz.open(document.file_path) as pdf:

            extracted_text = "\n".join(
                page.get_text() for page in pdf
            )

        metrics = extract_financial_metrics(extracted_text)

        metadata = extract_company_metadata(extracted_text)

        if not metrics:

            raise HTTPException(
                status_code=400,
                detail="No financial metrics found"
            )

        saved_metrics = []

        for metric_name, metric_value in metrics.items():

            existing_metric = db.query(FinancialMetric).filter(
                FinancialMetric.document_id == document.id,
                FinancialMetric.metric_name == metric_name
            ).first()

            if existing_metric:

                existing_metric.metric_value = metric_value

                existing_metric.company_name = (
                    metadata.get("company_name") or "Unknown"
                )

                existing_metric.financial_year = metadata.get(
                    "financial_year"
                )

                existing_metric.unit = metadata.get("unit")

                existing_metric.reporting_period = metadata.get(
                    "reporting_period"
                )

            else:

                db.add(FinancialMetric(
                    document_id=document.id,
                    company_name=(
                        metadata.get("company_name") or "Unknown"
                    ),
                    financial_year=metadata.get("financial_year"),
                    metric_name=metric_name,
                    metric_value=metric_value,
                    unit=metadata.get("unit"),
                    reporting_period=metadata.get("reporting_period")
                ))

            saved_metrics.append({
                "metric_name": metric_name,
                "metric_value": metric_value
            })

        db.commit()

        return {
            "message": "Financial metrics saved successfully",
            "document_id": document.id,
            "company_metadata": metadata,
            "saved_metrics": saved_metrics
        }

    except HTTPException:

        db.rollback()
        raise

    except Exception as e:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Saving metrics failed: {str(e)}"
        )


# ==================================================
# 6. CALCULATE FINANCIAL RATIOS
# ==================================================

@router.get("/{document_id}/ratios")
def get_financial_ratios(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    metrics = db.query(FinancialMetric).filter(
        FinancialMetric.document_id == document_id
    ).all()

    if not metrics:

        raise HTTPException(
            status_code=404,
            detail="No financial metrics found. Save financial metrics first."
        )

    metric_data = {
        metric.metric_name: metric.metric_value
        for metric in metrics
    }

    ratios = calculate_financial_ratios(metric_data)

    return {
        "document_id": document_id,
        "company": metrics[0].company_name,
        "financial_ratios": ratios
    }


# ==================================================
# 7. DELETE DOCUMENT AND ALL RELATED RECORDS
# ==================================================

@router.delete("/{document_id}")
def delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    file_path = Path(document.file_path)

    if not file_path.is_absolute():

        file_path = (
            Path(__file__).resolve().parents[2] / file_path
        )

    uploads_folder = (
        Path(__file__).resolve().parents[2] / "uploads"
    ).resolve()

    try:

        # 1. Delete RAG chunks
        db.query(DocumentChunk).filter(
            DocumentChunk.document_id == document_id,
            DocumentChunk.user_id == current_user.id
        ).delete(
            synchronize_session=False
        )

        # 2. Delete financial metrics
        db.query(FinancialMetric).filter(
            FinancialMetric.document_id == document_id
        ).delete(
            synchronize_session=False
        )

        # 3. Delete document record
        db.delete(document)

        db.commit()

        # 4. Delete PDF file safely
        resolved_path = file_path.resolve()

        if (
            resolved_path.is_relative_to(uploads_folder)
            and resolved_path.is_file()
        ):

            resolved_path.unlink()

        return {
            "message": (
                "Document, financial metrics, and RAG chunks "
                "deleted successfully"
            )
        }

    except Exception as e:

        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Unable to delete document: {str(e)}"
        )


# ==================================================
# 8. COMPLETE FINANCIAL ANALYSIS
# ==================================================

@router.get("/{document_id}/analysis")
def get_document_analysis(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    metrics = db.query(FinancialMetric).filter(
        FinancialMetric.document_id == document_id
    ).all()

    if not metrics:

        raise HTTPException(
            status_code=404,
            detail="No financial metrics found. Save financial metrics first."
        )

    metric_data = {
        metric.metric_name: metric.metric_value
        for metric in metrics
    }

    ratios = calculate_financial_ratios(metric_data)

    metadata = {
        "company_name": metrics[0].company_name,
        "financial_year": metrics[0].financial_year,
        "unit": metrics[0].unit,
        "reporting_period": metrics[0].reporting_period
    }

    return {
        "document_id": document.id,
        "filename": document.filename,
        "company_metadata": metadata,
        "financial_metrics": metric_data,
        "financial_ratios": ratios
    }


# ==================================================
# 9. INDEX DOCUMENT FOR RAG
# ==================================================

@router.post("/{document_id}/index")
def index_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    if not os.path.exists(document.file_path):

        raise HTTPException(
            status_code=404,
            detail="PDF file not found"
        )

    try:

        # Extract text from PDF
        with fitz.open(document.file_path) as pdf:

            full_text = ""

            for page_number, page in enumerate(pdf, start=1):

                full_text += (
                    f"\n--- Page {page_number} ---\n"
                )

                full_text += page.get_text()

        # Split PDF text into chunks
        chunks = split_text_into_chunks(full_text)

        if not chunks:

            raise HTTPException(
                status_code=400,
                detail="No text found in PDF"
            )

        print(
            f"Total chunks created: {len(chunks)}"
        )

        # Generate and store embeddings
        # store_chunks generates embeddings internally
        total_chunks = store_chunks(
            db,
            document_id,
            current_user.id,
            chunks
        )

        return {
            "document_id": document_id,
            "filename": document.filename,
            "total_chunks": total_chunks,
            "message": "Document indexed successfully"
        }

    except HTTPException:
        raise

    except Exception as e:

        db.rollback()

        print(
            f"Document indexing error: {str(e)}"
        )

        raise HTTPException(
            status_code=500,
            detail=f"Document indexing failed: {str(e)}"
        )


# ==================================================
# 10. DEBUG DOCUMENT INDEX
# ==================================================

@router.get("/{document_id}/debug-index")
def debug_document_index(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    document = db.query(Document).filter(
        Document.id == document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:

        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    chunks = db.query(DocumentChunk).filter(
        DocumentChunk.document_id == document_id,
        DocumentChunk.user_id == current_user.id
    ).all()

    return {
        "document_id": document_id,
        "filename": document.filename,
        "total_chunks": len(chunks),

        "chunks_with_text": sum(
            1 for chunk in chunks if chunk.chunk_text
        ),

        "chunks_with_embeddings": sum(
            1 for chunk in chunks if chunk.embedding
        ),

        "first_chunk_text": (
            chunks[0].chunk_text[:500] if chunks else None
        ),

        "embedding_dimensions": (
            len(chunks[0].embedding)
            if chunks and chunks[0].embedding
            else 0
        )
    }
