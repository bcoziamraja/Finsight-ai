
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from pydantic import BaseModel
from typing import Optional

from app.database import SessionLocal
from app.models.document import Document
from app.models.conversation import Conversation
from app.models.message import Message
from app.models.user import User
from app.models.financial_metric import FinancialMetric

from app.core.security import get_current_user

from app.services.rag_service import (
    search_similar_chunks,
    generate_rag_answer
)

router = APIRouter(
    prefix="/api/chat",
    tags=["AI Chat"]
)


# Database connection
def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Request schema
class ChatRequest(BaseModel):
    document_id: int
    question: str
    conversation_id: Optional[int] = None


# Calculate financial ratios safely
def calculate_ratios(metrics):
    ratios = {}

    revenue = metrics.get("revenue")
    previous_revenue = metrics.get("previous_revenue")
    operating_profit = metrics.get("operating_profit")
    net_profit = metrics.get("net_profit")
    total_liabilities = metrics.get("total_liabilities")
    total_equity = metrics.get("total_equity")
    current_assets = metrics.get("current_assets")
    current_liabilities = metrics.get("current_liabilities")

    if revenue not in (None, 0) and previous_revenue is not None:
        ratios["revenue_growth"] = round(
            ((revenue - previous_revenue) / previous_revenue) * 100, 2
        ) if previous_revenue != 0 else None

    if revenue not in (None, 0) and operating_profit is not None:
        ratios["operating_profit_margin"] = round(
            (operating_profit / revenue) * 100, 2
        )

    if revenue not in (None, 0) and net_profit is not None:
        ratios["net_profit_margin"] = round(
            (net_profit / revenue) * 100, 2
        )

    if total_equity not in (None, 0) and total_liabilities is not None:
        ratios["liabilities_to_equity"] = round(
            total_liabilities / total_equity, 2
        )

    if current_liabilities not in (None, 0) and current_assets is not None:
        ratios["current_ratio"] = round(
            current_assets / current_liabilities, 2
        )

    return {
        key: value
        for key, value in ratios.items()
        if value is not None
    }


