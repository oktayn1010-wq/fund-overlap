"""Serves the web pages in guide/ and fetches the latest prices from Yahoo Finance for them.

Start it with launch-app.bat, or from this folder:
    .venv\\Scripts\\python.exe server.py

Pages:   http://localhost:8000/explorer.html
API:     /api/status               is the live link available?
         /api/prices               latest month-end prices for every fund in YAHOO_TICKERS
         /api/search?q=apple       companies and funds matching what was typed
         /api/security?symbol=AAPL latest quote, today's moves and 10 years of monthly prices in pounds
         /api/quote?symbol=AAPL    just the latest quote (for refreshing)
"""
import json
import re
import sys
from datetime import date, datetime, timedelta
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

PROJECT_ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(PROJECT_ROOT / "src"))

from config import START_DATE, YAHOO_TICKERS  # noqa: E402  (needs the path above)
from prices import download_monthly_prices  # noqa: E402

HOST = "127.0.0.1"   # only this computer can connect

# Full names shown in the page for the project's funds.
FUND_NAMES = {
    "VWRP": "Vanguard FTSE All-World (VWRL prices)", "CNX1": "iShares NASDAQ 100", "VUSA": "Vanguard S&P 500",
    "FUNDSMITH": "Fundsmith Equity I Acc", "SMT": "Scottish Mortgage", "BOND": "Vanguard UK Gilt",
    "VFEM": "Vanguard FTSE Emerging Markets",
}
PORT = 8000


def fetch_latest_prices():
    """Month-end prices up to today. The current month's value is the latest close so far."""
    tomorrow = (date.today() + timedelta(days=1)).isoformat()   # Yahoo's end date is exclusive
    prices, failed = {}, {}
    for name, ticker in YAHOO_TICKERS.items():
        try:
            monthly = download_monthly_prices(ticker, START_DATE, tomorrow).dropna()
        except Exception as error:  # one bad ticker should not stop the others
            failed[name] = f"{ticker}: {error}"
            continue
        prices[name] = [[day.strftime("%Y-%m-%d"), round(float(price), 6)] for day, price in monthly.items()]
    return {
        "fetched_at": datetime.now().strftime("%Y-%m-%d %H:%M"),
        "latest_trading_day_month": date.today().strftime("%Y-%m"),
        "tickers": YAHOO_TICKERS,
        "prices": prices,
        "failed": failed,
    }


SEARCHABLE_TYPES = {"EQUITY", "ETF", "MUTUALFUND", "INDEX"}


def search_securities(query):
    """Companies, funds and indexes whose name or ticker matches what was typed."""
    import yfinance as yf

    results = yf.Search(query, max_results=10, news_count=0).quotes
    return [
        {"symbol": quote["symbol"],
         "name": quote.get("longname") or quote.get("shortname") or quote["symbol"],
         "exchange": quote.get("exchDisp") or quote.get("exchange", ""),
         "type": quote.get("typeDisp") or quote.get("quoteType", "")}
        for quote in results if quote.get("quoteType") in SEARCHABLE_TYPES
    ]


def recent_moves(ticker):
    """Today's prices every 5 minutes; if there are none (market shut, or a fund priced once a day),
    the last few days, then the last month of daily prices."""
    for period, interval in (("1d", "5m"), ("5d", "30m"), ("1mo", "1d")):
        try:
            history = ticker.history(period=period, interval=interval)
        except Exception:  # Yahoo refuses intraday data for some funds
            continue
        if not history.empty:
            return history
    raise ValueError("Yahoo returned no recent prices")


def latest_quote(symbol):
    """Last price, the day's change and today's price moves. Yahoo delays some exchanges by ~15 minutes."""
    import yfinance as yf

    ticker = yf.Ticker(symbol)
    quote_info = ticker.fast_info
    intraday = recent_moves(ticker)
    # Yahoo's official previous close; its quicker previous_close field can be a day out for London listings.
    last_price = quote_info.last_price
    previous_close = quote_info.regular_market_previous_close or quote_info.previous_close
    return {
        "symbol": symbol,
        "currency": quote_info.currency,
        "last_price": last_price,
        "previous_close": previous_close,
        "change_pct": (last_price / previous_close - 1) if previous_close else None,
        "intraday": [[moment.strftime("%d %b %H:%M"), round(float(price), 6)] for moment, price in intraday["Close"].items()],
        "fetched_at": datetime.now().strftime("%H:%M:%S"),
    }


def monthly_prices_in_pounds(symbol, currency):
    """Month-end prices converted to pounds, so returns compare fairly with UK funds."""
    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    prices = download_monthly_prices(symbol, START_DATE, tomorrow).dropna()
    if currency in ("GBp", "GBX"):   # quoted in pence
        prices = prices / 100
    elif currency != "GBP":
        pounds_to_currency = download_monthly_prices(f"GBP{currency}=X", START_DATE, tomorrow)
        prices = (prices / pounds_to_currency.reindex(prices.index)).dropna()
    return [[day.strftime("%Y-%m-%d"), round(float(price), 6)] for day, price in prices.items()]


