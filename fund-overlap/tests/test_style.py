"""Tests for returns-based style analysis."""
import numpy as np
import pandas as pd
import pytest

from style import project_to_simplex, rolling_style_weights, selection_return, style_weights


def test_projection_keeps_weights_non_negative_and_summing_to_one():
    weights = project_to_simplex(np.array([0.9, 0.4, -0.3]))
    assert weights.min() >= 0
    assert weights.sum() == pytest.approx(1)


def test_a_fund_built_from_two_styles_is_matched_exactly():
    rng = np.random.default_rng(1)
    styles = pd.DataFrame(rng.normal(0.006, 0.04, (120, 3)), columns=["value", "growth", "gilts"])
    fund = 0.7 * styles["value"] + 0.3 * styles["gilts"]
    weights, r_squared = style_weights(fund, styles)
    assert weights["value"] == pytest.approx(0.7, abs=0.01)
    assert weights["gilts"] == pytest.approx(0.3, abs=0.01)
    assert weights["growth"] == pytest.approx(0, abs=0.01)
    assert r_squared == pytest.approx(1, abs=0.001)


def test_rolling_weights_have_one_row_per_step():
    rng = np.random.default_rng(2)
    styles = pd.DataFrame(rng.normal(0.006, 0.04, (60, 2)), columns=["a", "b"])
    fund = styles.mean(axis=1)
    rolling = rolling_style_weights(fund, styles, window_months=36, step_months=3)
    assert len(rolling) == 9   # window ends at months 36, 39, ... 60
    assert np.allclose(rolling.sum(axis=1), 1)


def test_a_fund_equal_to_its_mix_has_no_gap():
    rng = np.random.default_rng(3)
    styles = pd.DataFrame(rng.normal(0.006, 0.04, (48, 2)), columns=["a", "b"])
    weights = pd.Series([0.5, 0.5], index=["a", "b"])
    fund = styles @ weights
    result = selection_return(fund, styles, weights)
    assert result["gap"] == pytest.approx(0)
    assert result["tracking_error_to_mix"] == pytest.approx(0)
