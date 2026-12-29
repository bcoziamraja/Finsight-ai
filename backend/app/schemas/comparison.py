
from pydantic import BaseModel, Field


class CompanyComparisonRequest(BaseModel):
    company_a_document_id: int = Field(
        ..., gt=0, description="First existing document ID"
    )

    company_b_document_id: int = Field(
        ..., gt=0, description="Second existing document ID"
    )
