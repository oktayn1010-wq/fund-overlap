<img src=".github/fund-overlap-logo.png" alt="Fund Overlap logo" width="96">

# Fund Overlap

A tool for checking UK funds the way a fund selector would: what each fund really owns, how much it overlaps with the funds you already hold, how closely they move together, what the fees cost over time, and whether an active fund has beaten a low cost tracker by enough, for long enough, to justify its fee.

**Website:** https://oktayn1010-wq.github.io/fund-overlap/

The website starts with five low cost trackers (world, S&P 500, Nasdaq 100, emerging markets and UK gilts) and refreshes its data once a day. Its search covers about 1,200 funds, stocks and ETFs, including every S&P 500, FTSE 100 and FTSE 250 company, listed in `app-source/search_list.json` and saved each morning by `app-source/save_search_data.py`. Run locally with the server described below, it can search anything on Yahoo Finance.

## What is in this repository

| Folder | What it holds |
|---|---|
| `fund-overlap/` | The Python analysis (`src/`), its tests (`tests/`) and the local data server (`server.py`). Its README explains the method, the findings and how to run it. |
| `app-source/` | The website's source. `page/` holds the HTML, `styles/` the stylesheets and `scripts/` the JavaScript, each numbered in the order it loads. `build_explorer.py` joins them into one page and checks it. |
| `docs/` | A built copy of the website. The live site is rebuilt every morning by `.github/workflows/daily-update.yml`, which fetches fresh prices from Yahoo Finance and publishes only if the data is complete. |

## Run it on your own computer

```powershell
cd fund-overlap
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m pytest
.venv\Scripts\python.exe server.py
```

Then open http://localhost:8000/explorer.html. Prices, holdings and fees load live from Yahoo Finance, and search works for any fund, stock or ETF.

## Important information

This is a personal educational project. It is not financial advice, investment research or a recommendation to buy, hold or sell any investment, and the author is not authorised or regulated by the Financial Conduct Authority. Past performance is not a reliable guide to future returns, investments can fall as well as rise, and projections are simulations, not forecasts. Figures may be delayed, incomplete or wrong and are provided as they are, without warranty; the author accepts no liability for any loss arising from their use. Prices and company data come from Yahoo Finance; fund and company names belong to their owners, and this project is not connected to or endorsed by any of them.
