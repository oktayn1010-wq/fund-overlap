"""Tests for the clustering helpers."""
import numpy as np
import pandas as pd
import pytest

from clustering import standardise_each_fund


def test_each_fund_row_is_standardised():
    rng = np.random.default_rng(0)
    returns_table = pd.DataFrame(rng.normal(0.01, 0.05, (4, 60)))
    standardised = standardise_each_fund(returns_table)
    assert standardised.mean(axis=1).abs().max() == pytest.approx(0, abs=1e-12)
    assert standardised.std(axis=1).to_numpy() == pytest.approx(np.ones(4))
