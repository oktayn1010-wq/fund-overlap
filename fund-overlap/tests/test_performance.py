"""Tests for the performance figures: returns, beta, capture ratios and the information ratio."""
import numpy as np
import pandas as pd
import pytest

from performance import annualised_return, beta, capture_ratios, rolling_annualised_return, skill_statistics


def test_annualised_return_of_steady_growth():
    # 1% a month for 24 months is 1.01 ** 12 - 1 a year
    monthly_returns = pd.Series([0.01] * 24)
    assert annualised_return(monthly_returns) == pytest.approx(1.01 ** 12 - 1)


def test_rolling_return_needs_a_full_window():
    monthly_returns = pd.Series([0.01] * 40)
    rolling = rolling_annualised_return(monthly_returns, 36)
    assert rolling.isna().sum() == 35
    assert rolling.iloc[-1] == pytest.approx(1.01 ** 12 - 1)


def test_fund_equal_to_benchmark_plus_noise_has_small_information_ratio():
    rng = np.random.default_rng(0)
    benchmark = pd.Series(rng.normal(0.007, 0.04, 120))
    fund = benchmark + rng.normal(0, 0.01, 120)
    stats = skill_statistics(fund, benchmark, 36)
    assert stats["years"] == 10
    assert abs(stats["t_stat"]) < 3
    assert stats["t_stat"] == pytest.approx(stats["information_ratio"] * np.sqrt(10))


def test_fund_that_doubles_the_benchmark_has_beta_two_and_capture_two():
    benchmark = pd.Series([0.02, -0.01, 0.03, -0.02, 0.01, 0.015])
    fund = benchmark * 2
    assert beta(fund, benchmark) == pytest.approx(2)
    up_capture, down_capture = capture_ratios(fund, benchmark)
    assert up_capture == pytest.approx(2)
    assert down_capture == pytest.approx(2)


def test_fund_that_only_follows_rises_has_zero_down_capture():
    benchmark = pd.Series([0.02, -0.01, 0.03, -0.02])
    fund = benchmark.clip(lower=0)
    up_capture, down_capture = capture_ratios(fund, benchmark)
    assert up_capture == pytest.approx(1)
    assert down_capture == pytest.approx(0)


def test_skill_statistics_include_beta_and_capture():
    rng = np.random.default_rng(1)
    benchmark = pd.Series(rng.normal(0.007, 0.04, 120))
    stats = skill_statistics(benchmark * 1.0, benchmark, 36)
    assert stats["beta"] == pytest.approx(1)
    assert stats["up_capture"] == pytest.approx(1)
    assert stats["down_capture"] == pytest.approx(1)
