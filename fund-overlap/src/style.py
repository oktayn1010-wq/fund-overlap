"""Returns-based style analysis (Sharpe, 1992): the mix of style indexes whose returns track a fund's most closely.

The weights are each at least 0 and add up to 1, found by minimising the squared gap between the fund's monthly
returns and the mix's. The result describes how the fund behaved, not what it owns.
"""
import numpy as np
import pandas as pd

MONTHS_PER_YEAR = 12


def project_to_simplex(values):
    """The closest point to `values` whose entries are all at least 0 and add up to 1 (Duchi et al., 2008)."""
    ordered = np.sort(values)[::-1]
    running_total = np.cumsum(ordered) - 1
    positions = np.arange(1, len(values) + 1)
    last = np.nonzero(ordered - running_total / positions > 0)[0][-1]
    return np.maximum(values - running_total[last] / (last + 1), 0)


def style_weights(fund_returns, style_returns, iterations=3000):
    """Projected gradient descent on the squared tracking gap. `style_returns` has one column per style index."""
    x = style_returns.to_numpy()
    y = fund_returns.to_numpy()
    xtx, xty = x.T @ x, x.T @ y
    step = 1 / max(np.trace(xtx), 1e-9)   # small enough to converge, as the trace bounds the largest eigenvalue
    weights = np.full(x.shape[1], 1 / x.shape[1])
    for _ in range(iterations):
        weights = project_to_simplex(weights - step * (xtx @ weights - xty))
    residual = y - x @ weights
    r_squared = 1 - residual.var() / y.var()
    return pd.Series(weights, index=style_returns.columns), r_squared


def rolling_style_weights(fund_returns, style_returns, window_months=36, step_months=3):
    """The style weights over each window, one row per window end, `step_months` apart."""
    rows = {}
    for end in range(window_months, len(fund_returns) + 1, step_months):
        window = slice(end - window_months, end)
        weights, _ = style_weights(fund_returns.iloc[window], style_returns.iloc[window])
        rows[fund_returns.index[end - 1]] = weights
    return pd.DataFrame(rows).T


def yearly_return(monthly_returns):
    return (1 + monthly_returns).prod() ** (MONTHS_PER_YEAR / len(monthly_returns)) - 1


def selection_return(fund_returns, style_returns, weights):
    """The fund against its matching mix held unchanged: the yearly return gap and the tracking error to the mix."""
    mix_returns = style_returns @ weights
    gap = fund_returns - mix_returns
    return {
        "fund_return": yearly_return(fund_returns),
        "mix_return": yearly_return(mix_returns),
        "gap": yearly_return(fund_returns) - yearly_return(mix_returns),
        "tracking_error_to_mix": gap.std() * np.sqrt(MONTHS_PER_YEAR),
    }
