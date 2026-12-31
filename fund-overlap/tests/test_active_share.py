"""Tests for the active share range."""
import pandas as pd
import pytest

from active_share import active_share_range, fee_per_unit_active_share, shared_weight


def test_identical_complete_holdings_have_no_active_share():
    weights = pd.Series({"A": 0.5, "B": 0.3, "C": 0.2})
    assert shared_weight(weights, weights) == pytest.approx(1)
    assert active_share_range(weights, weights) == pytest.approx((0, 0))


def test_no_shared_companies_in_complete_lists_is_fully_active():
    fund = pd.Series({"A": 0.6, "B": 0.4})
    index = pd.Series({"C": 0.5, "D": 0.5})
    least, most = active_share_range(fund, index)
    assert most == pytest.approx(1)
    # Each fund holding could be up to 0.5 in the index and each index holding up to 0.4 in the fund, so the most
    # that could be shared is capped at 100% and the least active share is 0.
    assert least == pytest.approx(0)


def test_partial_lists_give_a_range_that_contains_the_upper_bound():
    fund = pd.Series({"A": 0.08, "B": 0.06})
    index = pd.Series({"A": 0.05, "C": 0.04})
    least, most = active_share_range(fund, index)
    assert least <= most
    assert most == pytest.approx(1 - 0.05)


def test_fee_per_unit_of_active_share():
    assert fee_per_unit_active_share(0.009, 0.002, 0.7) == pytest.approx(0.01)