# Step 1: Ask question API
@router.post("/ask")
def ask_question(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    # Verify document ownership
    document = db.query(Document).filter(
        Document.id == request.document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    # Get or create conversation
    if request.conversation_id:

        conversation = db.query(Conversation).filter(
            Conversation.id == request.conversation_id,
            Conversation.user_id == current_user.id
        ).first()

        if not conversation:
            raise HTTPException(
                status_code=404,
                detail="Conversation not found"
            )

    else:

        conversation = Conversation(
            user_id=current_user.id,
            title=request.question[:100]
        )

        db.add(conversation)
        db.commit()
        db.refresh(conversation)

    # Save user question
    user_message = Message(
        conversation_id=conversation.id,
        role="user",
        content=request.question
    )

    db.add(user_message)
    db.commit()

    # Semantic search
    results = search_similar_chunks(
        question=request.question,
        document_id=request.document_id,
        user_id=current_user.id,
        db=db,
        top_k=5
    )

    # Generate AI answer
    answer = generate_rag_answer(
        request.question,
        results
    )

    # Save assistant response
    assistant_message = Message(
        conversation_id=conversation.id,
        role="assistant",
        content=answer["answer"],
        sources=answer["sources"]
    )

    db.add(assistant_message)
    db.commit()

    return {
        "conversation_id": conversation.id,
        "document_id": document.id,
        "question": request.question,
        "answer": answer["answer"],
        "sources": answer["sources"]
    }


# Step 2: AI Financial Insights API
@router.post("/financial-insights")
def generate_financial_insights(
    request: ChatRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    # Verify document ownership
    document = db.query(Document).filter(
        Document.id == request.document_id,
        Document.user_id == current_user.id
    ).first()

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found"
        )

    # Get financial metrics from PostgreSQL
    metric_records = db.query(FinancialMetric).filter(
        FinancialMetric.document_id == document.id
    ).all()

    if not metric_records:
        raise HTTPException(
            status_code=404,
            detail="No financial metrics found. Save financial metrics first."
        )

    # Prepare financial metrics
    metrics = {
        record.metric_name: record.metric_value
        for record in metric_records
    }

    company_name = metric_records[0].company_name
    financial_year = metric_records[0].financial_year
    reporting_period = metric_records[0].reporting_period
    unit = metric_records[0].unit

    # Calculate ratios using Python
    ratios = calculate_ratios(metrics)

    # Format database metrics
    financial_data = "\n".join(
        f"- {name}: {value:,.2f} {unit or ''}"
        for name, value in metrics.items()
    )

    ratio_data = "\n".join(
        f"- {name}: {value}"
        for name, value in ratios.items()
    )

    if not ratio_data:
        ratio_data = "No ratios could be calculated from the available metrics."

    # Keep retrieval query focused on report evidence
    retrieval_question = (
        f"Find report evidence for {company_name} {reporting_period}: "
        "revenue, previous-period revenue, operating profit, net profit, "
        "total assets, total liabilities, total equity, cash, expenses, "
        "and financial performance."
    )

    # Retrieve supporting report content
    results = search_similar_chunks(
        question=retrieval_question,
        document_id=document.id,
        user_id=current_user.id,
        db=db,
        top_k=5
    )

    # Give Gemini both structured database data and report evidence
    analysis_prompt = f"""
You are a professional financial report analysis assistant.

Analyze the financial performance of the company using the
structured financial data and the retrieved report evidence.

COMPANY INFORMATION:
Company: {company_name}
Financial year: {financial_year}
Reporting period: {reporting_period}
Financial unit: {unit}

IMPORTANT: AUTHORITATIVE DATABASE FINANCIAL METRICS

The following values were already extracted from the financial
report and saved in PostgreSQL.

These are confirmed available values. You MUST use them in your
analysis. Do not describe any of these values as missing or unavailable.

{financial_data}

CALCULATED FINANCIAL RATIOS:

The following ratios were calculated using Python from the
available PostgreSQL metrics:

{ratio_data}

ANALYSIS REQUIREMENTS:

1. Revenue performance:
   Explain current revenue and previous revenue.
   Discuss revenue growth if available.

2. Operating profitability:
   Explain operating profit and operating profit margin.

3. Net profitability:
   Explain net profit and net profit margin.

4. Balance sheet analysis:
   Discuss total assets, total liabilities and total equity
   whenever these values are available in the database.

5. Financial ratios:
   Explain the calculated ratios and their meaning.

6. Financial strengths:
   Identify positive financial performance indicators.

7. Potential concerns:
   Identify areas that may need attention.
   Clearly distinguish actual report facts from interpretations.

8. Overall conclusion:
   Provide a clear summary of the company's financial performance.

STRICT RULES:

- Use the PostgreSQL metrics above as the authoritative values
  for the listed financial metrics.
- Never say total assets, total liabilities or total equity are
  unavailable when their values are supplied above.
- Do not change or invent financial figures.
- Do not calculate ratios mentally. Use the supplied calculated ratios.
- If a metric is not listed above, only report it if the retrieved
  report evidence supports it.
- Do not invent report page numbers.
- Include page references from retrieved evidence when available.
- Use the financial unit exactly as supplied.
- Do not confuse INR crore with USD millions.
- Do not present this analysis as a complete investment recommendation.

Write the analysis using clear headings and beginner-friendly language.
"""

    # Generate AI insights
    answer = generate_rag_answer(
        analysis_prompt,
        results
    )

    return {
        "document_id": document.id,
        "company_name": company_name,
        "financial_year": financial_year,
        "reporting_period": reporting_period,
        "unit": unit,
        "financial_metrics": metrics,
        "financial_ratios": ratios,
        "ai_insights": answer["answer"],
        "sources": answer["sources"]
    }


# Step 3: Get all conversations
@router.get("/history")
def get_chat_history(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    conversations = db.query(Conversation).filter(
        Conversation.user_id == current_user.id
    ).order_by(
        Conversation.created_at.desc()
    ).all()

    return [
        {
            "conversation_id": conversation.id,
            "title": conversation.title,
            "created_at": conversation.created_at
        }
        for conversation in conversations
    ]


# Step 4: Get conversation messages
@router.get("/history/{conversation_id}")
def get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    conversation = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id
    ).first()

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    messages = db.query(Message).filter(
        Message.conversation_id == conversation_id
    ).order_by(
        Message.created_at.asc(),
        Message.id.asc()
    ).all()

    return {
        "conversation_id": conversation.id,
        "title": conversation.title,
        "messages": [
            {
                "message_id": message.id,
                "role": message.role,
                "content": message.content,
                "sources": message.sources,
                "created_at": message.created_at
            }
            for message in messages
        ]
    }


# Step 5: Delete conversation
@router.delete("/history/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):

    conversation = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id
    ).first()

    if not conversation:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found"
        )

    db.query(Message).filter(
        Message.conversation_id == conversation_id
    ).delete(synchronize_session=False)

    db.delete(conversation)
    db.commit()

    return {
        "message": "Conversation deleted successfully",
        "conversation_id": conversation_id
    }
