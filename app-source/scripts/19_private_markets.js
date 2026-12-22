/* Private markets: private equity seen through the trusts listed in London.
   1. Did the listed private equity trusts beat world shares after fees? (share prices from Yahoo, dividends included)
   2. How much calmer do published values look than share prices? (ICG Enterprise's own NAV history) */

// Keep in step with PEER_SYMBOLS in build_explorer.py (saved with the page) and INVESTMENT_TRUSTS in server.py.
const PRIVATE_EQUITY_TRUSTS = [
  { symbol: "HGT.L", name: "HgCapital Trust", style: "Buyouts of software and services companies, managed by Hg" },
  { symbol: "III.L", name: "3i Group", style: "Investment company; most of its value is its stake in the discount retailer Action" },
  { symbol: "PIN.L", name: "Pantheon International", style: "Fund of funds: stakes in many private equity funds and deals" },
  { symbol: "HVPE.L", name: "HarbourVest Global Private Equity", style: "Fund of funds: stakes in HarbourVest's private equity funds" },
  { symbol: "ICGT.L", name: "ICG Enterprise Trust", style: "Buyouts, through funds and direct stakes, managed by ICG" },
];

// ICG Enterprise Trust's own "NAV History" table: NAV per share, share price and dividends for the 12 months to each
// date, in pence. icg-enterprise.co.uk/investors/shareholder-resources/net-asset-value-nav/, read 22 December 2026.
// The table also has rows for Dec 2008 and Dec 2009; they are left out because the next row is 13 months later.
const ICGT_NAV_SOURCE = "ICG Enterprise Trust, NAV History table (icg-enterprise.co.uk), read 22 December 2026";
const ICGT_NAV_HISTORY = [
  ["2011-01", 534, 308, 2.25], ["2012-01", 569, 357, 5], ["2013-01", 631, 487, 5], ["2014-01", 677, 563, 15.5],
  ["2015-01", 695, 575, 15.5], ["2016-01", 731, 545, 11], ["2017-01", 871, 698, 20], ["2018-01", 959, 818, 21],
  ["2019-01", 1057, 822, 22], ["2020-01", 1152, 966, 23], ["2021-01", 1384, 966, 24], ["2022-01", 1690, 1200, 27],
  ["2023-01", 1903, 1150, 30], ["2024-01", 1909, 1226, 33], ["2025-01", 2073, 1342, 36], ["2026-01", 2045, 1534, 39],
];   // [month, NAV per share, share price, dividends for the 12 months]

// The trusts' prices load with the peer groups; on this computer they are fetched live as well.
const loadPeersBeforePrivate = loadPeers;
loadPeers = async function () {
  const missing = PRIVATE_EQUITY_TRUSTS.map((trust) => trust.symbol).filter((symbol) => !analysis.peerSeries?.[symbol]);
  const results = await Promise.allSettled(missing.map((symbol) => getJson(`/api/security?symbol=${encodeURIComponent(symbol)}`, { quiet: true })));
  results.forEach((result, i) => { if (result.status === "fulfilled") analysis.peerSeries[missing[i]] = result.value.monthly_gbp; });
  if (currentView === "private") renderPrivateMarkets();   // show the trusts now; the peer groups take longer
  await loadPeersBeforePrivate();
  if (currentView === "private") renderPrivateMarkets();
};

// Monthly returns for two price maps, over the months both cover.
function pairedReturns(pricesA, pricesB) {
  const months = [...pricesA.keys()].filter((month) => pricesB.has(month)).sort();
  const a = [], b = [], used = [];
  for (let i = 1; i < months.length; i++) {
    a.push(pricesA.get(months[i]) / pricesA.get(months[i - 1]) - 1);
    b.push(pricesB.get(months[i]) / pricesB.get(months[i - 1]) - 1);
    used.push(months[i]);
  }
  return { a, b, months: used };
}

// The biggest fall from a high point, from monthly returns.
function worstFall(returns) {
  let value = 1, peak = 1, worst = 0;
  for (const monthReturn of returns) { value *= 1 + monthReturn; peak = Math.max(peak, value); worst = Math.min(worst, value / peak - 1); }
  return worst;
}

