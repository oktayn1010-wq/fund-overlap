"""Tests for the Monte Carlo simulation: weights, repeatability and the shape of each path."""
import numpy as np
import pytest

from monte_carlo import check_weights, simulate_portfolio_values


def test_weights_must_add_to_one():
    with pytest.raises(ValueError):
        check_weights({"Bad": {"A": 0.5, "B": 0.6}})


def test_no_risk_means_every_path_is_the_same():
    rng = np.random.default_rng(0)
    history = np.full((24, 1), 0.03)   # a flat history: every month the same
    path_values = simulate_portfolio_values(np.array([1.0]), np.array([0.01]), history,
                                       months=12, num_paths=5, start_value=100, rng=rng)
    assert path_values.shape == (5, 13)
    assert path_values[:, -1] == pytest.approx(np.full(5, 100 * 1.01 ** 12))


def test_same_seed_gives_same_results():
    history = np.random.default_rng(1).normal(0.006, 0.04, size=(60, 2))
    def run():
        rng = np.random.default_rng(42)
        return simulate_portfolio_values(np.array([0.5, 0.5]), np.array([0.005, 0.007]), history,
                                         months=24, num_paths=100, start_value=10_000, rng=rng)
    assert np.array_equal(run(), run())


def test_every_simulated_month_is_a_shifted_real_month():
    history = np.array([[0.10], [-0.20], [0.04]])
    rng = np.random.default_rng(3)
    path_values = simulate_portfolio_values(np.array([1.0]), np.array([0.0]), history,
                                       months=50, num_paths=20, start_value=1, rng=rng)
    monthly = path_values[:, 1:] / path_values[:, :-1] - 1
    shifted = history[:, 0] - history.mean()
    assert np.isin(np.round(monthly, 12), np.round(shifted, 12)).all()


def test_average_month_matches_the_expected_return():
    history = np.random.default_rng(5).standard_t(4, size=(120, 1)) * 0.03 + 0.02
    rng = np.random.default_rng(6)
    path_values = simulate_portfolio_values(np.array([1.0]), np.array([0.005]), history,
                                       months=120, num_paths=4000, start_value=1, rng=rng)
    monthly = path_values[:, 1:] / path_values[:, :-1] - 1
    assert monthly.mean() == pytest.approx(0.005, abs=0.0005)


def test_funds_move_together_as_they_did_in_the_past():
    # Two funds that always moved in opposite directions must still do so in every simulated month.
    history = np.array([[0.05, -0.05], [-0.03, 0.03], [0.02, -0.02]])
    rng = np.random.default_rng(7)
    first_fund_paths = simulate_portfolio_values(np.array([1.0, 0.0]), np.zeros(2), history, 30, 10, 1, np.random.default_rng(7))
    second_fund_paths = simulate_portfolio_values(np.array([0.0, 1.0]), np.zeros(2), history, 30, 10, 1, np.random.default_rng(7))
    first_returns = first_fund_paths[:, 1:] / first_fund_paths[:, :-1] - 1
    second_returns = second_fund_paths[:, 1:] / second_fund_paths[:, :-1] - 1
    assert np.allclose(first_returns, -second_returns)
