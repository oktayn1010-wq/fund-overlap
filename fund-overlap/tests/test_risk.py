"""Tests for the risk figures: volatility and the benefit of holding several funds."""
import numpy as np
import pandas as pd
import pytest

from risk import portfolio_volatility


def test_uncorrelated_funds_by_hand():
    # Two funds, 20% volatility each, no correlation, 50/50:
    # sqrt(0.5^2 * 0.04 + 0.5^2 * 0.04) = sqrt(0.02)
    covariance = pd.DataFrame([[0.04, 0.0], [0.0, 0.04]], index=["A", "B"], columns=["A", "B"])
    weights = pd.Series({"A": 0.5, "B": 0.5})
    assert portfolio_volatility(weights, covariance) == pytest.approx(np.sqrt(0.02))


def test_perfectly_correlated_funds_give_no_benefit():
    covariance = pd.DataFrame([[0.04, 0.04], [0.04, 0.04]], index=["A", "B"], columns=["A", "B"])
    weights = pd.Series({"A": 0.5, "B": 0.5})
    assert portfolio_volatility(weights, covariance) == pytest.approx(0.2)
