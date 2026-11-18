"""Monthly prices: downloading, reading, saving and checking them, and turning them into monthly returns."""
import pandas as pd

from config import (BENCHMARK_TICKERS, CLUSTER_FUND_TICKERS, END_DATE, MANUAL_PRICE_FILES, RAW_PRICES_DIR,
                    START_DATE, YAHOO_TICKERS)


def download_monthly_prices(ticker, start_date, end_date):
    """Month-end prices, adjusted for dividends, from Yahoo Finance."""
    import yfinance as yf  # only needed when downloading

    daily = yf.Ticker(ticker).history(start=start_date, end=end_date, auto_adjust=True)
    if daily.empty:
        raise ValueError(f"No prices returned for {ticker}")

    daily_close = daily["Close"]
    daily_close.index = daily_close.index.tz_localize(None)
    return daily_close.resample("ME").last()


def read_manual_prices(file_name, date_column, price_column):
    raw = pd.read_csv(RAW_PRICES_DIR / file_name, parse_dates=[date_column], dayfirst=True)
    daily_close = raw.set_index(date_column)[price_column].sort_index()
    return daily_close.resample("ME").last()


def save_prices(prices, name):
    RAW_PRICES_DIR.mkdir(parents=True, exist_ok=True)
    prices.rename("price").to_csv(RAW_PRICES_DIR / f"{name}.csv", index_label="date")


def load_prices(name):
    prices = pd.read_csv(RAW_PRICES_DIR / f"{name}.csv", index_col="date", parse_dates=True)
    return prices["price"].rename(name)


def load_price_table(names):
    return pd.concat([load_prices(name) for name in names], axis=1)


def calculate_monthly_returns(price_table):
    """Simple monthly returns, keeping only months where every fund has a return."""
    return price_table.pct_change(fill_method=None).dropna()


def find_suspicious_jumps(prices, threshold=0.5):
    """Months where the price moved more than the threshold, e.g. a pence/pounds switch."""
    monthly_change = prices.pct_change(fill_method=None)
    return monthly_change[monthly_change.abs() > threshold]


def describe_price_history(prices):
    prices = prices.dropna()
    return {
        "first_month": prices.index.min().date(),
        "last_month": prices.index.max().date(),
        "months": len(prices),
        "suspicious_jumps": len(find_suspicious_jumps(prices)),
    }


if __name__ == "__main__":
    all_tickers = {**YAHOO_TICKERS, **BENCHMARK_TICKERS, **CLUSTER_FUND_TICKERS}
    failed = []

    for name, ticker in all_tickers.items():
        try:
            prices = download_monthly_prices(ticker, START_DATE, END_DATE)
        except Exception as error:  # one bad ticker should not stop the others
            failed.append((name, ticker, str(error)))
            continue
        save_prices(prices, name)

    for name, details in MANUAL_PRICE_FILES.items():
        if not (RAW_PRICES_DIR / details["file"]).exists():
            print(f"Skipped {name}: save {details['file']} in data/raw/prices first")
            continue
        prices = read_manual_prices(details["file"], details["date_column"], details["price_column"])
        save_prices(prices, name)

    for name in list(all_tickers) + list(MANUAL_PRICE_FILES):
        if (RAW_PRICES_DIR / f"{name}.csv").exists():
            print(name, describe_price_history(load_prices(name)))

    for name, ticker, reason in failed:
        print(f"FAILED {name} ({ticker}): {reason}")
