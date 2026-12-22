"""Builds the Fund Overlap website: joins page/, styles/ and scripts/ into one page, checks it and writes it out.

It writes explorer-public.html (the public website, docs/index.html on GitHub), explorer-published.html (the same page
with saved data, for a private preview) and ../fund-overlap/guide/explorer.html (the page server.py serves locally).

Run from this folder:  python build_explorer.py
"""
import re
from pathlib import Path

import site_checks

HERE = Path(__file__).parent
PROJECT = HERE.parent / "fund-overlap"
LOCAL_HEAD = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
              '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
              '<style>:root{color-scheme:light}body{margin:0}[hidden]{display:none!important}'
              'img{max-width:100%}</style></head><body>')


# The page is put together from three folders. Files load in the order of the number at the start of their name:
# scripts/00_shared_analysis.js first, then the page's own scripts; later stylesheets refine earlier ones.
SCRIPTS = sorted(path.name for path in (HERE / "scripts").glob("*.js"))
STYLESHEETS = sorted(path.name for path in (HERE / "styles").glob("*.css"))


def between(text, start, end):
    """The text from `start` up to (not including) `end`; both must exist once."""
    assert text.count(start) == 1 and text.count(end) == 1, (start, end)
    return text[text.index(start):text.index(end)]


def replace_once(text, old, new):
    assert text.count(old) == 1, (old[:60], text.count(old))
    return text.replace(old, new)


# The visual system's scales. Sizes snap down (never below 12px); spacing and corners snap to the nearest step.
TYPE_SCALE = [(12, 16), (14, 20), (16, 24), (18, 28), (20, 28), (24, 32), (30, 36), (36, 40), (48, 48), (60, 60)]
SPACING = [0, 2, 4, 8, 12, 16, 24, 32, 40, 48, 64, 80, 96]
RADII = [0, 2, 4, 6, 8, 12, 16, 24]
SPACING_PROPS = ("padding", "margin", "gap", "row-gap", "column-gap")
FONTS_LINK = ('<link rel="stylesheet" href="https://fonts.googleapis.com/css2?'
              'family=IBM+Plex+Sans:wght@400;500;600;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=STIX+Two+Text:ital,wght@0,400;1,400&display=swap">')


# Page description, sharing tags and a small icon (two overlapping circles, like the logo).
FAVICON = ("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16' shape-rendering='crispEdges'%3E"
           "%3Crect width='16' height='16' fill='%230A1748'/%3E%3Cg fill='%23F8FAFC'%3E"
           "%3Crect x='1' y='2' width='14' height='2'/%3E%3Crect x='1' y='4' width='2' height='10'/%3E"
           "%3Crect x='3' y='7' width='3' height='2'/%3E%3Crect x='7' y='4' width='2' height='10'/%3E"
           "%3Crect x='13' y='4' width='2' height='10'/%3E%3Crect x='9' y='12' width='4' height='2'/%3E%3C/g%3E%3C/svg%3E")
DESCRIPTION = ("See how much a set of UK funds really overlap, how closely they move together, and whether "
               "active managers beat a low cost tracker of their market after fees.")
PAGE_TAGS = (f'<meta name="description" content="{DESCRIPTION}">'
             '<meta property="og:title" content="Fund Overlap">'
             f'<meta property="og:description" content="{DESCRIPTION}">'
             '<meta property="og:type" content="website">'
             '<meta name="theme-color" content="#2f5b8c">'
             f'<link rel="icon" href="{FAVICON}">')


def nearest(value, steps):
    return min(steps, key=lambda step: (abs(step - value), step))


def snap_px(text, steps):
    def snap_one(match):
        number = float(match.group(1))
        snapped = nearest(abs(number), steps)
        return f"{'-' if number < 0 and snapped else ''}{snapped}px"
    return re.sub(r"(-?\d*\.?\d+)px", snap_one, text)


def snap_css(css):
    """Puts every font size, spacing value and corner radius on the system's scales."""
    def declaration(match):
        css_property, value = match.group(1), match.group(2)
        name = css_property.strip().lower()
        if name == "font-size" and value.strip().endswith("px") and re.fullmatch(r"\s*\d*\.?\d+px\s*", value):
            size = float(value.strip()[:-2])
            font_size, line_height = max([pair for pair in TYPE_SCALE if pair[0] <= size] or [TYPE_SCALE[0]])
            return f"{css_property}:{font_size}px;line-height:{line_height}px"
        if name in SPACING_PROPS or name.startswith(("padding-", "margin-")):
            return f"{css_property}:{snap_px(value, SPACING)}"
        if name == "border-radius" or (name.startswith("border-") and name.endswith("-radius")):
            return f"{css_property}:{'9999px' if '999' in value else snap_px(value, RADII)}"
        return match.group(0)
    return re.sub(r"(?<![\w-])([a-z-]+)\s*:\s*([^;{}]+)", lambda match: declaration(match) if not match.group(0).startswith("--") else match.group(0), css)


def explorer_script():
    """Every script in scripts/, in load order, as one block of JavaScript."""
    months = 'const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];\n'

    start = "".join((HERE / "scripts" / name).read_text(encoding="utf-8") for name in SCRIPTS)
    start += "\ncheckLiveLink().then(restoreChoices);\n"
    return without_hyphens(months + start)


# The visual system allows no hyphens in page copy. These phrases were rewritten in the sources;
# the build stops if one comes back.
BANNED_PHRASES = ["t-stat", "-month return", "10-year paths", "Rules-based", "stand-in benchmark", "Closest-moving",
                  "Bid-ask", "52-week", "50-day", "200-day", '"Co-movement"', "-yr"]


