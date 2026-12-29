
import os
import shutil
from uuid import uuid4

import fitz

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form
)

from sqlalchemy.orm import Session

from app.database import SessionLocal
from app.models.document import Document
from app.models.user import User
from app.models.financial_metric import FinancialMetric

from app.core.security import get_current_user

from app.services.financial_extractor import (
    extract_from_pdf,
    extract_company_metadata
)

from app.services.financial_calculator import (
    calculate_financial_ratios
)

from app.services.comparison_service import (
    compare_financial_data
)

from app.services.rag_service import client


router = APIRouter(
    prefix="/api/comparison",
    tags=["Company Comparison"]
)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# --------------------------------------------------
# UNIT CONVERSION
# --------------------------------------------------

def get_unit_details(unit):

    if not unit:
        raise ValueError("Financial unit is missing")

    text = unit.lower().replace(",", "").strip()

    if any(x in text for x in ["inr", "₹", "rs.", "rupee", "rupees"]):
        currency = "INR"
    elif any(x in text for x in ["usd", "$", "us dollar", "dollar"]):
        currency = "USD"
    else:
        raise ValueError(f"Unsupported currency: {unit}")

    if "crore" in text:
        magnitude = "crore"
    elif "million" in text:
        magnitude = "million"
    elif "lakh" in text:
        magnitude = "lakh"
    elif "billion" in text:
        magnitude = "billion"
    elif "thousand" in text:
        magnitude = "thousand"
    else:
        raise ValueError(f"Unsupported financial unit: {unit}")

    if currency == "INR":
        factors = {
            "crore": 1,
            "million": 0.1,
            "lakh": 0.01,
            "thousand": 0.00001
        }
        standard_unit = "INR crore"
    else:
        factors = {
            "million": 1,
            "thousand": 0.001,
            "billion": 1000
        }
        standard_unit = "USD million"

    if magnitude not in factors:
        raise ValueError(
            f"{magnitude} is not supported for {currency}"
        )

    return currency, factors[magnitude], standard_unit


def normalize_company_units(company_a, company_b):

    try:
        currency_a, factor_a, standard_a = get_unit_details(
            company_a["unit"]
        )

        currency_b, factor_b, standard_b = get_unit_details(
            company_b["unit"]
        )

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    if currency_a != currency_b:
        raise HTTPException(
            status_code=400,
            detail="Different currencies cannot be compared without currency conversion."
        )

    if standard_a != standard_b:
        raise HTTPException(
            status_code=400,
            detail="Financial units cannot be standardized."
        )

    for company, factor in [
        (company_a, factor_a),
        (company_b, factor_b)
    ]:
        company["financial_metrics"] = {
            name: round(value * factor, 6)
            for name, value in company["financial_metrics"].items()
        }

        company["unit"] = standard_a

        company["financial_ratios"] = calculate_financial_ratios(
            company["financial_metrics"]
        )

    return company_a, company_b


# --------------------------------------------------
# EXTRACT AND REFRESH DATABASE METRICS
# --------------------------------------------------

def get_or_extract_company_data(document, db, user_id):

    if not os.path.exists(document.file_path):
        raise HTTPException(
            status_code=404,
            detail=f"PDF not found: {document.filename}"
        )

    try:
        with fitz.open(document.file_path) as pdf:

            text = "\n".join(
                page.get_text("text") for page in pdf
            )

            metadata = extract_company_metadata(text)

            # Use the validated PDF-based extractor.
            metrics = extract_from_pdf(pdf)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"Could not extract financial data from {document.filename}: {str(e)}"
        )

    if not metrics:
        raise HTTPException(
            status_code=400,
            detail=f"No financial metrics found in {document.filename}"
        )

    company_name = (
        metadata.get("company_name")
        or os.path.splitext(document.filename)[0]
    )

    unit = metadata.get("unit")

    if not unit:
        raise HTTPException(
            status_code=400,
            detail=f"Financial unit could not be identified in {document.filename}"
        )

    reporting_basis = metadata.get("reporting_basis")

    if not reporting_basis:
        raise HTTPException(
            status_code=400,
            detail=f"Reporting basis could not be identified in {document.filename}"
        )

    financial_year = metadata.get("financial_year")
    reporting_period = metadata.get("reporting_period")

    # Retrieve existing database rows.
    records = db.query(FinancialMetric).filter(
        FinancialMetric.document_id == document.id
    ).all()

    existing_records = {
        record.metric_name: record
        for record in records
    }

    # Always refresh from the actual PDF.
    # This prevents old incorrect figures from being used.
    try:
        for metric_name, metric_value in metrics.items():

            if metric_name in existing_records:

                record = existing_records[metric_name]

                record.company_name = company_name
                record.financial_year = financial_year
                record.reporting_period = reporting_period
                record.metric_value = metric_value
                record.unit = unit

            else:

                db.add(FinancialMetric(
                    document_id=document.id,
                    company_name=company_name,
                    financial_year=financial_year,
                    reporting_period=reporting_period,
                    metric_name=metric_name,
                    metric_value=metric_value,
                    unit=unit
                ))

        db.commit()

    except Exception:
        db.rollback()
        raise

    return {
        "document_id": document.id,
        "company_name": company_name,
        "financial_year": financial_year,
        "reporting_period": reporting_period,
        "reporting_basis": reporting_basis,
        "unit": unit,
        "financial_metrics": metrics,
        "financial_ratios": calculate_financial_ratios(metrics)
    }


