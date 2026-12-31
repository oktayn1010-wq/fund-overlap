"""Crisis replay and return patterns, from month-end prices: past shocks, falls from a high, the range of returns
over every holding period, and the worst months. Every figure is a past result; nothing is modelled."""
import numpy as np
import pandas as pd

MONTHS_PER_YEAR = 12

# Each shock runs from the month end before it to the month end at its low.
CRISES = {
    "2018 sell-off": ("2018-09", "2018-12"),
    "Covid crash": ("2020-01", "2020-03"),
    "2022 bear market": ("2021-12", "2022-09"),
    "Gilt crisis": ("2022-08", "2022-10"),
}


def crisis_change(prices, start, end):
    """The change from the `start` month end to the `end` month end. `prices` is indexed by "YYYY-MM"."""
    if start not in prices.index or end not in prices.index:
        return np.nan
    return prices[end] / prices[start] - 1


def months_to_recover(prices, start, end):
    """Month ends after `end` until the price was back at or above its `start` level: 0 if it never fell below,
    None if it has not got back yet."""
    starting_level = prices[start]
    if prices[end] >= starting_level:
        return 0
    later = prices[prices.index > end]
    back = np.nonzero(later.to_numpy() >= starting_level)[0]
    return int(back[0]) + 1 if len(back) else None


def falls_from_high(prices):
    """How far below its previous high the price was at each month end (0 at a new high)."""
    return prices / prices.cummax() - 1


def return_range(monthly_returns, years):
    """The yearly return over every `years`-long period, one month apart. Shown only when the history is at least
    twice as long, so there are enough different periods to compare."""
    window = years * MONTHS_PER_YEAR
    if len(monthly_returns) < window * 2:
        return None
    growth = (1 + monthly_returns).rolling(window).apply(np.prod, raw=True).dropna()
    yearly = growth ** (MONTHS_PER_YEAR / window) - 1
    return {"periods": len(yearly), "lowest": yearly.min(), "middle": yearly.sort_values().iloc[len(yearly) // 2],
            "highest": yearly.max(), "ended_below_zero": (yearly < 0).mean()}


def month_counts(monthly_returns):
    rising, falling = monthly_returns[monthly_returns > 0], monthly_returns[monthly_returns < 0]
    return {"months": len(monthly_returns), "share_rising": len(rising) / len(monthly_returns),
            "average_rising_month": rising.mean(), "average_falling_month": falling.mean()}


def worst_months(monthly_returns, count=3):
    return monthly_returns.sort_values().head(count)


def one_in_twenty_fall(monthly_returns):
    """The fall reached or passed in the worst 5% of months. Needs at least 60 months, or it rests on two or three."""
    if len(monthly_returns) < 60:
        return None
    worst = int(np.ceil(len(monthly_returns) * 0.05))
    return monthly_returns.sort_values().iloc[worst - 1]


def months_ahead_of_benchmark(fund_returns, benchmark_returns):
    """Share of months ahead, with the average lead and lag beside it: a count alone hides how big the gaps were."""
    gap = fund_returns - benchmark_returns
    return {"share_ahead": (gap > 0).mean(), "average_lead": gap[gap > 0].mean(), "average_lag": gap[gap < 0].mean()}


def crisis_table(price_table):
    """Each investment's change through each shock. `price_table` has one column per investment."""
    return pd.DataFrame({name: price_table.apply(lambda prices: crisis_change(prices.dropna(), start, end))
                         for name, (start, end) in CRISES.items()})