function listedPrivateEquity() {
  const meta = { id: "private-listed", section: "Private markets · Listed private equity", title: "Did listed private equity beat world shares after fees?" };
  const world = analysis.prices.VWRP;
  if (!world) return notEnough(meta.id, meta.section, meta.title, "Needs prices for VWRP, the world shares tracker.");
  const rows = [];
  for (const trust of PRIVATE_EQUITY_TRUSTS) {
    const prices = peerPrices(analysis.peerSeries?.[trust.symbol]);
    if (prices.size < 14) continue;
    const { a, b, months } = pairedReturns(prices, world);
    if (months.length < 13) continue;
    const stats = skillStatistics(a, b, Math.min(36, months.length - 1));
    rows.push({ name: trust.name, style: trust.style, fee: SYMBOL_FEES[trust.symbol]?.[0], feeNote: SYMBOL_FEES[trust.symbol]?.[1],
      trustReturn: stats.fundReturn, worldReturn: stats.benchmarkReturn, gap: stats.compoundedGap, tStat: stats.tStat, beta: stats.beta,
      volatility: standardDeviation(a) * Math.sqrt(12), worldVolatility: standardDeviation(b) * Math.sqrt(12),
      fall: worstFall(a), worldFall: worstFall(b), correlation: correlation(a, b), years: months.length / 12, from: months[0], to: months.at(-1) });
  }
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "The trusts' prices are still loading from Yahoo.");
  rows.sort((rowA, rowB) => rowB.gap - rowA.gap);
  const ahead = rows.filter((row) => row.gap > 0), reliable = rows.filter((row) => row.tStat >= 2);
  const averageCorrelation = mean(rows.map((row) => row.correlation));
  const deeper = rows.filter((row) => row.fall < row.worldFall);
  return finding({
    ...meta,
    headline: [`${ahead.length} of ${rows.length} listed private equity trusts beat world shares (VWRP) on their share price, after all fees, `,
      (() => { const low = Math.round(Math.min(...rows.map((row) => row.years))), high = Math.round(Math.max(...rows.map((row) => row.years)));
        return low === high ? `over ${low} years` : `over ${low} to ${high} years`; })(),
      reliable.length ? `; ${reliable.map((row) => row.name).join(" and ")} by a margin steady enough to rule out luck. ` : "; none by a margin steady enough to rule out luck. ",
      `${deeper.length} of ${rows.length} fell further than world shares at their worst, and their average correlation with world shares was `, [fixed(averageCorrelation)],
      ", so on the stock market private equity has not been a separate asset: it moves with shares, only more so."],
    figure: [
      makeElement("h3", { text: "Each trust's share price against world shares, over the same months" }),
      dataTable([{ key: "name", label: "Trust" }, { key: "trustReturn", label: "Trust / yr", format: percent }, { key: "worldReturn", label: "World / yr", format: percent },
        { key: "gap", label: "Gap / yr", format: percent }, { key: "tStat", label: "t stat", format: fixed }, { key: "volatility", label: "Volatility", format: (value) => percent(value, 0) },
        { key: "fall", label: "Worst fall", format: (value) => percent(value, 0) }, { key: "worldFall", label: "World's worst", format: (value) => percent(value, 0) },
        { key: "beta", label: "Beta", format: fixed }, { key: "fee", label: "Ongoing charge", format: (value) => (Number.isFinite(value) ? percent(value, 2) : "N/A") },
        { key: "years", label: "Years", format: (value) => fixed(value, 1) }], rows),
      noteBox("How to read this", [
        "Share prices come from Yahoo and include dividends. Every fee is already taken out, because a trust's share price is what investors actually got.",
        "World shares are VWRP, which tracks the FTSE All World, over exactly the same months as each trust.",
        "Worst fall is the biggest drop from a high point. A beta above 1 means the trust moved more than world shares.",
        "Ongoing charges are the AIC's figures. Performance fees come on top. 3i Group is not an AIC member and publishes none.",
      ], "Sources: Yahoo Finance prices; AIC ongoing charges, read 22 December 2026."),
    ],
    details: [dataTable([{ key: "name", label: "Trust" }, { key: "style", label: "What it owns" }, { key: "feeNote", label: "Fee source" }], rows)],
  });
}

