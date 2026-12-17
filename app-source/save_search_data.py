"""Saves fresh Yahoo data for every fund, stock and ETF the public website can search.

Each entry in search_list.json gets its own small file, so the page only downloads the ones someone adds.
If Yahoo refuses an entry, or time runs out, yesterday's published file for it is kept instead,
so one bad morning never empties the search.
Run by the daily update:  python save_search_data.py <output folder>
Writes <output folder>/data/<file>.json for each entry and <output folder>/data/index.json listing what was saved.
"""
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

sys.path.insert(0, str(Path(__file__).parent.parent / "fund-overlap"))
import server  # noqa: E402  the same Yahoo code the local site uses

SEARCH_LIST = Path(__file__).with_name("search_list.json")
PUBLISHED_DATA = "https://oktayn1010-wq.github.io/fund-overlap/data/"
WORKERS = 3
SECOND_PASS_PAUSE = 120   # seconds to let Yahoo's limit reset before retrying the misses one at a time
ATTEMPTS = 3
TIME_LIMIT = 75 * 60   # seconds of asking Yahoo; after that, yesterday's files are used
STARTED = time.monotonic()


def with_retries(ask):
    """Yahoo refuses bursts of requests, so wait and ask again before giving up."""
    for attempt in range(ATTEMPTS):
        try:
            return ask()
        except Exception:
            if attempt == ATTEMPTS - 1:
                raise
            time.sleep(5 * (attempt + 1))


def file_name(symbol):
    """VWRP.L becomes VWRP_L.json; must match savedFileName() in scripts/06_search.js."""
    return re.sub(r"[^A-Za-z0-9]", "_", symbol) + ".json"


def published_copy(symbol):
    """Yesterday's file for this entry from the live site, or None."""
    try:
        with urlopen(PUBLISHED_DATA + file_name(symbol), timeout=30) as response:
            return json.load(response)
    except Exception:
        return None


def fresh_copy(symbol):
    """Today's prices, holdings and key figures from Yahoo, or None if Yahoo refuses."""
    if time.monotonic() - STARTED > TIME_LIMIT:
        return None
    try:
        security = with_retries(lambda: server.security_data(symbol))
    except Exception as error:
        print(f"  no prices for {symbol}: {error}")
        return None
    try:
        screener = server.screener_factors(symbol)
    except Exception:
        screener = None   # indexes and some funds have no such figures
    return {"security": security, "screener": screener}


def write(folder, entry, saved):
    (folder / file_name(entry["symbol"])).write_text(json.dumps(saved, separators=(",", ":"), default=str), encoding="utf-8")


def save_fresh(entry, folder):
    """Writes today's data for one entry; says whether Yahoo answered."""
    saved = fresh_copy(entry["symbol"])
    if saved is None:
        return False
    write(folder, entry, saved)
    return True


def main():
    folder = Path(sys.argv[1] if len(sys.argv) > 1 else "site") / "data"
    folder.mkdir(parents=True, exist_ok=True)
    entries = json.loads(SEARCH_LIST.read_text(encoding="utf-8"))
    states = ["missing"] * len(entries)
    # First pass: a few at a time. Second pass: after a pause, the misses one at a time.
    with ThreadPoolExecutor(WORKERS) as pool:
        answered = list(pool.map(lambda entry: save_fresh(entry, folder), entries))
    misses = [index for index, worked in enumerate(answered) if not worked]
    if misses:
        print(f"Yahoo refused {len(misses)}; trying them again one at a time.")
        time.sleep(SECOND_PASS_PAUSE)
        for index in misses:
            answered[index] = save_fresh(entries[index], folder)
    for index, entry in enumerate(entries):
        if answered[index]:
            states[index] = "fresh"
        elif (yesterday := published_copy(entry["symbol"])) is not None:
            write(folder, entry, yesterday)
            states[index] = "kept"
    saved = [entry for entry, state in zip(entries, states) if state != "missing"]
    (folder / "index.json").write_text(json.dumps(saved, separators=(",", ":"), ensure_ascii=False), encoding="utf-8")
    print(f"Saved {states.count('fresh')} with today's data and kept yesterday's for {states.count('kept')}; "
          f"{states.count('missing')} of {len(entries)} are left out today.")
    if len(saved) < len(entries) * 0.5:
        sys.exit("Not publishing: fewer than half of the searchable funds, stocks and ETFs have any data.")


if __name__ == "__main__":
    main()
