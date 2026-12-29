
def calculate_financial_ratios(metrics):

    ratios = {}

    revenue = metrics.get("revenue")
    previous_revenue = metrics.get("previous_revenue")

    operating_profit = metrics.get("operating_profit")
    net_profit = metrics.get("net_profit")

    total_equity = metrics.get("total_equity")
    total_liabilities = metrics.get("total_liabilities")

    current_assets = metrics.get("current_assets")
    current_liabilities = metrics.get("current_liabilities")

    # Revenue Growth
    if revenue is not None and previous_revenue not in (None, 0):
        ratios["revenue_growth"] = round(
            ((revenue - previous_revenue) / previous_revenue) * 100, 2
        )

    # Operating Profit Margin
    if revenue not in (None, 0) and operating_profit is not None:
        ratios["operating_profit_margin"] = round(
            (operating_profit / revenue) * 100, 2
        )

    # Net Profit Margin
    if revenue not in (None, 0) and net_profit is not None:
        ratios["net_profit_margin"] = round(
            (net_profit / revenue) * 100, 2
        )

    # Liabilities to Equity
    if total_equity not in (None, 0) and total_liabilities is not None:
        ratios["liabilities_to_equity"] = round(
            total_liabilities / total_equity, 2
        )

    # Current Ratio
    if current_liabilities not in (None, 0) and current_assets is not None:
        ratios["current_ratio"] = round(
            current_assets / current_liabilities, 2
        )

    return ratios