# Trusts trade like a company's shares, but own a portfolio Yahoo doesn't list, so they are funds, not companies.
# The AIC Global sector (the peer group, 4 December 2026) and the listed private equity trusts offered in Settings.
INVESTMENT_TRUSTS = {"SMT.L", "FCIT.L", "ALW.L", "MNKS.L", "BNKR.L", "AGT.L", "BUT.L", "MWY.L", "LTI.L",
                     "HGT.L", "III.L", "PIN.L", "HVPE.L", "ICGT.L"}

SECTOR_LABELS = {
    "realestate": "Real estate", "consumer_cyclical": "Consumer cyclical", "basic_materials": "Basic materials",
    "consumer_defensive": "Consumer defensive", "technology": "Technology", "communication_services": "Communication services",
    "financial_services": "Financial services", "utilities": "Utilities", "industrials": "Industrials",
    "energy": "Energy", "healthcare": "Healthcare",
}


def fund_holdings(symbol):
    """What Yahoo knows a fund owns: its top 10 holdings (matched across funds by Yahoo symbol),
    its full sector split and, when listed, its yearly fee. A single company simply owns itself."""
    import yfinance as yf

    ticker = yf.Ticker(symbol)
    try:
        funds_data = ticker.funds_data
        top = funds_data.top_holdings
    except Exception:  # not a fund: a company, an index, or a trust Yahoo has no breakdown for
        if ticker.fast_info.quote_type == "EQUITY" and symbol.upper() not in INVESTMENT_TRUSTS:
            return {"kind": "company", "holdings": [{"id": symbol, "name": symbol, "weight": 1.0}], "sectors": {}, "fee": None}
        return {"kind": "none", "holdings": [], "sectors": {}, "fee": None}

    holdings = [{"id": str(held_symbol), "name": str(row["Name"]), "weight": float(row["Holding Percent"])}
                for held_symbol, row in top.iterrows()]
    sectors = {SECTOR_LABELS.get(key, key.replace("_", " ").capitalize()): float(weight)
               for key, weight in funds_data.sector_weightings.items() if weight}
    fee = None
    try:
        expense_ratio = funds_data.fund_operations.loc["Annual Report Expense Ratio"].iloc[0]
        fee = float(expense_ratio) if expense_ratio == expense_ratio and expense_ratio is not None else None
    except Exception:
        pass
    return {"kind": "fund", "holdings": holdings, "sectors": sectors, "fee": fee}


