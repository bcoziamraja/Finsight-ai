
import os
import fitz

from app.services.financial_extractor import (
    extract_financial_metrics,
    extract_company_metadata
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

files = {
    "TCS": "b2641ff4-ca1b-4c20-904f-e909940c3f1c.pdf",
    "Infosys": "d2613f17-2fe6-43e8-adf7-812682ce95ea.pdf"
}

for company, filename in files.items():

    path = os.path.join(BASE_DIR, "uploads", filename)

    print("\n", "=" * 50)
    print(company)

    with fitz.open(path) as pdf:
        text = "\n".join(page.get_text("text") for page in pdf)

    print("METADATA:")
    print(extract_company_metadata(text))

    print("\nFINANCIAL METRICS:")
    print(extract_financial_metrics(text))
