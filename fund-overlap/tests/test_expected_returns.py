"""Tests for the expected return methods, worked by hand."""
import pandas as pd
import pytest

from expected_returns import calculate_beta, capm_return, valuation_change_per_year


def test_no_valuation_change_when_pe_is_normal():
    assert valuation_change_per_year(20, 20, 10) == pytest.approx(0)


def test_expensive_market_gives_negative_valuation_change():
    # P/E falling from 30 to 20 over 10 years
    assert valuation_change_per_year(30, 20, 10) == pytest.approx((20 / 30) ** 0.1 - 1)


def test_beta_of_double_the_market_is_two():
    market = pd.Series([0.01, -0.02, 0.03, 0.00, 0.015])
    assert calculate_beta(market * 2, market) == pytest.approx(2)


def test_capm_by_hand():
    assert capm_return(1.2, 0.04, 0.05) == pytest.approx(0.10)
