"""Checks the list of funds, stocks and ETFs the public site can search, and how their saved files are named."""
import json
import re
import sys
from pathlib import Path

APP_SOURCE = Path(__file__).resolve().parents[2] / "app-source"
sys.path.insert(0, str(APP_SOURCE))
sys.path.insert(0, str(APP_SOURCE.parent / "fund-overlap"))

import save_search_data  # noqa: E402

SEARCH_LIST = json.loads((APP_SOURCE / "search_list.json").read_text(encoding="utf-8"))
SEARCH_SCRIPT = (APP_SOURCE / "scripts" / "06_search.js").read_text(encoding="utf-8")
BODY = (APP_SOURCE / "page" / "body.html").read_text(encoding="utf-8")


def test_every_entry_has_what_the_search_shows():
    for entry in SEARCH_LIST:
        assert set(entry) == {"symbol", "name", "type", "exchange"}
        assert entry["symbol"] and entry["name"] and entry["type"]


def test_no_entry_is_listed_twice():
    symbols = [entry["symbol"] for entry in SEARCH_LIST]
    assert len(symbols) == len(set(symbols))


def test_the_list_has_funds_and_stocks_and_etfs():
    types = {entry["type"] for entry in SEARCH_LIST}
    assert {"Fund", "Equity", "ETF"} <= types


def test_saved_file_names_are_safe_and_match_the_page():
    assert save_search_data.file_name("VWRP.L") == "VWRP_L.json"
    assert save_search_data.file_name("0P0000RU81.L") == "0P0000RU81_L.json"
    assert save_search_data.file_name("BRK-B") == "BRK_B.json"
    # The page builds the same name with the same rule.
    assert 'symbol.replace(/[^A-Za-z0-9]/g, "_")}.json' in SEARCH_SCRIPT


def test_no_two_symbols_share_a_saved_file():
    names = [save_search_data.file_name(entry["symbol"]) for entry in SEARCH_LIST]
    assert len(names) == len(set(names))


def test_every_suggested_example_can_be_found():
    """The example names on the page must be in the saved list, or the online copy would find nothing."""
    examples = re.findall(r'data-query="([^"]+)"', BODY)
    assert examples
    for example in examples:
        words = example.lower().split()
        assert any(all(word in entry["name"].lower() for word in words) for entry in SEARCH_LIST), example
