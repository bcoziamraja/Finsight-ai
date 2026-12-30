
import re
import gc


# -----------------------------------------
# Clean financial numbers
# -----------------------------------------

def clean_number(value):

    if value is None:
        return None

    value = str(value).strip()

    value = value.replace(",", "").replace(" ", "")
    value = value.replace("₹", "").replace("$", "")

    negative = value.startswith("(") and value.endswith(")")

    value = value.replace("(", "").replace(")", "")

    match = re.search(r"-?\d+(?:\.\d+)?", value)

    if not match:
        return None

    try:

        number = float(match.group())

        if negative:
            number = -abs(number)

        return number

    except ValueError:
        return None


# -----------------------------------------
# Find financial statement pages
# -----------------------------------------

def find_statement_pages(pdf):

    balance_pages = []
    profit_pages = []

    for index in range(len(pdf)):

        page = pdf.load_page(index)

        text = page.get_text("text").lower()

        if "balance sheet" in text:
            balance_pages.append(index)

        if (
            "statement of profit and loss" in text
            or "statement of profit or loss" in text
        ):
            profit_pages.append(index)

        del text
        del page

    return balance_pages, profit_pages


# -----------------------------------------
# Extract values following a label
# -----------------------------------------

def extract_metric_from_pages(pdf, page_indexes, labels):

    normalized_labels = {
        label.lower() for label in labels
    }

    for page_index in page_indexes:

        page = pdf.load_page(page_index)

        lines = page.get_text("text").splitlines()

        del page

        for i, line in enumerate(lines):

            current = re.sub(
                r"\s+",
                " ",
                line.strip().lower()
            )

            if current in normalized_labels:

                values = []

                for next_line in lines[i + 1:i + 25]:

                    number = clean_number(next_line)

                    if number is not None:
                        values.append(number)

                    if len(values) == 2:
                        break

                if values:
                    del lines
                    return values

        del lines

    return []


# -----------------------------------------
# Extract metrics from PDF text
# -----------------------------------------

def extract_financial_metrics(text):

    metrics = {}

    if not text:
        return metrics

    patterns = {

        "revenue": [
            r"Revenue\s+from\s+operations\s+([\d,]+)",
            r"Total\s+revenue\s+([\d,]+)"
        ],

        "net_profit": [
            r"Profit\s+for\s+the\s+year\s+([\d,]+)",
            r"Profit\s+for\s+the\s+period\s+([\d,]+)",
            r"Net\s+profit\s+([\d,]+)"
        ],

        "total_assets": [
            r"Total\s+assets\s+([\d,]+)"
        ],

        "total_equity": [
            r"Total\s+equity\s+([\d,]+)",
            r"Total\s+equity\s+and\s+liabilities\s+([\d,]+)"
        ],

        "current_liabilities": [
            r"Total\s+current\s+liabilities\s+([\d,]+)"
        ],

        "non_current_liabilities": [
            r"Total\s+non[-\s]current\s+liabilities\s+([\d,]+)"
        ]
    }

    for metric_name, metric_patterns in patterns.items():

        for pattern in metric_patterns:

            match = re.search(
                pattern,
                text,
                re.IGNORECASE
            )

            if match:

                value = clean_number(match.group(1))

                if value is not None:

                    metrics[metric_name] = value
                    break

    if (
        "current_liabilities" in metrics
        and "non_current_liabilities" in metrics
    ):

        metrics["total_liabilities"] = (
            metrics["current_liabilities"]
            + metrics["non_current_liabilities"]
        )

    return metrics


# -----------------------------------------
# Extract company metadata
# -----------------------------------------

def extract_company_metadata(text):

    metadata = {
        "company_name": None,
        "financial_year": None,
        "reporting_period": None,
        "unit": None,
        "reporting_basis": None
    }

    if not text:
        return metadata

    year_match = re.search(
        r"\b(20\d{2})\s*[-–/]\s*(?:20)?(\d{2})\b",
        text
    )

    if year_match:

        start = year_match.group(1)
        end = year_match.group(2)

        metadata["financial_year"] = (
            f"FY{2000 + int(end)}"
        )

        metadata["reporting_period"] = (
            f"FY{start}-{end}"
        )

    lower = text.lower()

    if "crore" in lower or "crores" in lower:

        metadata["unit"] = "INR crore"

    elif "usd million" in lower or "$ million" in lower:

        metadata["unit"] = "USD million"

    elif "million" in lower:

        metadata["unit"] = "million"

    if "consolidated" in lower:

        metadata["reporting_basis"] = "consolidated"

    elif "standalone" in lower:

        metadata["reporting_basis"] = "standalone"

    return metadata


# -----------------------------------------
# Extract metrics directly from PDF object
# -----------------------------------------

def extract_from_pdf(pdf):

    balance_pages, profit_pages = find_statement_pages(pdf)

    print("Detected balance pages:", balance_pages)
    print("Detected profit pages:", profit_pages)

    metrics = {}

    definitions = [

        (
            "revenue",
            profit_pages,
            ["Revenue from operations", "Revenue", "Revenues"]
        ),

        (
            "net_profit",
            profit_pages,
            ["Profit for the year", "Profit for the period"]
        ),

        (
            "total_assets",
            balance_pages,
            ["Total assets"]
        ),

        (
            "total_equity",
            balance_pages,
            ["Total equity"]
        ),

        (
            "current_liabilities",
            balance_pages,
            ["Total current liabilities"]
        ),

        (
            "non_current_liabilities",
            balance_pages,
            ["Total non-current liabilities"]
        )
    ]

    for metric_name, pages, labels in definitions:

        values = extract_metric_from_pages(
            pdf,
            pages,
            labels
        )

        print(metric_name, "extracted:", values)

        if values:

            metrics[metric_name] = values[0]

            if metric_name == "revenue" and len(values) > 1:

                metrics["previous_revenue"] = values[1]

    if (
        "current_liabilities" in metrics
        and "non_current_liabilities" in metrics
    ):

        metrics["total_liabilities"] = (
            metrics["current_liabilities"]
            + metrics["non_current_liabilities"]
        )

    gc.collect()

    return metrics
