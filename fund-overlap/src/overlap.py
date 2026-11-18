"""Holdings overlap: how much of two funds' money is in the same companies."""
from itertools import combinations

import numpy as np
import pandas as pd

from charts import plot_heatmap
from config import MAIN_FUNDS, TABLES_DIR
from holdings import load_all_clean_holdings


def calculate_overlap(fund_a_weights, fund_b_weights):
    """Weights are Series indexed by ISIN, each adding up to 1."""
    shared_isins = fund_a_weights.index.intersection(fund_b_weights.index)
    smaller_weights = np.minimum(fund_a_weights[shared_isins], fund_b_weights[shared_isins])
    return smaller_weights.sum()


def list_shared_holdings(holdings_a, holdings_b):
    shared = holdings_a.merge(holdings_b, on="isin", suffixes=("_a", "_b"))
    shared["overlap_weight"] = np.minimum(shared["weight_a"], shared["weight_b"])
    shared = shared.rename(columns={"name_a": "name"})
    columns = ["isin", "name", "weight_a", "weight_b", "overlap_weight"]
    return shared[columns].sort_values("overlap_weight", ascending=False).reset_index(drop=True)


def list_unmatched_holdings(holdings_a, holdings_b):
    """Holdings of fund A that fund B does not have. Useful for spotting matching problems."""
    return holdings_a[~holdings_a["isin"].isin(holdings_b["isin"])]


def build_overlap_matrix(holdings_by_fund):
    weights_by_fund = {fund: holdings.set_index("isin")["weight"]
                       for fund, holdings in holdings_by_fund.items()}
    funds = list(weights_by_fund)
    matrix = pd.DataFrame(1.0, index=funds, columns=funds)

    for fund_a, fund_b in combinations(funds, 2):
        overlap = calculate_overlap(weights_by_fund[fund_a], weights_by_fund[fund_b])
        matrix.loc[fund_a, fund_b] = overlap
        matrix.loc[fund_b, fund_a] = overlap
    return matrix


def matrix_to_pairs(matrix, value_name):
    """One row per fund pair, from a symmetric fund-by-fund matrix."""
    rows = [(fund_a, fund_b, matrix.loc[fund_a, fund_b])
            for fund_a, fund_b in combinations(matrix.index, 2)]
    return pd.DataFrame(rows, columns=["fund_a", "fund_b", value_name])


if __name__ == "__main__":
    holdings_by_fund = load_all_clean_holdings(MAIN_FUNDS)

    shared = list_shared_holdings(holdings_by_fund["VWRP"], holdings_by_fund["CNX1"])
    print("VWRP vs CNX1, largest shared holdings:")
    print(shared.head(10).to_string(index=False))
    unmatched = list_unmatched_holdings(holdings_by_fund["CNX1"], holdings_by_fund["VWRP"])
    print(f"\nCNX1 holdings not found in VWRP: {len(unmatched)}")
    print(unmatched[["isin", "name", "weight"]].to_string(index=False))

    overlap_matrix = build_overlap_matrix(holdings_by_fund)
    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    overlap_matrix.to_csv(TABLES_DIR / "overlap_matrix.csv")
    overlap_pairs = matrix_to_pairs(overlap_matrix, "overlap")
    overlap_pairs.to_csv(TABLES_DIR / "overlap_pairs.csv", index=False)

    print("\nOverlap by pair, highest first:")
    print(overlap_pairs.sort_values("overlap", ascending=False).to_string(index=False))

    plot_heatmap(overlap_matrix, "Portfolio overlap between funds", "overlap_heatmap.png",
                 source="Fund provider holdings files; author's calculations")
