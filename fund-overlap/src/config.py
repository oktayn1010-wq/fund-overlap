"""Folder paths and the list of funds that the rest of the analysis uses."""
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parent.parent

RAW_HOLDINGS_DIR = PROJECT_ROOT / "data" / "raw" / "holdings"
RAW_PRICES_DIR = PROJECT_ROOT / "data" / "raw" / "prices"
CLEAN_DIR = PROJECT_ROOT / "data" / "clean"
TABLES_DIR = PROJECT_ROOT / "outputs" / "tables"
CHARTS_DIR = PROJECT_ROOT / "outputs" / "charts"

MAIN_FUNDS = ["VWRP", "CNX1", "VUSA", "FUNDSMITH", "SMT"]
ACTIVE_FUNDS = ["FUNDSMITH", "SMT"]
TRACKER_FUNDS = ["VWRP", "CNX1", "VUSA"]

# The global market used for beta and as "the diversified option".
MARKET_FUND = "VWRP"

START_DATE = "2016-10-01"
END_DATE = "2026-12-01"   # end date is exclusive: this includes all of November


# Prices

# Funds priced from Yahoo Finance. VWRP launched in 2019, so its price history
# comes from VWRL (same index, dividends paid out) using dividend-adjusted prices.
YAHOO_TICKERS = {
    "VWRP": "VWRL.L",
    "CNX1": "CNX1.L",
    "VUSA": "VUSA.L",
    "SMT": "SMT.L",
    "FUNDSMITH": "0P0000RU81.L",  # Fundsmith Equity I Acc; Yahoo lists OEICs under 0P... codes
    "BOND": "VGOV.L",  # a UK gilt tracker for the cautious portfolio
    "VFEM": "VFEM.L",  # Vanguard FTSE Emerging Markets, a starting tracker on the site
}

# Each active fund's benchmark index, priced through a tracker of it (Yahoo has no index levels in pounds).
# Fundsmith's factsheet names the MSCI World index: iShares Core MSCI World (SWDA). Scottish Mortgage's
# annual report names the FTSE All-World index: VWRL, the same prices used for VWRP.
BENCHMARK_TICKERS = {
    "FUNDSMITH_BENCHMARK": "SWDA.L",
    "SMT_BENCHMARK": "VWRL.L",
}

# Funds whose prices are downloaded by hand, if Yahoo doesn't carry them.
# Format: "NAME": {"file": "name_raw.csv", "date_column": "Date", "price_column": "Price"}
MANUAL_PRICE_FILES = {}

# Each active fund's own benchmark, from its factsheet. The value is the name of
# the price file in data/raw/prices (without .csv).
BENCHMARKS = {
    "FUNDSMITH": "FUNDSMITH_BENCHMARK",
    "SMT": "SMT_BENCHMARK",
}

# The ~25 extra funds for clustering: name -> Yahoo ticker. Fill in on 22 Nov.
CLUSTER_FUND_TICKERS = {}

# Funds with fewer months than this are left out of clustering.
MIN_MONTHS_FOR_CLUSTERING = 60


# Holdings

# How to read each raw holdings file. Fill in after opening the files on 19 Nov:
# the number of rows above the header, and which raw column becomes which clean column.
HOLDINGS_FILES = {
    "VWRP": {
        "file": "vwrp_2026-11-19.csv",
        "skip_rows": 0,
        "columns": {"ISIN": "isin", "Holding name": "name", "% of funds": "weight",
                    "Sector": "sector", "Country": "country"},
        "weight_in_percent": True,
    },
    "CNX1": {
        "file": "cnx1_2026-11-19.csv",
        "skip_rows": 0,
        "columns": {"ISIN": "isin", "Name": "name", "Weight (%)": "weight",
                    "Sector": "sector", "Location": "country"},
        "weight_in_percent": True,
    },
    "VUSA": {
        "file": "vusa_2026-11-19.csv",
        "skip_rows": 0,
        "columns": {"ISIN": "isin", "Holding name": "name", "% of funds": "weight",
                    "Sector": "sector", "Country": "country"},
        "weight_in_percent": True,
    },
}

# Rows with these sector labels are cash, futures or FX, not companies.
NON_EQUITY_SECTORS = {"Cash", "Cash and/or Derivatives", "Derivatives", "Other"}

# Map each provider's sector label to one of the 11 GICS sectors.
# Labels not listed here are kept as they are and printed so you can add them.
SECTOR_NAMES = {
    "Information Technology": "Information Technology",
    "Technology": "Information Technology",
    "Health Care": "Health Care",
    "Financials": "Financials",
    "Consumer Discretionary": "Consumer Discretionary",
    "Consumer Staples": "Consumer Staples",
    "Communication": "Communication Services",
    "Communication Services": "Communication Services",
    "Industrials": "Industrials",
    "Energy": "Energy",
    "Materials": "Materials",
    "Basic Materials": "Materials",
    "Utilities": "Utilities",
    "Real Estate": "Real Estate",
}

COUNTRY_NAMES = {
    "USA": "United States",
    "US": "United States",
    "UK": "United Kingdom",
}

# Different share classes of one company, e.g. Alphabet class C -> class A.
# Key: the ISIN to replace. Value: the ISIN to use instead. Look both up yourself.
SAME_COMPANY_ISINS = {}


# Fees

START_VALUE = 10_000
FEE_YEARS = 30
GROSS_RETURN = 0.07  # assumed yearly return before fees, nominal


# Performance

ROLLING_WINDOW_MONTHS = 36


# Expected returns

VALUATION_HORIZON_YEARS = 10
RISK_FREE_RATE = 0.045      # UK gilt yield; replace with the figure you look up, and cite it
EQUITY_RISK_PREMIUM = 0.045  # replace with a cited estimate


# Monte Carlo

RANDOM_SEED = 42
NUM_SIMULATIONS = 10_000
SIMULATION_MONTHS = 120

# Each portfolio's weights must add up to 1.
PORTFOLIOS = {
    "Cautious": {"VWRP": 0.4, "VUSA": 0.1, "FUNDSMITH": 0.1, "BOND": 0.4},
    "Balanced": {"VWRP": 0.6, "VUSA": 0.1, "FUNDSMITH": 0.1, "BOND": 0.2},
    "Growth": {"VWRP": 0.6, "CNX1": 0.2, "SMT": 0.2},
}

# Expected yearly returns for funds not covered by the equity methods,
# e.g. a bond fund's yield to maturity from its factsheet.
EXTRA_EXPECTED_RETURNS = {"BOND": 0.04}


# Charts

CHART_COLOURS = ["#1f4e79", "#c55a11", "#548235", "#7030a0", "#bf9000", "#2e75b6", "#7f7f7f"]
CHART_DPI = 200
