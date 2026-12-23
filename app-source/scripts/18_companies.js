/* Companies: each Company in the analysis against its home market. A Company has no fee or manager, so it is not
   rated; this only asks whether owning it beat simply owning its market, and how much more it swung. */

// The broad market of the exchange a Company is listed on, priced through a low cost tracker of it (Yahoo has no
// index levels in pounds, and the trackers' prices include dividends, like the companies' own).
const HOME_MARKETS = {
  uk: { name: "FTSE All-Share", series: "FTSE All-Share", via: "SPDR FTSE UK All Share (FTAL)" },
  us: { name: "S&P 500", series: "VUSA", via: "Vanguard S&P 500 (VUSA)" },
  other: { name: "FTSE All World", series: "VWRP", via: "Vanguard FTSE All-World (VWRP)" },
};

function homeMarket(key) {
  const symbol = analysis.watch?.get(key)?.symbol || key;
  if (/\.L$/i.test(symbol)) return HOME_MARKETS.uk;      // London listing
  if (!symbol.includes(".")) return HOME_MARKETS.us;     // Yahoo writes US listings without a suffix
  return HOME_MARKETS.other;                             // any other exchange: the world market
}

function reportCompanies(settings) {
  const meta = { id: "companies", section: "Companies", title: "Did your companies beat their home market?" };
  const companies = includedFunds().filter((key) => isCompany(key) && analysis.prices[key]);
  if (!companies.length) return null;   // nothing to say until a Company is added
  const rows = [];
  for (const key of companies) {
    const market = homeMarket(key);
    if (!analysis.prices[market.series]) continue;
    const { months, returns } = monthlyReturns([key, market.series]);
    if (months.length < 13) continue;
    const stats = skillStatistics(returns[key], returns[market.series], settings.window);
    rows.push({ key, market: market.name, via: market.via, from: months[0], to: months.at(-1), ...stats,
      volatility: standardDeviation(returns[key]) * Math.sqrt(12), marketVolatility: standardDeviation(returns[market.series]) * Math.sqrt(12) });
  }
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months of prices for a company and its home market.");
  rows.sort((rowA, rowB) => rowB.compoundedGap - rowA.compoundedGap);
  analysis.kpi.companies = rows;
  const ahead = rows.filter((row) => row.compoundedGap > 0);
  const best = rows[0];
  const names = (list) => list.map((row) => row.key).join(" and ");
  return finding({
    ...meta,
    headline: [rows.length === 1 ? `${best.key} ${best.compoundedGap > 0 ? "beat" : "trailed"} the ${best.market} by ` : `${ahead.length} of ${rows.length} companies beat their home market. ${best.key} did best, ahead of the ${best.market} by `,
      [percent(Math.abs(best.compoundedGap), 1)], ` a year over ${fixed(best.years, 1)} years, with a beta of ${fixed(best.beta)}.`,
      rows.length > 1 && ahead.length && ahead.length < rows.length ? ` Behind: ${names(rows.filter((row) => row.compoundedGap <= 0))}.` : "",
      " A single company carries risk a market does not, so a higher return is partly pay for that risk."],
    figure: [
      makeElement("h3", { text: "Each company against its home market, best first" }),
      dataTable([{ key: "key", label: "Company" }, { key: "market", label: "Home market" }, { key: "fundReturn", label: "Company / yr", format: percent },
        { key: "benchmarkReturn", label: "Market / yr", format: percent }, { key: "compoundedGap", label: "Gap / yr", format: percent },
        { key: "volatility", label: "Volatility", format: percent }, { key: "marketVolatility", label: "Market volatility", format: percent },
        { key: "beta", label: "Beta", format: fixed }, { key: "years", label: "Years", format: (value) => fixed(value, 1) }], rows),
      noteBox("How to read this", [
        "Each company is compared with the broad market of the exchange it is listed on: the FTSE All-Share for London, the S&P 500 for the US and the FTSE All World for anywhere else.",
        "Markets are priced through a low cost tracker, so both sides include dividends and are in pounds.",
        "Beta above 1 means the company tended to move more than its market. Companies are not rated: there is no fee or manager to judge.",
      ], `Markets priced through: ${[...new Set(rows.map((row) => row.via))].join(", ")}.`),
    ],
  });
}
