# Fund Overlap

Fund Overlap checks whether a set of UK funds spreads your money as widely as their names suggest, and whether an active fund has beaten a low cost tracker after fees.

These are the checks a fund selector at an asset manager or wealth firm runs before a fund goes on a recommended list. What does the fund really own? Does it overlap with funds already held? Has the manager beaten a low cost tracker by enough, for long enough, to justify the fee?

The website starts with five low cost trackers: VWRP (world), VUSA (S&P 500), CNX1 (Nasdaq 100), VFEM (emerging markets) and BOND (UK gilts). You can add up to five more investments (funds, stocks or ETFs) by searching. Fundsmith Equity, Scottish Mortgage and five listed private equity trusts (HgCapital, 3i, Pantheon, HarbourVest and ICG Enterprise) are one click away in Settings.

Your **Portfolio** is what you own, in pounds, kept apart from the investments you are only comparing. It starts from a template (one global tracker, 60/40, a US tilt, a tracker with active funds, or blank). On the My Portfolio page you can type amounts, drag a bar to move money between holdings, import a holdings list, or share it as a link. That page replays your mix on past prices against VWRP, looks through your funds to the companies you really own, shows fees in pounds, projects it with monthly top-ups, and tests swapping one holding for another. A company you add counts as holding 100% of itself, so its overlap with a fund is its weight in that fund; companies are measured against their home market (the S&P 500 for US listings, the FTSE All-Share for London) but not rated, as they have no fee or manager. The terms are defined in `../GLOSSARY.md`. Active funds are compared with the index their own factsheet names and with a peer group: investment trusts with the AIC Global sector on 4 December 2026, and trackers with the main UK listed trackers of the same index. The peer groups follow a fixed rule, so they are not picked with hindsight.

## Findings from the original six fund study

These come from the first version of the project, which used VWRP, CNX1, VUSA, BOND, Fundsmith Equity and Scottish Mortgage, with Yahoo data to December 2026.

- 6 of the 15 fund pairs share none of their 10 largest holdings, but CNX1 and VUSA share 31%. The share funds' monthly returns have an average correlation of 0.77, and taking the pound's moves against the dollar out leaves it at 0.77. They fall together because of what they own, not because of currency.
- Fundsmith Equity (0.94% a year) trailed the MSCI World by 1.9% a year over 10 years after its fee (9.8% a year against 11.8%), with a t statistic of −0.72. A tracker costs 0.20%, so its fee hurdle is 0.74% a year.
- Scottish Mortgage beat the FTSE All World by 4.8% a year (15.9% a year against 11.1%), with a t statistic of 1.13 and a beta of 1.47. Its average monthly lead was larger, 6.5% a year, but its bigger swings cost some of that once returns compound. The lead was large but too erratic to rule out luck. On 4 December 2026 it traded at an 8.0% discount to its assets, with 2% gearing (AIC).
- 2 of the 9 global trusts beat the FTSE All World after fees over 10 years. None had a t statistic of 2 or more.

This is a personal educational project. It is not financial advice, investment research or a recommendation to buy, hold or sell any investment, and the author is not authorised or regulated by the Financial Conduct Authority. Past performance is not a reliable guide to future returns, investments can fall as well as rise, and projections are simulations, not forecasts. Figures may be delayed, incomplete or wrong and are provided as they are, without warranty; the author accepts no liability for any loss arising from their use.

## Findings from the Private markets page

From Yahoo share prices (dividends included) to December 2026, the AIC's ongoing charges and ICG Enterprise Trust's own NAV history table.

- 2 of the 5 listed private equity trusts beat world shares (VWRP) on their share price after all fees over 10 years, none with a t statistic of 2 or more. All 5 fell further than world shares at their worst, and their average correlation with world shares was 0.50.
- ICG Enterprise Trust's published net asset value swung 7% a year against 12% for its share price over 15 years to January 2026, and never fell in a year, while the price fell in 2. The share price traded 15% to 42% below the published value. Private assets are valued by their managers a few times a year, so published values lag the market and look calmer than the investment is (smoothing).

## Other checks on the website

