"""Expected returns: the building block method (yield, growth and valuation change) and the CAPM."""
import pandas as pd

from config import (CLEAN_DIR, EQUITY_RISK_PREMIUM, MAIN_FUNDS, MARKET_FUND, RISK_FREE_RATE,
                    TABLES_DIR, VALUATION_HORIZON_YEARS)
from prices import calculate_monthly_returns, load_price_table


def valuation_change_per_year(current_pe, long_run_pe, horizon_years):
    """Yearly return from the P/E moving back to its long-run level over the horizon."""
    return (long_run_pe / current_pe) ** (1 / horizon_years) - 1


def building_block_returns(inputs, horizon_years):
    """inputs: one row per fund with dividend_yield, earnings_growth, current_pe, long_run_pe."""
    table = inputs.copy()
    table["valuation_change"] = valuation_change_per_year(
        table["current_pe"], table["long_run_pe"], horizon_years)
    table["building_block_return"] = (table["dividend_yield"] + table["earnings_growth"]
                                      + table["valuation_change"])
    return table


def calculate_beta(fund_returns, market_returns):
    return fund_returns.cov(market_returns) / market_returns.var()


def capm_return(beta, risk_free_rate, equity_risk_premium):
    return risk_free_rate + beta * equity_risk_premium


if __name__ == "__main__":
    # Hand-made table of valuation inputs, each value taken from a cited source.
    valuation_inputs = pd.read_csv(CLEAN_DIR / "valuation_inputs.csv").set_index("fund")
    expected = building_block_returns(valuation_inputs, VALUATION_HORIZON_YEARS)

    monthly_returns = calculate_monthly_returns(load_price_table(MAIN_FUNDS))
    market_returns = monthly_returns[MARKET_FUND]
    expected["beta"] = pd.Series({fund: calculate_beta(monthly_returns[fund], market_returns)
                                  for fund in MAIN_FUNDS})
    expected["capm_return"] = capm_return(expected["beta"], RISK_FREE_RATE, EQUITY_RISK_PREMIUM)
    expected["difference"] = expected["building_block_return"] - expected["capm_return"]

    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    expected.to_csv(TABLES_DIR / "expected_returns.csv")
    columns = ["dividend_yield", "earnings_growth", "valuation_change", "building_block_return",
               "beta", "capm_return", "difference"]
    print(expected[columns].round(3).to_string())
