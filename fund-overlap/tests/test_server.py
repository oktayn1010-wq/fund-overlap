"""The data server's own logic: checking what visitors type, and the small sums it does on Yahoo's figures.

None of these tests contacts Yahoo.
"""
import json
import sys
import threading
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError
from urllib.request import urlopen

import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import server  # noqa: E402  (needs the path above)


@pytest.mark.parametrize("symbol", ["VWRL.L", "0P0000RU81.L", "BRK-B", "GBPUSD=X", "^FTSE"])
def test_accepts_real_ticker_shapes(symbol):
    assert server.checked_symbol({"symbol": symbol}) == symbol


@pytest.mark.parametrize("symbol", ["", "   ", "VWRL.L;rm", "<script>", "A" * 25])
def test_refuses_anything_else(symbol):
    with pytest.raises(server.BadRequest):
        server.checked_symbol({"symbol": symbol})


def test_search_text_is_trimmed_and_shortened():
    assert server.checked_search({"q": "  baillie   gifford  "}) == "baillie gifford"
    assert len(server.checked_search({"q": "x" * 500})) == server.SEARCH_MAX_LENGTH


def test_search_refuses_control_characters():
    with pytest.raises(server.BadRequest):
        server.checked_search({"q": "apple\x00"})


def test_growth_rate_by_hand():
    # 100 grew to 121 over two years: 10% a year
    assert server.growth_rate([121, 110, 100], years=2) == pytest.approx(0.10)


def test_growth_rate_needs_enough_years_and_positive_values():
    assert server.growth_rate([121, 110], years=2) is None
    assert server.growth_rate([121, 110, 0], years=2) is None
    assert server.growth_rate([121, float("nan"), 110, 100], years=2) == pytest.approx(0.10)


def test_relative_strength_index_extremes():
    rising_every_day = pd.Series(range(1, 40), dtype=float)
    assert server.relative_strength_index(rising_every_day) == 100.0
    falling_every_day = pd.Series(range(40, 1, -1), dtype=float)
    assert server.relative_strength_index(falling_every_day) == pytest.approx(0.0)


def test_relative_strength_index_balanced_moves_sit_at_50():
    up_then_down = pd.Series([10, 11] * 20, dtype=float)
    assert server.relative_strength_index(up_then_down) == pytest.approx(50.0, abs=5)


@pytest.mark.parametrize("currency, pounds", [("GBP", 1.0), (None, 1.0), ("GBp", 0.01), ("GBX", 0.01)])
def test_pounds_and_pence_need_no_exchange_rate(currency, pounds):
    assert server.pounds_per_unit(currency) == pounds


@pytest.fixture()
def running_server():
    """The real request handler on a free port, serving the guide folder."""
    handler = partial(server.AppHandler, directory=str(server.PROJECT_ROOT / "guide"))
    http_server = ThreadingHTTPServer((server.HOST, 0), handler)
    thread = threading.Thread(target=http_server.serve_forever, daemon=True)
    thread.start()
    yield f"http://{server.HOST}:{http_server.server_address[1]}"
    http_server.shutdown()
    http_server.server_close()


def test_status_lists_the_starting_funds(running_server):
    with urlopen(running_server + "/api/status", timeout=10) as response:
        status = json.load(response)
    assert status["live"] is True
    assert set(server.YAHOO_TICKERS) <= set(status["tickers"])


def test_a_bad_symbol_gets_a_clear_refusal(running_server):
    with pytest.raises(HTTPError) as refused:
        urlopen(running_server + "/api/security?symbol=%3Cscript%3E", timeout=10)
    assert refused.value.code == 400


def test_unknown_api_paths_are_not_found(running_server):
    with pytest.raises(HTTPError) as missing:
        urlopen(running_server + "/api/nothing-here", timeout=10)
    assert missing.value.code == 404


def test_daily_change_uses_the_official_previous_close(monkeypatch):
    """Yahoo's quick previous_close can be a day out for London listings; the official one is used."""
    import types
    import yfinance

    quote = types.SimpleNamespace(currency="GBp", last_price=10706.0, previous_close=10394.0, regular_market_previous_close=10400.0)
    ticker = types.SimpleNamespace(fast_info=quote)
    monkeypatch.setattr(yfinance, "Ticker", lambda symbol: ticker)
    monkeypatch.setattr(server, "recent_moves", lambda ticker: pd.DataFrame({"Close": []}, index=pd.DatetimeIndex([])))
    result = server.latest_quote("SWDA.L")
    assert result["previous_close"] == 10400.0
    assert result["change_pct"] == pytest.approx(10706 / 10400 - 1)