- Factor check: each active fund's return split into the world market, value, quality, momentum and size leans (iShares MSCI World factor ETFs), and what is left as alpha.
- Manager consistency: calendar years ahead of the benchmark, the worst fall and the time to recover.
- Closet tracker check: tracking error against the 4% line Cremers and Petajisto (2009) used (returns only, as full holdings are not free).
- True cost to own: ongoing charges plus platform, dealing and spread costs, with assumptions you can change.
- Private markets: listed private equity against world shares, the smoothing check, a fund-against-index calculator (public market equivalent and direct alpha), a commitment planner (Takahashi and Alexander, 2002) and listed private credit against high yield bonds.

## Manager metrics used

Excess return, tracking error, information ratio, t statistic, beta, up and down capture, and fee hurdle (active fee minus the lowest cost tracker of the benchmark). The Python version is in `src/performance.py` and the website's version in `app-source/scripts/00_shared_analysis.js`. Both give the same results.

## Known limits

- Overlap uses each fund's 10 largest holdings only. Full holdings files for the trackers can be downloaded by hand (see `data/raw/SOURCES.md`), but the site does not read them yet.
- Listed private equity is measured on share prices. Only ICG Enterprise publishes its NAV history as a table, and only yearly, so the smoothing check uses one trust and 15 yearly figures: an illustration, not proof.
- Fees are the ongoing charge only; platform fees, dealing charges and spreads depend on the platform and are left out.
- The Monte Carlo simulation is a bootstrap: each simulated month is a real past month picked at random, shifted so the average matches the expected return. It keeps real crashes but cannot produce one worse than the last 10 years, and it treats months as independent.
- The peer group misses trusts that closed or merged before December 2026 (survivorship bias).

## What's in this folder

| Folder | What it holds |
|---|---|
| `src/` | The finished, tested Python code, one script per stage |
| `tests/` | Small tests with numbers you can check by hand (`python -m pytest`) |
| `data/raw/` | Files exactly as downloaded. Never edit them. Log each one in `SOURCES.md` |
| `data/clean/` | Tidy files made by the code, plus a few you type by hand (see below) |
| `outputs/` | Tables (CSV) and charts (PNG) that go into the report |
| `guide/` | The web app (`explorer.html`, built by `../app-source/build_explorer.py`) |

**Want to write the code yourself?** Follow `guide/2-code-guide.md` in a new folder (e.g. `my-version/`) and use this `src/` as the answer key.

## First-time setup (PowerShell, inside this folder)

```powershell
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe -m pytest
```

Calling `.venv\Scripts\python.exe` directly works even when Windows blocks `Activate.ps1` ("running scripts is disabled on this system"). From inside `src\`, use `..\.venv\Scripts\python.exe prices.py` and so on.

## Before it runs on real data

Fill in `src/config.py` from your own downloads and research: `HOLDINGS_FILES` (real file names, rows to skip, column names), `MANUAL_PRICE_FILES`, `BENCHMARKS`, `CLUSTER_FUND_TICKERS`, and the assumptions `RISK_FREE_RATE`, `EQUITY_RISK_PREMIUM`, `GROSS_RETURN`, `PORTFOLIOS` and `EXTRA_EXPECTED_RETURNS`, each with its source.

Make these by hand in `data/clean/`:

- `fund_info.csv`: `fund, ocf, benchmark, source` (OCF as a decimal: 0.19% → 0.0019)
- `valuation_inputs.csv`: `fund, dividend_yield, earnings_growth, current_pe, long_run_pe, source`
- `holdings_FUNDSMITH.csv`, `holdings_SMT.csv`: `isin, name, weight, sector, country` (weight as a share of the whole fund; don't rescale a top-10 list)
- `sp500_monthly.csv`: `date, total_return_index, cape` (e.g. from Robert Shiller's public data)

## Running it

From `src/`, in this order:

```
prices → holdings → overlap → exposure → fees → performance → risk → expected_returns → monte_carlo → clustering → return_predictor
```

e.g. `cd src` then `python overlap.py`. Every number in the report should match a CSV in `outputs/tables/`.

## The web app

Start `launch-app.bat` (or `.venv\Scripts\python.exe server.py`) and open http://localhost:8000/explorer.html. It loads live prices from Yahoo Finance through the local server, and search works for any fund, stock or ETF. To rebuild it after changing the code, run `python build_explorer.py` in `../app-source` with the server running; that also saves a copy of the Yahoo data into `explorer-published.html`, which works without the server.