# --------------------------------------------------
# REPORTING BASIS VALIDATION
# --------------------------------------------------

def validate_reporting_basis(company_a, company_b):

    basis_a = company_a.get("reporting_basis")
    basis_b = company_b.get("reporting_basis")

    if not basis_a or not basis_b:
        raise HTTPException(
            status_code=400,
            detail="Could not identify the reporting basis of both reports."
        )

    if basis_a.lower() != basis_b.lower():
        raise HTTPException(
            status_code=400,
            detail="Cannot compare consolidated and standalone financial statements."
        )


# --------------------------------------------------
# REPORTING PERIOD WARNING
# --------------------------------------------------

def get_period_warnings(company_a, company_b):

    period_a = company_a.get("reporting_period")
    period_b = company_b.get("reporting_period")

    warnings = []

    if not period_a or not period_b:
        warnings.append(
            "Reporting period is missing from one or both reports. "
            "Some comparisons may not be like-for-like."
        )

    elif period_a != period_b:
        warnings.append(
            f"Different reporting periods: {period_a} and {period_b}. "
            "Review the results carefully because this is not a like-for-like comparison."
        )

    return warnings


# --------------------------------------------------
# GEMINI AI COMPARISON INSIGHTS
# --------------------------------------------------

def generate_comparison_insights(
    company_a,
    company_b,
    comparison,
    warnings
):

    prompt = f"""
You are FinSight AI, a financial comparison assistant.

Compare the two companies using ONLY the supplied data.

COMPANY A:
{company_a}

COMPANY B:
{company_b}

CALCULATED COMPARISON:
{comparison}

COMPARISON WARNINGS:
{warnings}

Rules:
1. Never invent financial figures.
2. Do not calculate ratios yourself.
3. Explain strengths and potential concerns.
4. A higher value does not always mean better performance.
5. Preserve currency, units and reporting periods.
6. Mention when data is missing.
7. Do not give investment recommendations.
8. Clearly explain any reporting-period warning.
9. Do not describe unavailable metrics as zero.

Provide these headings:
- Revenue comparison
- Profitability comparison
- Financial position
- Ratio comparison
- Strengths and concerns
- Overall conclusion
"""

    response = client.models.generate_content(
        model="gemini-3.5-flash-lite",
        contents=prompt
    )

    if not response.text:
        raise ValueError("AI returned an empty response")

    return response.text


# --------------------------------------------------
# COMMON COMPARISON FUNCTION
# --------------------------------------------------

def run_comparison(company_a, company_b):

    validate_reporting_basis(company_a, company_b)

    warnings = get_period_warnings(company_a, company_b)

    company_a, company_b = normalize_company_units(
        company_a,
        company_b
    )

    comparison = compare_financial_data(
        company_a,
        company_b
    )

    try:
        insights = generate_comparison_insights(
            company_a,
            company_b,
            comparison,
            warnings
        )

    except Exception as e:
        raise HTTPException(
            status_code=502,
            detail=f"AI comparison generation failed: {str(e)}"
        )

    return {
        "company_a": company_a,
        "company_b": company_b,
        "comparison": comparison,
        "warnings": warnings,
        "ai_insights": insights
    }


# --------------------------------------------------
# COMPARE EXISTING DOCUMENTS
# --------------------------------------------------