def without_hyphens(script):
    found = [phrase for phrase in BANNED_PHRASES if phrase in script]
    assert not found, f"Hyphenated copy is back in the sources: {found}"
    return script


SERVER = "http://127.0.0.1:8000"
BENCHMARK_TICKERS = {"MSCI World": "SWDA.L", "FTSE All-Share": "FTAL.L"}   # keep in step with scripts/05_live_data.js
# Every trust in the AIC Global sector on 4 December 2026; keep in step with PEER_TRUSTS in scripts/09_peer_group.js.
PEER_SYMBOLS = ["SMT.L", "FCIT.L", "ALW.L", "MNKS.L", "BNKR.L", "AGT.L", "BUT.L", "MWY.L", "LTI.L",
                "VWRP.L", "SWDA.L", "HMWO.L", "XDWD.L", "SSAC.L", "VEVE.L", "VUSA.L", "CSP1.L", "HSPX.L", "SPXP.L",
                "CNX1.L", "EQQQ.L", "XNAS.L", "ISF.L", "VUKE.L", "HUKX.L", "CUKX.L", "IGLT.L", "VGOV.L", "GLTY.L",
                "HGT.L", "III.L", "PIN.L", "HVPE.L", "ICGT.L",   # listed private equity, keep in step with scripts/19_private_markets.js
                "ARCC", "MAIN", "FSK", "OBDC", "BXSL", "HYG",    # listed private credit and US high yield bonds, same file
                "IWFV.L", "IWFQ.L", "IWFM.L", "IWFS.L",          # MSCI World factor trackers, scripts/20_manager_checks.js
                "USDGBP=X"]   # last: the dollar in pounds


def saved_yahoo_data():
    """Real Yahoo data from the local server, saved into the published page, which cannot reach Yahoo itself."""
    import json
    from datetime import date
    from urllib.parse import quote
    from urllib.request import urlopen

    def fetch_json(path):
        with urlopen(SERVER + path, timeout=120) as response:
            return json.load(response)

    try:
        status = fetch_json("/api/status")
    except OSError:
        print("Server not running: the published page will fall back to example data.")
        return ""
    def security(symbol):
        for attempt in range(3):   # Yahoo sometimes refuses a request; a second try usually works
            try:
                data = fetch_json(f"/api/security?symbol={quote(symbol)}")
                data.pop("intraday", None)   # today's moves are stale by the time anyone reads the page
                return data
            except OSError as error:
                last_error = error
        print(f"Could not save {symbol}: {last_error}")
        return None
    today = date.today()
    snapshot = {
        "savedAt": f"{today.day} {today.strftime('%b %Y')}",
        "status": status,
        "funds": {name: security(symbol) for name, symbol in status["tickers"].items()},
        "benchmarks": {name: security(symbol) for name, symbol in BENCHMARK_TICKERS.items()},
        "peers": {symbol: (security(symbol) or {}).get("monthly_gbp") for symbol in PEER_SYMBOLS},
    }
    text = json.dumps(snapshot, separators=(",", ":")).replace("</", "<\\/")
    print(f"Saved Yahoo data from {snapshot['savedAt']}: {len(text):,} characters")
    return f"<script>window.SNAPSHOT = {text};</script>\n"


def build_pages(include_saved_data=True):
    """The three versions of the site, as text: the public website, the private preview copy, and the local page.

    The public page is the one checked by site_checks.py; the build stops if it has any problem.
    """
    head = (HERE / "page" / "head.html").read_text(encoding="utf-8")
    head = replace_once(head, "<title>Fund Overlap Project</title>", f"<title>Fund Overlap</title>{PAGE_TAGS}")
    head = re.sub(r'<link rel="stylesheet" href="https://fonts.googleapis.com/css2[^>]*>', FONTS_LINK, head)
    css = "".join((HERE / "styles" / name).read_text(encoding="utf-8") for name in STYLESHEETS)
    style_at = head.index("<style")
    head = head[:style_at] + snap_css(head[style_at:])
    css = snap_css(css)
    body = (HERE / "page" / "body.html").read_text(encoding="utf-8")
    page = f"{head}{css}</style>\n\n{body}\n<script>\n{explorer_script()}</script>\n"

    script_at = page.rindex("<script>\n")
    saved_data = saved_yahoo_data() if include_saved_data else ""
    # The doctype keeps browsers in standards mode, and the viewport tag lets phones lay the page out at their own width.
    public_page = ('<!doctype html>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
                   + page[:script_at] + saved_data + page[script_at:])
    problems = site_checks.problems_in(public_page)
    assert not problems, "The public page failed its checks:\n  " + "\n  ".join(problems)

    # The private online preview needs a little extra for the frame it runs in. That lives in explorer_host.html,
    # which is kept out of the public repository; the public website (docs/index.html) is built without it.
    host_file = HERE / "explorer_host.html"
    host = host_file.read_text(encoding="utf-8") if host_file.exists() else ""
    preview_page = public_page.replace('<meta charset="utf-8">\n', '<meta charset="utf-8">\n' + host, 1)
    local_page = LOCAL_HEAD + page + "</body></html>"
    return public_page, preview_page, local_page


def main():
    public_page, preview_page, local_page = build_pages()
    (HERE / "explorer-public.html").write_text(public_page, encoding="utf-8")
    (HERE / "explorer-published.html").write_text(preview_page, encoding="utf-8")
    (PROJECT / "guide" / "explorer.html").write_text(local_page, encoding="utf-8")
    print(f"Built explorer: {len(local_page):,} characters")


if __name__ == "__main__":
    main()
