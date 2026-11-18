"""Risk: volatility, correlation and how much holding several funds lowers the ups and downs."""
from itertools import combinations

import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from charts import plot_heatmap, save_chart
from config import MAIN_FUNDS, TABLES_DIR
from prices import calculate_monthly_returns, load_price_table

MONTHS_PER_YEAR = 12


def annualised_volatility(monthly_returns):
    return monthly_returns.std() * np.sqrt(MONTHS_PER_YEAR)


def annualised_covariance(monthly_returns):
    return monthly_returns.cov() * MONTHS_PER_YEAR


def portfolio_volatility(weights, covariance):
    """weights: Series indexed by fund. covariance: annualised, fund by fund."""
    weights = weights.reindex(covariance.index, fill_value=0)
    return np.sqrt(weights @ covariance @ weights)


def diversification_table(monthly_returns):
    """For each 50/50 pair: real volatility vs the simple average of the two volatilities."""
    covariance = annualised_covariance(monthly_returns)
    volatility = annualised_volatility(monthly_returns)
    rows = []
    for fund_a, fund_b in combinations(monthly_returns.columns, 2):
        weights = pd.Series({fund_a: 0.5, fund_b: 0.5})
        pair_volatility = portfolio_volatility(weights, covariance)
        average_volatility = (volatility[fund_a] + volatility[fund_b]) / 2
        rows.append((fund_a, fund_b, pair_volatility, average_volatility,
                     average_volatility - pair_volatility))
    columns = ["fund_a", "fund_b", "pair_volatility", "average_volatility", "diversification_benefit"]
    return pd.DataFrame(rows, columns=columns)


def compare_overlap_with_correlation(overlap_pairs, correlation_matrix):
    pairs = overlap_pairs.copy()
    pairs["correlation"] = [correlation_matrix.loc[fund_a, fund_b]
                            for fund_a, fund_b in zip(pairs["fund_a"], pairs["fund_b"])]
    link = pairs["overlap"].corr(pairs["correlation"])
    return pairs, link


def plot_overlap_vs_correlation(pairs, link, file_name):
    fig, ax = plt.subplots(figsize=(7, 5))
    ax.scatter(pairs["overlap"], pairs["correlation"])
    for _, pair in pairs.iterrows():
        ax.annotate(f"{pair['fund_a']}/{pair['fund_b']}", (pair["overlap"], pair["correlation"]),
                    fontsize=7, xytext=(3, 3), textcoords="offset points")
    ax.xaxis.set_major_formatter(plt.FuncFormatter(lambda value, _: f"{value:.0%}"))
    ax.set_xlabel("Holdings overlap")
    ax.set_ylabel("Correlation of monthly returns")
    ax.set_title(f"Do funds that own the same companies move together? (r = {link:.2f}, {len(pairs)} pairs)")
    save_chart(fig, file_name, source="Holdings files and fund prices; author's calculations")


if __name__ == "__main__":
    monthly_returns = calculate_monthly_returns(load_price_table(MAIN_FUNDS))
    print(f"Months used: {len(monthly_returns)} "
          f"({monthly_returns.index.min():%b %Y} to {monthly_returns.index.max():%b %Y})")

    volatility = annualised_volatility(monthly_returns).rename("annual_volatility")
    correlation_matrix = monthly_returns.corr()
    diversification = diversification_table(monthly_returns)

    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    volatility.to_csv(TABLES_DIR / "volatility.csv")
    correlation_matrix.to_csv(TABLES_DIR / "correlation_matrix.csv")
    diversification.to_csv(TABLES_DIR / "diversification_pairs.csv", index=False)

    print(volatility.round(3).to_string())
    print(diversification.round(3).to_string(index=False))

    plot_heatmap(correlation_matrix, "Correlation of monthly returns", "correlation_heatmap.png",
                 source="Fund prices; author's calculations", as_percent=False)

    if not (TABLES_DIR / "overlap_pairs.csv").exists():
        print("\nSkipped overlap vs correlation: run overlap.py first (it needs the holdings files).")
    else:
        overlap_pairs = pd.read_csv(TABLES_DIR / "overlap_pairs.csv")
        pairs, link = compare_overlap_with_correlation(overlap_pairs, correlation_matrix)
        pairs.to_csv(TABLES_DIR / "overlap_vs_correlation.csv", index=False)
        print(f"\nCorrelation between overlap and return correlation: {link:.2f} (only {len(pairs)} pairs)")
        plot_overlap_vs_correlation(pairs, link, "overlap_vs_correlation.png")
