"""Fee drag: how much each fund's yearly charge takes from the same starting amount over the years."""
import matplotlib.pyplot as plt
import pandas as pd

from charts import save_chart
from config import (ACTIVE_FUNDS, CLEAN_DIR, FEE_YEARS, GROSS_RETURN, MAIN_FUNDS, START_VALUE, TABLES_DIR,
                    TRACKER_FUNDS)


def load_fund_info():
    """The hand-made table of facts from factsheets: fund, ocf (as a decimal), benchmark, ..."""
    return pd.read_csv(CLEAN_DIR / "fund_info.csv").set_index("fund")


def project_values(start_value, gross_return, fee_rate, years):
    """Value at the end of each year, with the fee taken off the return every year."""
    years_passed = pd.RangeIndex(0, years + 1, name="year")
    return start_value * (1 + gross_return - fee_rate) ** years_passed.to_series()


def build_fee_table(fee_rates, start_value, gross_return, years):
    final_values = pd.Series({fund: project_values(start_value, gross_return, fee, years).iloc[-1]
                              for fund, fee in fee_rates.items()})
    cheapest_tracker = fee_rates[TRACKER_FUNDS].idxmin()

    table = pd.DataFrame({"ocf": fee_rates, "final_value": final_values})
    table["cost_vs_cheapest_tracker"] = final_values[cheapest_tracker] - final_values
    money_columns = ["final_value", "cost_vs_cheapest_tracker"]
    table[money_columns] = table[money_columns].round(2)
    return table, cheapest_tracker


def plot_fee_drag(fee_rates, cheapest_tracker, file_name):
    fig, ax = plt.subplots(figsize=(8, 5))
    tracker_values = project_values(START_VALUE, GROSS_RETURN, fee_rates[cheapest_tracker], FEE_YEARS)
    ax.plot(tracker_values, label=f"{cheapest_tracker} ({fee_rates[cheapest_tracker]:.2%} fee)",
            linewidth=2.5, color="black")

    for fund in ACTIVE_FUNDS:
        values = project_values(START_VALUE, GROSS_RETURN, fee_rates[fund], FEE_YEARS)
        gap = tracker_values.iloc[-1] - values.iloc[-1]
        # The £ gap goes in the legend, so lines that end close together don't overlap labels.
        ax.plot(values, label=f"{fund} ({fee_rates[fund]:.2%} fee): £{gap:,.0f} less")

    ax.yaxis.set_major_formatter(plt.FuncFormatter(lambda value, _: f"£{value:,.0f}"))
    ax.set_xlabel("Years")
    ax.set_ylabel("Value of £10,000")
    ax.set_title(f"What fees cost over {FEE_YEARS} years (assuming {GROSS_RETURN:.0%} a year before fees)")
    ax.legend(frameon=False)
    save_chart(fig, file_name, source="Fund KIDs and factsheets; author's calculations")


if __name__ == "__main__":
    fee_rates = load_fund_info()["ocf"].reindex(MAIN_FUNDS)   # share funds: the gilt fund is not an alternative to them
    fee_table, cheapest_tracker = build_fee_table(fee_rates, START_VALUE, GROSS_RETURN, FEE_YEARS)

    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    fee_table.to_csv(TABLES_DIR / "fee_table.csv")
    print(fee_table.to_string())

    plot_fee_drag(fee_rates, cheapest_tracker, "fee_drag.png")
