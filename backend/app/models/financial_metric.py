
from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey
from sqlalchemy.sql import func
from app.database import Base


class FinancialMetric(Base):
    __tablename__ = "financial_metrics"

    id = Column(Integer, primary_key=True, index=True)

    document_id = Column(
        Integer,
        ForeignKey("documents.id"),
        nullable=False
    )

    company_name = Column(String(200), nullable=False)

    financial_year = Column(String(20), nullable=True)

    metric_name = Column(String(100), nullable=False)

    metric_value = Column(Float, nullable=False)

    unit = Column(String(50), nullable=True)

    reporting_period = Column(String(50), nullable=True)

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )
