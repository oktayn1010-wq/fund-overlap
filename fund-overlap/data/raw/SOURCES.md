# Data sources

One line per file: where it came from, when you downloaded it, and the "as of" date inside it.

| File | Source (URL) | Downloaded | As of | Notes |
|---|---|---|---|---|
| prices/VWRP.csv | Yahoo Finance, VWRL.L (prices.py) | 2026-12-03 | 30 Nov 2026 | Same index as VWRP, longer history; dividend adjusted |
| prices/CNX1.csv | Yahoo Finance, CNX1.L (prices.py) | 2026-12-03 | 30 Nov 2026 | Quoted in pence |
| prices/VUSA.csv | Yahoo Finance, VUSA.L (prices.py) | 2026-12-03 | 30 Nov 2026 | |
| prices/FUNDSMITH.csv | Yahoo Finance, 0P0000RU81.L (prices.py) | 2026-12-03 | 30 Nov 2026 | Fundsmith Equity I Acc |
| prices/SMT.csv | Yahoo Finance, SMT.L (prices.py) | 2026-12-03 | 30 Nov 2026 | Quoted in pence |
| prices/BOND.csv | Yahoo Finance, VGOV.L (prices.py) | 2026-12-03 | 30 Nov 2026 | UK gilt tracker |
| prices/FUNDSMITH_BENCHMARK.csv | Yahoo Finance, SWDA.L (prices.py) | 2026-12-03 | 30 Nov 2026 | iShares Core MSCI World, standing in for the MSCI World index Fundsmith names |
| prices/SMT_BENCHMARK.csv | Yahoo Finance, VWRL.L (prices.py) | 2026-12-03 | 30 Nov 2026 | Vanguard FTSE All-World, standing in for the FTSE All-World index Scottish Mortgage names |
| ../clean/fund_info.csv | Fund documents, see the source column in the file | 2026-12-03 | 2026 | Typed by hand: ongoing charges and benchmarks |
| Scottish Mortgage top 10 holdings (in the dashboard) | https://www.scottishmortgage.com/en/uk/individual-investors/holdings | 2026-12-04 | 31 Oct 2026 | Top 10 of the top 30 list; SpaceX, ByteDance, Anthropic and Zipline are private |
| Gilt fund top 10 holdings (in the dashboard) | https://www.vanguardinvestor.co.uk/investments/vanguard-uk-gilt-ucits-etf-gbp-distributing/portfolio-data | 2026-12-04 | 31 Oct 2026 | 66 gilts in total; index is the Bloomberg Sterling Gilt Float Adjusted Index |
| holdings/vwrp_2026-11-19.csv | Vanguard website, holdings download | | | Still to download (once a quarter, by hand: iShares' automatic download now returns a web page) |
| holdings/cnx1_2026-11-19.csv | iShares website, holdings download | | | Still to download |
| holdings/vusa_2026-11-19.csv | Vanguard website, holdings download | | | Still to download |
| holdings/vfem (not yet named) | Vanguard website, holdings download | | | Still to download |
| ICG Enterprise Trust NAV history (in the site, scripts/19_private_markets.js) | https://www.icg-enterprise.co.uk/investors/shareholder-resources/net-asset-value-nav/ | 2026-12-22 | Jan 2026 | Yearly NAV per share, share price and dividends, Jan 2011 to Jan 2026, typed from the page's NAV History table |
| Listed private equity prices (in the site) | Yahoo Finance: HGT.L, III.L, PIN.L, HVPE.L, ICGT.L | 2026-12-22 | daily | Dividend adjusted |

## Fees (ongoing charges)

- VWRP 0.14%: Vanguard cut the FTSE All-World UCITS ETF charge from 0.19% on 28 July 2026.
- CNX1 0.30%: iShares NASDAQ 100 UCITS ETF product page.
- VUSA 0.07%: Vanguard cost and charges document.
- Fundsmith 0.94%: Fundsmith Equity factsheet, June 2026, I Class Acc.
- Scottish Mortgage 0.33%: annual report for the year to 31 March 2026.
- VGOV 0.05%: Vanguard U.K. Gilt UCITS ETF factsheet.
- VFEM 0.17%: Vanguard FTSE Emerging Markets UCITS ETF factsheet, 30 November 2025 (cut from 0.22% in October 2025).
- HgCapital Trust 1.5%: AIC ongoing charge at 31 December 2025, plus a performance fee (theaic.co.uk/companydata/hgcapital-trust/charges).
- Pantheon International 1.39%: AIC ongoing charge at 31 May 2026.
- HarbourVest Global Private Equity 2.17%: AIC ongoing charge at 31 January 2026; 2.74% including performance fees.
- ICG Enterprise Trust 1.39%: AIC ongoing charge at 31 January 2026, plus performance fees.
- 3i Group: not an AIC member; no ongoing charge published.
(All read 22 December 2026.)

## Peer group and investment trust figures

- **AIC compare tool, Global sector** (theaic.co.uk/aic/find-compare-investment-companies, sector filter "Global"), data as at 4 December 2026, read 7 December 2026. Gives the nine trusts in the sector with total assets, ongoing charge, discount or premium to NAV and gearing. Used for the peer group and for Scottish Mortgage's discount (−7.98%) and gearing (2%).
- **iShares Core MSCI World (SWDA)** ongoing charge 0.20%, iShares product page, 2026. Used as the cheapest tracker of Fundsmith's benchmark for the fee hurdle.
- **US dollar in pounds** (Yahoo symbol USDGBP=X), month end, used to measure how much of the funds' correlation comes from the pound.
