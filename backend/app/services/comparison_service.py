
def compare_financial_data(company_a, company_b):
    """
    Compare two companies using their extracted financial metrics.
    """

    metrics_a = company_a["financial_metrics"]
    metrics_b = company_b["financial_metrics"]

    ratios_a = company_a["financial_ratios"]
    ratios_b = company_b["financial_ratios"]

    metric_names = [
        "revenue",
        "operating_profit",
        "net_profit",
        "total_assets",
        "total_liabilities",
        "total_equity"
    ]

    comparisons = {}

    for name in metric_names:
        value_a = metrics_a.get(name)
        value_b = metrics_b.get(name)

        difference = None
        higher_company = None

        if value_a is not None and value_b is not None:
            difference = round(value_a - value_b, 2)

            if value_a > value_b:
                higher_company = company_a["company_name"]
            elif value_b > value_a:
                higher_company = company_b["company_name"]
            else:
                higher_company = "Equal"

        comparisons[name] = {
            "company_a_value": value_a,
            "company_b_value": value_b,
            "difference": difference,
            "higher_value_company": higher_company
        }

    ratio_names = [
        "revenue_growth",
        "operating_profit_margin",
        "net_profit_margin",
        "liabilities_to_equity",
        "current_ratio"
    ]

    ratio_comparisons = {}

    for name in ratio_names:
        ratio_comparisons[name] = {
            "company_a_value": ratios_a.get(name),
            "company_b_value": ratios_b.get(name)
        }

    return {
        "company_a": company_a["company_name"],
        "company_b": company_b["company_name"],
        "financial_comparisons": comparisons,
        "ratio_comparisons": ratio_comparisons
    }