@router.post("/compare-existing")
def compare_existing_documents(

    company_a_document_id: int = Form(...),
    company_b_document_id: int = Form(...),

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    if company_a_document_id == company_b_document_id:
        raise HTTPException(
            status_code=400,
            detail="Please select two different documents."
        )

    company_a_document = db.query(Document).filter(
        Document.id == company_a_document_id,
        Document.user_id == current_user.id
    ).first()

    company_b_document = db.query(Document).filter(
        Document.id == company_b_document_id,
        Document.user_id == current_user.id
    ).first()

    if not company_a_document or not company_b_document:
        raise HTTPException(
            status_code=404,
            detail="One or both documents were not found."
        )

    company_a = get_or_extract_company_data(
        company_a_document,
        db,
        current_user.id
    )

    company_b = get_or_extract_company_data(
        company_b_document,
        db,
        current_user.id
    )

    return run_comparison(company_a, company_b)



# --------------------------------------------------
# COMPARE ONE EXISTING PDF WITH ONE NEW UPLOADED PDF
# --------------------------------------------------

@router.post("/compare-mixed")
def compare_mixed_documents(

    existing_document_id: int = Form(...),
    new_file: UploadFile = File(...),

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    saved_path = None

    try:

        # 1. Find the existing document
        existing_document = db.query(Document).filter(
            Document.id == existing_document_id,
            Document.user_id == current_user.id
        ).first()

        if not existing_document:
            raise HTTPException(
                status_code=404,
                detail="Existing document not found."
            )

        # 2. Validate uploaded PDF
        if (
            not new_file.filename
            or not new_file.filename.lower().endswith(".pdf")
        ):
            raise HTTPException(
                status_code=400,
                detail="Only PDF files are allowed."
            )

        # 3. Save the new PDF
        unique_filename = f"{uuid4()}.pdf"

        saved_path = os.path.join(
            UPLOAD_FOLDER,
            unique_filename
        )

        with open(saved_path, "wb") as buffer:
            shutil.copyfileobj(new_file.file, buffer)

        # 4. Create a database document record
        new_document = Document(
            user_id=current_user.id,
            filename=new_file.filename,
            file_path=saved_path,
            file_type="PDF"
        )

        db.add(new_document)
        db.commit()
        db.refresh(new_document)

        # 5. Extract existing PDF data
        company_a = get_or_extract_company_data(
            existing_document,
            db,
            current_user.id
        )

        # 6. Extract newly uploaded PDF data
        company_b = get_or_extract_company_data(
            new_document,
            db,
            current_user.id
        )

        # 7. Compare both companies
        return run_comparison(
            company_a,
            company_b
        )

    except HTTPException:
        raise

    except Exception as e:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Mixed comparison failed: {str(e)}"
        )

    finally:
        new_file.file.close()



# --------------------------------------------------
# COMPARE TWO NEW UPLOADED PDF REPORTS
# --------------------------------------------------

@router.post("/compare-upload")
def compare_uploaded_documents(

    company_a_file: UploadFile = File(...),
    company_b_file: UploadFile = File(...),

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)

):

    saved_paths = []

    try:

        documents = []

        for uploaded_file in [
            company_a_file,
            company_b_file
        ]:

            if (
                not uploaded_file.filename
                or not uploaded_file.filename.lower().endswith(".pdf")
            ):
                raise HTTPException(
                    status_code=400,
                    detail="Only PDF files are allowed."
                )

            unique_filename = f"{uuid4()}.pdf"

            file_path = os.path.join(
                UPLOAD_FOLDER,
                unique_filename
            )

            with open(file_path, "wb") as buffer:
                shutil.copyfileobj(
                    uploaded_file.file,
                    buffer
                )

            saved_paths.append(file_path)

            document = Document(
                user_id=current_user.id,
                filename=uploaded_file.filename,
                file_path=file_path,
                file_type="PDF"
            )

            db.add(document)
            db.flush()

            documents.append(document)

        db.commit()

        company_a = get_or_extract_company_data(
            documents[0],
            db,
            current_user.id
        )

        company_b = get_or_extract_company_data(
            documents[1],
            db,
            current_user.id
        )

        return run_comparison(company_a, company_b)

    except HTTPException:
        db.rollback()
        raise

    except Exception as e:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Company comparison failed: {str(e)}"
        )

    finally:

        company_a_file.file.close()
        company_b_file.file.close()
