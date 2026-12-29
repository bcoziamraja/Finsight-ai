
import fitz
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

pdf_path = os.path.join(
    BASE_DIR,
    "uploads",
    "d2613f17-2fe6-43e8-adf7-812682ce95ea.pdf"
)

pdf = fitz.open(pdf_path)

# Infosys consolidated profit and loss is PDF index 286
page = pdf[286]

text = page.get_text("text")

lines = text.splitlines()

for i, line in enumerate(lines):

    if (
        "Revenue from operations" in line
        or "Profit for the year" in line
    ):
        print("\n" + "=" * 50)
        print("MATCH:", line)

        for next_line in lines[i + 1:i + 10]:
            print(repr(next_line))

pdf.close()