def without_nan(value):
    """The same data with every NaN or infinity replaced by None, so it can be sent as JSON."""
    if isinstance(value, float) and (value != value or value in (float("inf"), float("-inf"))):
        return None
    if isinstance(value, dict):
        return {key: without_nan(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [without_nan(item) for item in value]
    return value


def pounds_per_unit(currency):
    """How many pounds one unit of a currency is worth today (pence count as 1/100 of a pound)."""
    import yfinance as yf

    if currency in ("GBP", None):
        return 1.0
    if currency in ("GBp", "GBX"):
        return 0.01
    return 1 / yf.Ticker(f"GBP{currency}=X").fast_info.last_price


def growth_rate(yearly_values, years):
    """Yearly compound growth between the newest value and the one `years` earlier, or None."""
    yearly_values = [value for value in yearly_values if value == value]   # drop missing years (NaN != NaN)
    if len(yearly_values) <= years or yearly_values[0] <= 0 or yearly_values[years] <= 0:
        return None
    return (yearly_values[0] / yearly_values[years]) ** (1 / years) - 1


def relative_strength_index(closes, periods=14):
    change = closes.diff().dropna()
    average_gain = change.clip(lower=0).rolling(periods).mean().iloc[-1]
    average_loss = (-change.clip(upper=0)).rolling(periods).mean().iloc[-1]
    if not average_loss:
        return 100.0
    return 100 - 100 / (1 + average_gain / average_loss)


def analyst_counts(ticker):
    """This month's analyst ratings: how many say strong buy, buy, hold, sell, strong sell."""
    try:
        latest = ticker.recommendations_summary.iloc[0]
    except Exception:
        return None
    return {key: int(latest[key]) for key in ("strongBuy", "buy", "hold", "sell", "strongSell")}


def fund_factors(ticker, info):
    """Facts for an ETF, fund or trust. Performance and risk are worked out in the page from prices."""
    get = info.get
    fee = get("netExpenseRatio") or get("annualReportExpenseRatio")
    assets = get("totalAssets") or get("netAssets")
    fund_currency = "GBP" if get("currency") in ("GBp", "GBX") else get("currency")
    inception = get("fundInceptionDate")
    return {
        "kind": "fund",
        "basic": {"name": get("longName") or get("shortName"), "exchange": get("exchange"), "currency": get("currency"),
                  "type": get("legalType") or get("quoteType"), "family": get("fundFamily"), "category": get("category"),
                  "launched": datetime.fromtimestamp(inception).strftime("%Y") if inception else None},
        "fund": {"fee": fee / 100 if fee is not None else None,   # Yahoo gives 0.07 for 0.07%
                 "assets_gbp_m": assets * pounds_per_unit(fund_currency) / 1e6 if assets else None,
                 "yield": get("yield"), "beta_3y": get("beta3Year"),
                 "morningstar_rating": get("morningStarOverallRating"), "morningstar_risk": get("morningStarRiskRating")},
        "currency_risk": {"trading_currency": get("currency"), "unhedged_vs_gbp": get("currency") not in ("GBP", "GBp", "GBX")},
    }


def screener_factors(symbol):
    """The screener's factors for one company, straight from Yahoo; funds and ETFs get fund_factors instead. Ratios are fractions (0.25 = 25%).
    Returns, volatility, drawdown and benchmark checks are worked out in the page from the price history."""
    import yfinance as yf

    ticker = yf.Ticker(symbol)
    info = ticker.info
    get = info.get
    if get("quoteType") != "EQUITY" or symbol.upper() in INVESTMENT_TRUSTS:
        return fund_factors(ticker, info)
    # Yahoo quotes London share prices in pence but their market value in pounds.
    value_currency = "GBP" if get("currency") in ("GBp", "GBX") else get("currency")
    market_value_to_pounds = pounds_per_unit(value_currency)
    reports_to_pounds = pounds_per_unit(get("financialCurrency") or get("currency"))
    try:
        income = ticker.income_stmt
        revenue_history = list(income.loc["Total Revenue"].values) if "Total Revenue" in income.index else []
        eps_history = list(income.loc["Diluted EPS"].values) if "Diluted EPS" in income.index else []
    except Exception:
        revenue_history, eps_history = [], []
    closes = ticker.history(period="6mo")["Close"]
    try:
        isin = ticker.isin if ticker.isin not in ("-", None) else None
    except Exception:
        isin = None

    def per_cent(key):   # Yahoo gives some figures as percentages (3.29 = 3.29%)
        value = get(key)
        return value / 100 if value is not None else None

    def money_in_pounds_m(value, to_pounds):
        return value * to_pounds / 1e6 if value is not None else None

    revenue = get("totalRevenue")
    free_cash_flow = get("freeCashflow")
    price = get("currentPrice") or get("regularMarketPrice")
    bid, ask = get("bid"), get("ask")
    return {
        "kind": "company",
        "basic": {"name": get("longName"), "isin": isin, "exchange": get("exchange"), "currency": get("currency"),
                  "sector": get("sector"), "industry": get("industry"), "country": get("country"),
                  "market_cap_gbp_m": money_in_pounds_m(get("marketCap"), market_value_to_pounds),
                  "revenue_gbp_m": money_in_pounds_m(revenue, reports_to_pounds)},
        "fundamentals": {"revenue_growth_yoy": get("revenueGrowth"), "revenue_growth_3y": growth_rate(revenue_history, 3),
                         "gross_margin": get("grossMargins"), "operating_margin": get("operatingMargins"),
                         "net_margin": get("profitMargins"), "eps": get("trailingEps"),
                         "eps_growth_3y": growth_rate(eps_history, 3)},
        "balance_sheet": {"free_cash_flow_gbp_m": money_in_pounds_m(free_cash_flow, reports_to_pounds),
                          "fcf_margin": free_cash_flow / revenue if free_cash_flow and revenue else None,
                          "debt_to_equity": per_cent("debtToEquity"), "current_ratio": get("currentRatio"),
                          "quick_ratio": get("quickRatio"), "cash_gbp_m": money_in_pounds_m(get("totalCash"), reports_to_pounds)},
        "dividends": {"yield": per_cent("dividendYield"), "payout_ratio": get("payoutRatio"),
                      "five_year_average_yield": per_cent("fiveYearAvgDividendYield")},
        "valuation": {"pe": get("trailingPE"), "forward_pe": get("forwardPE"), "price_to_book": get("priceToBook"),
                      "peg": get("trailingPegRatio") or get("pegRatio"), "ev_to_ebitda": get("enterpriseToEbitda")},
        "quality": {"beta": get("beta"), "insider_ownership": get("heldPercentInsiders"),
                    "institutional_ownership": get("heldPercentInstitutions"),
                    "analyst_view": get("recommendationKey"), "analyst_count": get("numberOfAnalystOpinions"),
                    "target_vs_price": get("targetMeanPrice") / price - 1 if get("targetMeanPrice") and price else None,
                    "target_low_vs_price": get("targetLowPrice") / price - 1 if get("targetLowPrice") and price else None,
                    "target_high_vs_price": get("targetHighPrice") / price - 1 if get("targetHighPrice") and price else None,
                    "analyst_mean_score": get("recommendationMean"),   # 1 = strong buy … 5 = strong sell
                    "analyst_counts": analyst_counts(ticker)},
        "liquidity": {"average_daily_volume": get("averageVolume"),
                      "bid_ask_spread": (ask - bid) / ((ask + bid) / 2) if bid and ask else None},
        "timing": {"rsi_14": relative_strength_index(closes) if len(closes) > 20 else None,
                   "vs_50_day_average": price / get("fiftyDayAverage") - 1 if price and get("fiftyDayAverage") else None,
                   "vs_200_day_average": price / get("twoHundredDayAverage") - 1 if price and get("twoHundredDayAverage") else None,
                   "below_52_week_high": price / get("fiftyTwoWeekHigh") - 1 if price and get("fiftyTwoWeekHigh") else None},
        "currency_risk": {"trading_currency": get("currency"), "reporting_currency": get("financialCurrency"),
                          "unhedged_vs_gbp": get("currency") not in ("GBP", "GBp", "GBX")},
    }


def security_data(symbol):
    quote = latest_quote(symbol)
    quote["monthly_gbp"] = monthly_prices_in_pounds(symbol, quote["currency"])
    quote["latest_trading_day_month"] = date.today().strftime("%Y-%m")
    quote["holdings"] = fund_holdings(symbol)
    return quote


class BadRequest(ValueError):
    """A request the server refuses before asking Yahoo anything."""


# Yahoo symbols: letters, digits and . - = ^ (for example VWRL.L, 0P0000RU81.L, BRK-B, GBPUSD=X, ^FTSE).
SYMBOL_PATTERN = re.compile(r"^[A-Za-z0-9.\-=^]{1,24}$")
SEARCH_MAX_LENGTH = 60


def checked_symbol(query):
    symbol = query.get("symbol", "").strip()
    if not symbol:
        raise BadRequest("Missing symbol, for example ?symbol=VWRL.L")
    if not SYMBOL_PATTERN.match(symbol):
        raise BadRequest(f"'{symbol[:30]}' is not a valid ticker symbol")
    return symbol


def checked_search(query):
    text = " ".join(query.get("q", "").split())   # trims and collapses spaces
    if any(ord(character) < 32 for character in text):
        raise BadRequest("Search text contains control characters")
    return text[:SEARCH_MAX_LENGTH]


class AppHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        path, _, query_string = self.path.partition("?")
        query = {key: found[0] for key, found in parse_qs(query_string).items()}
        try:
            if path == "/api/status":
                self.send_json({"live": True, "tickers": YAHOO_TICKERS, "fund_names": FUND_NAMES})
            elif path == "/api/prices":
                self.send_json(fetch_latest_prices())
            elif path == "/api/search":
                text = checked_search(query)
                self.send_json({"results": search_securities(text) if len(text) >= 2 else []})
            elif path == "/api/security":
                self.send_json(security_data(checked_symbol(query)))
            elif path == "/api/quote":
                self.send_json(latest_quote(checked_symbol(query)))
            elif path == "/api/screener":
                self.send_json(screener_factors(checked_symbol(query)))
            elif path.startswith("/api/"):
                self.send_json({"error": f"Unknown address {path}"}, status=404)
            else:
                super().do_GET()
        except BadRequest as error:   # the request itself was wrong: say so plainly
            self.send_json({"error": str(error)}, status=400)
        except Exception as error:  # tell the page what went wrong instead of dropping the connection
            self.send_json({"error": f"{type(error).__name__}: {error}"}, status=502)

    def send_error(self, code, message=None, explain=None):
        # A missing page gets the explorer's own 404 page instead of the bare default.
        page = Path(self.directory) / "404.html"
        if code == 404 and page.exists():
            body = page.read_bytes()
            self.send_response(404)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().send_error(code, message, explain)

    def send_json(self, payload, status=200):
        # Yahoo sometimes has no figure (a NaN previous close mid-session); JSON has no NaN, so send null instead.
        body = json.dumps(without_nan(payload), allow_nan=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def end_headers(self):
        # Always serve the newest version of the pages after a rebuild.
        if not self.path.startswith("/api/"):
            self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    handler = partial(AppHandler, directory=str(PROJECT_ROOT / "guide"))
    print(f"Fund Overlap Explorer: http://localhost:{PORT}/explorer.html  (Ctrl+C to stop)")
    ThreadingHTTPServer((HOST, PORT), handler).serve_forever()
