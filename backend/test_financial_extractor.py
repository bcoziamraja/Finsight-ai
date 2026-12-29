
import os
import fitz

from app.services.financial_extractor import (
    extract_from_pdf,
    extract_company_metadata
)

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

files = {
    "TCS": "b2641ff4-ca1b-4c20-904f-e909940c3f1c.pdf",
    "Infosys": "d2613f17-2fe6-43e8-adf7-812682ce95ea.pdf"
}

for company, filename in files.items():

    path = os.path.join(BASE_DIR, "uploads", filename)

    print("\n==========", company, "==========")

    with fitz.open(path) as pdf:
        metrics = extract_from_pdf(pdf)
        text = "\n".join(page.get_text("text") for page in pdf)

    print("METADATA:", extract_company_metadata(text))
    print("METRICS:", metrics)
