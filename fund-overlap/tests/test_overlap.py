"""Tests for the overlap calculation, worked by hand."""
import pandas as pd
import pytest

from overlap import build_overlap_matrix, calculate_overlap, list_shared_holdings


def make_holdings(weights):
    return pd.DataFrame({"isin": list(weights), "name": list(weights),
                         "weight": list(weights.values())})


def test_overlap_worked_by_hand():
    fund_a = pd.Series({"APPLE": 0.5, "MICROSOFT": 0.3, "SHELL": 0.2})
    fund_b = pd.Series({"APPLE": 0.2, "MICROSOFT": 0.6, "TOYOTA": 0.2})
    # Smaller weight of each shared company: Apple 0.2 + Microsoft 0.3
    assert calculate_overlap(fund_a, fund_b) == pytest.approx(0.5)


def test_fund_overlaps_fully_with_itself():
    fund = pd.Series({"APPLE": 0.7, "SHELL": 0.3})
    assert calculate_overlap(fund, fund) == pytest.approx(1.0)


def test_no_shared_companies_means_zero():
    fund_a = pd.Series({"APPLE": 1.0})
    fund_b = pd.Series({"SHELL": 1.0})
    assert calculate_overlap(fund_a, fund_b) == 0


def test_overlap_is_the_same_both_ways():
    fund_a = pd.Series({"APPLE": 0.5, "SHELL": 0.5})
    fund_b = pd.Series({"APPLE": 0.1, "TOYOTA": 0.9})
    assert calculate_overlap(fund_a, fund_b) == calculate_overlap(fund_b, fund_a)


def test_shared_holdings_sorted_largest_first():
    holdings_a = make_holdings({"APPLE": 0.5, "MICROSOFT": 0.3, "SHELL": 0.2})
    holdings_b = make_holdings({"APPLE": 0.2, "MICROSOFT": 0.6, "TOYOTA": 0.2})
    shared = list_shared_holdings(holdings_a, holdings_b)
    assert shared["isin"].tolist() == ["MICROSOFT", "APPLE"]
    assert shared["overlap_weight"].sum() == pytest.approx(0.5)


def test_matrix_is_symmetric_with_ones_on_diagonal():
    holdings_by_fund = {
        "A": make_holdings({"APPLE": 0.5, "SHELL": 0.5}),
        "B": make_holdings({"APPLE": 0.2, "TOYOTA": 0.8}),
        "C": make_holdings({"SHELL": 1.0}),
    }
    matrix = build_overlap_matrix(holdings_by_fund)
    assert (matrix.values == matrix.values.T).all()
    assert matrix.loc["A", "A"] == 1
    assert matrix.loc["A", "B"] == pytest.approx(0.2)
    assert matrix.loc["B", "C"] == 0