function smoothingCheck() {
  const meta = { id: "private-smoothing", section: "Private markets · Smoothing", title: "How much calmer do published values look than the share price?" };
  const rows = ICGT_NAV_HISTORY.slice(1).map(([month, nav, price, dividend], i) => {
    const [, navBefore, priceBefore] = ICGT_NAV_HISTORY[i];
    return { month, navReturn: (nav + dividend) / navBefore - 1, priceReturn: (price + dividend) / priceBefore - 1, discount: price / nav - 1 };
  });
  const discounts = ICGT_NAV_HISTORY.map(([month, nav, price]) => ({ month, discount: price / nav - 1 }));
  const navVolatility = standardDeviation(rows.map((row) => row.navReturn));
  const priceVolatility = standardDeviation(rows.map((row) => row.priceReturn));
  const navYearly = growthPerYear(rows.map((row) => row.navReturn)), priceYearly = growthPerYear(rows.map((row) => row.priceReturn));
  const navLosing = rows.filter((row) => row.navReturn < 0).length, priceLosing = rows.filter((row) => row.priceReturn < 0).length;
  const widest = discounts.reduce((rowA, rowB) => (rowA.discount < rowB.discount ? rowA : rowB));
  const narrowest = discounts.reduce((rowA, rowB) => (rowA.discount > rowB.discount ? rowA : rowB));
  const yearLabel = (month) => `Jan ${month.slice(0, 4)}`;
  return finding({
    ...meta,
    headline: [`Over ${rows.length} years, ICG Enterprise Trust's published asset value swung `, [percent(navVolatility, 0)], ` a year against `, [percent(priceVolatility, 0)],
      ` for its share price, and fell in ${navLosing} of ${rows.length} years against ${priceLosing} for the price. `,
      `Private assets are valued a few times a year by the managers themselves, so the published figure lags the market and looks calmer than the investment really is. `,
      `The share price traded at a discount of ${percent(-narrowest.discount, 0)} to ${percent(-widest.discount, 0)} to those values.`],
    figure: [
      makeElement("h3", { text: "Yearly return to each January: published asset value against share price, dividends included" }),
      legend([{ name: "Asset value (NAV) return", colour: "var(--accent)" }, { name: "Share price return", colour: "var(--warm)" }]),
      lineChart({ series: [{ values: rows.map((row) => row.navReturn), colour: "var(--accent)", width: 2 }, { values: rows.map((row) => row.priceReturn), colour: "var(--warm)", width: 2 }],
        xLabels: rows.map((row) => yearLabel(row.month)), yFormat: (value) => percent(value, 0), zeroLine: true }),
      makeElement("h3", { text: "Share price discount to asset value, each January" }),
      lineChart({ series: [{ values: discounts.map((row) => row.discount), colour: "var(--ink)", width: 2 }],
        xLabels: discounts.map((row) => yearLabel(row.month)), yFormat: (value) => percent(value, 0), zeroLine: true }),
      noteBox("How to read this", [
        "Asset value is the trust's published net asset value (NAV) per share. Both returns add the dividends paid in the 12 months, so they compare like for like.",
        `Average return a year: ${percent(navYearly, 1)} for the asset value and ${percent(priceYearly, 1)} for the share price.`,
        "Private equity managers value their companies a few times a year, often against recent deals, so the published value moves slowly. Analysts call this smoothing.",
        "Smoothing makes private assets look less risky and less tied to shares than they are. The share price, set by buyers and sellers every day, shows the swings the valuations miss.",
        `${rows.length} yearly figures from one trust: treat this as an illustration, not proof. The other trusts publish their values only in announcements, not as a table.`,
      ], `Source: ${ICGT_NAV_SOURCE}.`),
    ],
    details: [dataTable([{ key: "month", label: "Year to", format: yearLabel }, { key: "navReturn", label: "Asset value return", format: percent },
      { key: "priceReturn", label: "Share price return", format: percent }, { key: "discount", label: "Discount", format: (value) => percent(value, 0) }], rows)],
  });
}

// Compound growth a year from yearly returns.
function growthPerYear(yearlyReturns) {
  return yearlyReturns.reduce((product, yearReturn) => product * (1 + yearReturn), 1) ** (1 / yearlyReturns.length) - 1;
}

function renderPrivateMarkets() {
  const box = document.getElementById("private-results");
  if (!box) return;
  const parts = [];
  for (const build of [listedPrivateEquity, smoothingCheck]) {
    try { parts.push(build()); }
    catch (error) { parts.push(makeElement("p", { className: "data-warning", text: `Part of the page failed: ${error.message}` })); }
  }
  box.replaceChildren(...parts);
}

// Keep the page current when prices load or settings change.
const runAnalysisBeforePrivate = runAnalysis;
runAnalysis = function () { runAnalysisBeforePrivate(); if (currentView === "private") renderPrivateMarkets(); };
