"""Checks the data saved into the public page before the daily update publishes it.

The daily update on GitHub fetches fresh prices from Yahoo and rebuilds the page. If Yahoo refused some requests,
the new page would show gaps, so this stops the update and the site keeps the last good version.
Run from this folder after build_explorer.py:  python check_saved_data.py
"""
import json
import re
import sys
from pathlib import Path

PAGE = Path(__file__).with_name("explorer-public.html")
MIN_MONTHS = 36   # the analysis needs at least three years of monthly prices for every fund


def saved_data(page_text):
    """The data the build saved into the page, or None if it saved none."""
    found = re.search(r"<script>window\.SNAPSHOT = (\{.*?\});</script>", page_text, re.S)
    return json.loads(found.group(1).replace("<\\/", "</")) if found else None


def problems_with(data):
    """Every reason not to publish this data, in plain words. An empty list means it is fine."""
    if data is None:
        return ["The page has no saved data, so the data server did not answer."]
    problems = []
    for fund, details in data["funds"].items():
        months = len((details or {}).get("monthly_gbp") or [])
        if months < MIN_MONTHS:
            problems.append(f"{fund} has {months} months of prices, fewer than {MIN_MONTHS}.")
    for benchmark, details in data["benchmarks"].items():
        if not details:
            problems.append(f"The {benchmark} benchmark has no prices.")
    missing_peers = [symbol for symbol, prices in data["peers"].items() if not prices]
    if len(missing_peers) > 3:
        problems.append(f"{len(missing_peers)} peer funds have no prices: {', '.join(missing_peers)}.")
    return problems


if __name__ == "__main__":
    problems = problems_with(saved_data(PAGE.read_text(encoding="utf-8")))
    for problem in problems:
        print("Not publishing:", problem)
    if problems:
        sys.exit(1)
    print("Saved data looks complete.")
