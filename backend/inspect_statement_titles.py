
import os
import fitz

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

files = {
    "TCS": (
        "b2641ff4-ca1b-4c20-904f-e909940c3f1c.pdf",
        [165, 166]
    ),
    "Infosys": (
        "d2613f17-2fe6-43e8-adf7-812682ce95ea.pdf",
        [284, 285, 286]
    )
}

for company, (filename, pages) in files.items():

    path = os.path.join(BASE_DIR, "uploads", filename)

    print("\n==========", company, "==========")

    with fitz.open(path) as pdf:

        for page_number in pages:

            text = pdf[page_number].get_text("text")

            print("\nPDF PAGE INDEX:", page_number)

            for line in text.splitlines()[:18]:
                print(line)
