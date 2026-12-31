"""Tests for the crisis replay and return patterns."""
import numpy as np
import pandas as pd
import pytest

from drawdowns import (crisis_change, falls_from_high, month_counts, months_ahead_of_benchmark, months_to_recover,
                       one_in_twenty_fall, return_range, worst_months)

MONTHS = pd.period_range("2019-01", periods=8, freq="M").astype(str)


def test_crisis_change_and_recovery():
    prices = pd.Series([100, 90, 80, 85, 95, 101, 102, 103], index=MONTHS)
    assert crisis_change(prices, "2019-01", "2019-03") == pytest.approx(-0.2)
    assert months_to_recover(prices, "2019-01", "2019-03") == 3   # back above 100 at the end of June


def test_a_price_that_never_recovers():
    prices = pd.Series([100, 90, 80, 85, 86, 87, 88, 89], index=MONTHS)
    assert months_to_recover(prices, "2019-01", "2019-03") is None


def test_falls_from_high():
    prices = pd.Series([100, 120, 90, 120, 130], index=MONTHS[:5])
    assert falls_from_high(prices).tolist() == pytest.approx([0, 0, -0.25, 0, 0])


def test_return_range_needs_twice_the_window():
    assert return_range(pd.Series([0.01] * 30), 2) is None
    result = return_range(pd.Series([0.01] * 48), 2)
    assert result["periods"] == 25
    assert result["lowest"] == pytest.approx(1.01 ** 12 - 1)
    assert result["ended_below_zero"] == 0


def test_month_counts_and_worst_months():
    returns = pd.Series([0.02, -0.01, 0.03, -0.05, 0.01])
    counts = month_counts(returns)
    assert counts["share_rising"] == pytest.approx(0.6)
    assert counts["average_falling_month"] == pytest.approx(-0.03)
    assert worst_months(returns, 2).tolist() == [-0.05, -0.01]


def test_one_in_twenty_fall():
    assert one_in_twenty_fall(pd.Series(np.linspace(-0.1, 0.1, 40))) is None
    returns = pd.Series(np.arange(-60, 60) / 1000)   # 120 months
    assert one_in_twenty_fall(returns) == pytest.approx(-0.055)   # the 6th worst month


def test_months_ahead_of_benchmark():
    fund = pd.Series([0.02, 0.01, -0.01, 0.03])
    benchmark = pd.Series([0.01, 0.02, -0.02, 0.01])
    result = months_ahead_of_benchmark(fund, benchmark)
    assert result["share_ahead"] == pytest.approx(0.75)
    assert result["average_lag"] == pytest.approx(-0.01)
