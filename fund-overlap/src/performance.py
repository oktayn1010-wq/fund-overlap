"""Manager performance against a benchmark: returns, excess return, beta, capture ratios and the t statistic."""
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

from charts import save_chart
from config import ACTIVE_FUNDS, BENCHMARKS, ROLLING_WINDOW_MONTHS, TABLES_DIR
from prices import calculate_monthly_returns, load_price_table

MONTHS_PER_YEAR = 12


def annualised_return(monthly_returns):
    growth = (1 + monthly_returns).prod()
    return growth ** (MONTHS_PER_YEAR / len(monthly_returns)) - 1


def rolling_annualised_return(monthly_returns, window_months):
    window_growth = (1 + monthly_returns).rolling(window_months).apply(np.prod, raw=True)
    return window_growth ** (MONTHS_PER_YEAR / window_months) - 1


def rolling_excess_return(fund_returns, benchmark_returns, window_months):
    fund_rolling = rolling_annualised_return(fund_returns, window_months)
    benchmark_rolling = rolling_annualised_return(benchmark_returns, window_months)
    return (fund_rolling - benchmark_rolling).dropna()


def beta(fund_returns, benchmark_returns):
    """How far the fund moves for each 1% move in the benchmark (1.2 means 1.2%)."""
    return np.cov(fund_returns, benchmark_returns)[0, 1] / np.var(benchmark_returns, ddof=1)


def capture_ratios(fund_returns, benchmark_returns):
    """The fund's average monthly return as a share of the benchmark's, in rising and in falling months.

    Up capture of 1.1 means the fund gained 10% more than the benchmark in rising months.
    Down capture of 0.9 means it lost 10% less in falling months. Lower down capture is better.
    """
    rising, falling = benchmark_returns > 0, benchmark_returns < 0
    up_capture = fund_returns[rising].mean() / benchmark_returns[rising].mean() if rising.any() else np.nan
    down_capture = fund_returns[falling].mean() / benchmark_returns[falling].mean() if falling.any() else np.nan
    return up_capture, down_capture


def skill_statistics(fund_returns, benchmark_returns, window_months):
    active_returns = fund_returns - benchmark_returns
    average_active_return = active_returns.mean() * MONTHS_PER_YEAR
    tracking_error = active_returns.std() * np.sqrt(MONTHS_PER_YEAR)
    information_ratio = average_active_return / tracking_error
    years = len(active_returns) / MONTHS_PER_YEAR
    excess_by_window = rolling_excess_return(fund_returns, benchmark_returns, window_months)
    up_capture, down_capture = capture_ratios(fund_returns, benchmark_returns)

    return {
        "fund_return": annualised_return(fund_returns),
        "benchmark_return": annualised_return(benchmark_returns),
        "average_active_return": average_active_return,
        "tracking_error": tracking_error,
        "information_ratio": information_ratio,
        "t_stat": information_ratio * np.sqrt(years),
        "beta": beta(fund_returns, benchmark_returns),
        "up_capture": up_capture,
        "down_capture": down_capture,
        "years": years,
        "windows_beaten": (excess_by_window > 0).mean(),
        "number_of_windows": len(excess_by_window),
    }


def plot_rolling_excess(excess_by_fund, file_name):
    fig, ax = plt.subplots(figsize=(8, 5))
    for fund, excess in excess_by_fund.items():
        ax.plot(excess, label=fund)
    ax.axhline(0, color="black", linewidth=0.8)
    ax.yaxis.set_major_formatter(plt.FuncFormatter(lambda value, _: f"{value:.0%}"))
    ax.set_ylabel("Yearly return above benchmark")
    ax.set_title("Rolling 3-year return compared with each fund's benchmark")
    ax.legend(frameon=False)
    save_chart(fig, file_name, source="Fund and index prices; author's calculations")


if __name__ == "__main__":
    results = {}
    excess_by_fund = {}

    for fund in ACTIVE_FUNDS:
        benchmark = BENCHMARKS[fund]
        monthly_returns = calculate_monthly_returns(load_price_table([fund, benchmark]))
        fund_returns, benchmark_returns = monthly_returns[fund], monthly_returns[benchmark]

        results[fund] = skill_statistics(fund_returns, benchmark_returns, ROLLING_WINDOW_MONTHS)
        excess_by_fund[fund] = rolling_excess_return(fund_returns, benchmark_returns,
                                                     ROLLING_WINDOW_MONTHS)

    skill_table = pd.DataFrame(results).T
    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    skill_table.to_csv(TABLES_DIR / "skill_vs_luck.csv")
    print(skill_table.round(3).to_string())
    print("\nA t-stat above about 2 suggests skill rather than luck (roughly 95% confidence).")

    plot_rolling_excess(excess_by_fund, "rolling_excess_returns.png")
