"""Look-through exposure: what a mix of funds holds in total, by company, sector and country."""
import matplotlib.pyplot as plt
import pandas as pd

from charts import save_chart
from config import MAIN_FUNDS, MARKET_FUND, TABLES_DIR
from holdings import load_all_clean_holdings


def look_through(holdings_by_fund, portfolio_weights):
    """What a portfolio of funds really owns: each company's weight across all the funds."""
    pieces = []
    for fund, fund_weight in portfolio_weights.items():
        holdings = holdings_by_fund[fund].copy()
        holdings["weight"] = holdings["weight"] * fund_weight
        pieces.append(holdings)

    combined = pd.concat(pieces)
    return (combined.groupby("isin", as_index=False)
            .agg(name=("name", "first"), weight=("weight", "sum"),
                 sector=("sector", "first"), country=("country", "first"))
            .sort_values("weight", ascending=False)
            .reset_index(drop=True))


def exposure_by(holdings, column):
    return holdings.groupby(column)["weight"].sum().sort_values(ascending=False)


def compare_exposure(portfolio_holdings, market_holdings, column):
    comparison = pd.DataFrame({
        "portfolio": exposure_by(portfolio_holdings, column),
        "market": exposure_by(market_holdings, column),
    }).fillna(0)
    comparison["difference"] = comparison["portfolio"] - comparison["market"]
    return comparison.sort_values("portfolio", ascending=False)


def plot_top_companies(portfolio_holdings, top_n, file_name):
    top = portfolio_holdings.head(top_n).iloc[::-1]  # largest at the top of the chart
    fig, ax = plt.subplots(figsize=(7, 6))
    ax.barh(top["name"], top["weight"])
    ax.xaxis.set_major_formatter(plt.FuncFormatter(lambda value, _: f"{value:.0%}"))
    ax.set_xlabel("Share of the combined portfolio")
    ax.set_title(f"Top {top_n} companies across all six funds")
    save_chart(fig, file_name, source="Fund provider holdings files; author's calculations")


if __name__ == "__main__":
    holdings_by_fund = load_all_clean_holdings(MAIN_FUNDS)
    equal_weights = {fund: 1 / len(MAIN_FUNDS) for fund in MAIN_FUNDS}

    portfolio_holdings = look_through(holdings_by_fund, equal_weights)
    market_holdings = holdings_by_fund[MARKET_FUND]

    top_companies = portfolio_holdings.head(20)
    sector_comparison = compare_exposure(portfolio_holdings, market_holdings, "sector")
    country_comparison = compare_exposure(portfolio_holdings, market_holdings, "country")

    TABLES_DIR.mkdir(parents=True, exist_ok=True)
    top_companies.to_csv(TABLES_DIR / "combined_top_companies.csv", index=False)
    sector_comparison.to_csv(TABLES_DIR / "combined_sectors.csv")
    country_comparison.to_csv(TABLES_DIR / "combined_countries.csv")

    print(f"Top 10 share, six-fund portfolio: {portfolio_holdings['weight'].head(10).sum():.1%}")
    print(f"Top 10 share, {MARKET_FUND} alone:   {market_holdings['weight'].nlargest(10).sum():.1%}")
    print("\nSectors:")
    print(sector_comparison.round(3).to_string())
    print("\nCountries (top 10):")
    print(country_comparison.head(10).round(3).to_string())

    plot_top_companies(portfolio_holdings, 15, "combined_top_companies.png")
