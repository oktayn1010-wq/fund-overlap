"""Monte Carlo simulation: thousands of possible futures for each portfolio, built from real past months."""
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from charts import save_chart
from config import (EXTRA_EXPECTED_RETURNS, NUM_SIMULATIONS, PORTFOLIOS, RANDOM_SEED,
                    SIMULATION_MONTHS, START_VALUE, TABLES_DIR)
from prices import calculate_monthly_returns, load_price_table

PERCENTILES = [5, 50, 95]


def check_weights(portfolios):
    for name, weights in portfolios.items():
        total = sum(weights.values())
        if not np.isclose(total, 1):
            raise ValueError(f"{name} weights add up to {total}, not 1")


def monthly_mean_returns(expected_yearly_returns, monthly_variances):
    """Turn yearly compound returns into the average monthly return the simulation needs.

    Ups and downs drag compound growth below the simple average, so the average
    monthly return has to be about half the variance higher than the compound one.
    """
    compound_monthly = (1 + expected_yearly_returns) ** (1 / 12) - 1
    return compound_monthly + monthly_variances / 2


def simulate_portfolio_values(weights, monthly_means, history, months, num_paths, start_value, rng):
    """Returns an array of portfolio values: one row per path, one column per month.

    A bootstrap: each simulated month is one real past month (a row of history, every fund at once),
    picked at random. That keeps real crashes, fat tails and the way funds fell together.
    Each fund's history is shifted so its average equals monthly_means, so the projection uses the
    expected return rather than assuming the past 10 years repeat.
    """
    history = np.asarray(history, dtype=float)
    shifted = history - history.mean(axis=0) + np.asarray(monthly_means)
    picked = rng.integers(0, len(shifted), size=(num_paths, months))
    portfolio_returns = shifted[picked] @ weights
    path_values = start_value * np.cumprod(1 + portfolio_returns, axis=1)
    return np.hstack([np.full((num_paths, 1), start_value), path_values])


def summarise_outcomes(values_by_portfolio):
    end_value_percentiles = {name: np.percentile(path_values[:, -1], PERCENTILES)
                             for name, path_values in values_by_portfolio.items()}
    return pd.DataFrame(end_value_percentiles, index=[f"p{percentile}" for percentile in PERCENTILES]).T.round(0)


def plot_outcome_ranges(values_by_portfolio, file_name):
    fig, axes = plt.subplots(1, len(values_by_portfolio), figsize=(12, 4.5), sharey=True)
    years = np.arange(SIMULATION_MONTHS + 1) / 12

    for ax, (name, path_values) in zip(axes, values_by_portfolio.items()):
        low, middle, high = np.percentile(path_values, PERCENTILES, axis=0)
        ax.fill_between(years, low, high, alpha=0.25, label="5th to 95th percentile")
        ax.plot(years, middle, linewidth=2, label="Median")
        ax.axhline(START_VALUE, color="black", linewidth=0.8, linestyle="--")
        ax.set_title(name)
        ax.set_xlabel("Years")

    axes[0].yaxis.set_major_formatter(plt.FuncFormatter(lambda value, _: f"£{value:,.0f}"))
    axes[0].set_ylabel("Value of £10,000")
    axes[0].legend(frameon=False, loc="upper left")
    save_chart(fig, file_name, source=f"{NUM_SIMULATIONS:,} simulated paths; author's calculations")


if __name__ == "__main__":
    check_weights(PORTFOLIOS)
    funds = sorted({fund for weights in PORTFOLIOS.values() for fund in weights})

    building_blocks = pd.read_csv(TABLES_DIR / "expected_returns.csv", index_col="fund")
    expected_yearly = pd.concat([building_blocks["building_block_return"],
                                 pd.Series(EXTRA_EXPECTED_RETURNS)])[funds]

    monthly_returns = calculate_monthly_returns(load_price_table(funds))
    monthly_covariance = monthly_returns.cov().loc[funds, funds]
    monthly_means = monthly_mean_returns(expected_yearly, np.diag(monthly_covariance))

    rng = np.random.default_rng(RANDOM_SEED)
    values_by_portfolio = {}
    for name, weights in PORTFOLIOS.items():
        weight_vector = pd.Series(weights).reindex(funds, fill_value=0).to_numpy()
        values_by_portfolio[name] = simulate_portfolio_values(
            weight_vector, monthly_means.to_numpy(), monthly_returns[funds].to_numpy(),
            SIMULATION_MONTHS, NUM_SIMULATIONS, START_VALUE, rng)

    outcomes = summarise_outcomes(values_by_portfolio)
    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    outcomes.to_csv(TABLES_DIR / "monte_carlo_outcomes.csv")
    print(f"Value of £{START_VALUE:,} after {SIMULATION_MONTHS // 12} years:")
    print(outcomes.to_string())

    plot_outcome_ranges(values_by_portfolio, "monte_carlo_outcomes.png")
