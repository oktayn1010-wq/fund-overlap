/* Private markets: private equity and private credit seen through companies listed on the stock market.
   1. Did the listed private equity trusts beat world shares after fees? (share prices from Yahoo, dividends included)
   2. How much calmer do published values look than share prices? (ICG Enterprise's own NAV history)
   3. Fund against index: did a private fund beat what the same cash would have earned in an index? (PME)
   4. Commitment planner: how much to commit each year to reach a private equity allocation.
   5. Private credit: listed lenders against high yield bonds and shares. */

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

// Listed private credit: US business development companies (BDCs), which lend to mid-sized private companies.
// Keep in step with PEER_SYMBOLS in build_explorer.py.
const PRIVATE_CREDIT_LENDERS = [
  { symbol: "ARCC", name: "Ares Capital", style: "The largest BDC: first lien and second lien loans, managed by Ares" },
  { symbol: "MAIN", name: "Main Street Capital", style: "Loans to and stakes in smaller US companies, managed internally" },
  { symbol: "FSK", name: "FS KKR Capital", style: "Loans to larger private companies, managed by FS and KKR" },
  { symbol: "OBDC", name: "Blue Owl Capital Corp", style: "Mostly first lien loans to private companies, listed in 2019" },
  { symbol: "BXSL", name: "Blackstone Secured Lending", style: "First lien loans, listed in 2021" },
];
const HIGH_YIELD = { symbol: "HYG", name: "US high yield bonds (iShares HYG)" };

// Prices of everything these pages compare against, saved with the page and fetched live on this computer.
function referenceSymbols() {
  return [...PRIVATE_EQUITY_TRUSTS, ...PRIVATE_CREDIT_LENDERS, HIGH_YIELD].map((item) => item.symbol)
    .concat(typeof FACTORS === "undefined" ? [] : [FACTOR_MARKET, ...FACTORS.map((factor) => factor.symbol)]);
}
const loadPeersBeforePrivate = loadPeers;
loadPeers = async function () {
  const missing = referenceSymbols().filter((symbol) => !analysis.peerSeries?.[symbol]);
  const results = await Promise.allSettled(missing.map((symbol) => getJson(`/api/security?symbol=${encodeURIComponent(symbol)}`, { quiet: true })));
  results.forEach((result, i) => { if (result.status === "fulfilled") analysis.peerSeries[missing[i]] = result.value.monthly_gbp; });
  if (currentView === "private") renderPrivateMarkets();   // show these now; the peer groups take longer
  runAnalysis();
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
  for (const build of [listedPrivateEquity, smoothingCheck, fundAgainstIndex, commitmentPlanner, listedPrivateCredit]) {
    try { parts.push(build()); }
    catch (error) { parts.push(makeElement("p", { className: "data-warning", text: `Part of the page failed: ${error.message}` })); }
  }
  box.replaceChildren(...parts);
}

// Keep the page current when prices load or settings change.
const runAnalysisBeforePrivate = runAnalysis;
runAnalysis = function () { runAnalysisBeforePrivate(); if (currentView === "private") renderPrivateMarkets(); };

/* 3. Fund against index: a private fund's cash flows against what the same cash would have done in an index. */

// A made-up fund, clearly labelled as such, so the calculator shows something before you paste your own.
const EXAMPLE_CASH_FLOWS = `2017-01, -25
2017-07, -20
2018-01, -20
2018-07, -15
2019-03, -10
2020-06, 8
2021-06, 15
2022-06, 20
2023-06, 18
2024-06, 22
2025-06, 20
2026-11, 45, value`;
const PME_INDEXES = [
  { key: "MSCI World", name: "MSCI World (iShares Core MSCI World, SWDA)" },
  { key: "VWRP", name: "FTSE All World (Vanguard, VWRP)" },
  { key: "VUSA", name: "S&P 500 (Vanguard, VUSA)" },
];
let pmeText = null, pmeIndex = "MSCI World";
try { pmeText = localStorage.getItem("fund-overlap-cash-flows"); } catch { /* remembering is a convenience */ }

// "2019-03, -10" per line: money paid in is negative, money paid out positive; "value" marks the fund's latest value.
function parseCashFlows(text) {
  const flows = [], problems = [];
  text.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim()) return;
    const [month, amount, kind] = line.split(/[,;\t]/).map((part) => part.trim());
    const value = Number(amount);
    if (!/^\d{4}-\d{2}$/.test(month || "") || !Number.isFinite(value)) { problems.push(`Line ${i + 1} is not "year-month, amount".`); return; }
    flows.push({ month, amount: value, value: /^value$/i.test(kind || "") });
  });
  flows.sort((flowA, flowB) => flowA.month.localeCompare(flowB.month));
  return { flows, problems };
}

// Yearly rate that makes the cash flows add up to nothing (money-weighted return); null if there is none.
function internalRate(flows) {
  const start = flows[0].month;
  const years = (month) => (Number(month.slice(0, 4)) - Number(start.slice(0, 4))) + (Number(month.slice(5)) - Number(start.slice(5))) / 12;
  const value = (rate) => flows.reduce((sum, flow) => sum + flow.amount / (1 + rate) ** years(flow.month), 0);
  let low = -0.99, high = 10;
  if (value(low) * value(high) > 0) return null;
  for (let i = 0; i < 200; i++) { const middle = (low + high) / 2; if (value(low) * value(middle) <= 0) high = middle; else low = middle; }
  return (low + high) / 2;
}

function pmeFigures(flows, prices) {
  const last = flows.at(-1).month;
  const level = (month) => prices.get(month);
  const missing = flows.filter((flow) => !level(flow.month)).map((flow) => flow.month);
  if (missing.length || !level(last)) return { missing };
  const paidIn = flows.filter((flow) => flow.amount < 0).reduce((sum, flow) => sum - flow.amount, 0);
  const paidOut = flows.filter((flow) => flow.amount > 0 && !flow.value).reduce((sum, flow) => sum + flow.amount, 0);
  const latest = flows.filter((flow) => flow.value).reduce((sum, flow) => sum + flow.amount, 0);
  const grown = (flow) => flow.amount * level(last) / level(flow.month);   // each flow carried to the last date by the index
  const grownIn = flows.filter((flow) => flow.amount < 0).reduce((sum, flow) => sum - grown(flow), 0);
  const grownOut = flows.filter((flow) => flow.amount > 0).reduce((sum, flow) => sum + grown(flow), 0);
  return {
    paidIn, paidOut, latest, multiple: (paidOut + latest) / paidIn, cashBack: paidOut / paidIn,
    irr: internalRate(flows), pme: grownOut / grownIn,
    // Direct alpha (Gredil, Griffiths and Stucke, 2014): the yearly rate of the index-adjusted cash flows.
    directAlpha: internalRate(flows.map((flow) => ({ ...flow, amount: grown(flow) }))),
    indexReturn: (level(last) / level(flows[0].month)) ** (12 / Math.max(1, monthsBetween(flows[0].month, last))) - 1,
  };
}
function monthsBetween(from, to) { return (Number(to.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(to.slice(5)) - Number(from.slice(5)); }

function fundAgainstIndex() {
  const meta = { id: "private-pme", section: "Private markets · Fund against index", title: "Did a private fund beat the same cash put into an index?" };
  const box = makeElement("div", { className: "pme" });
  const input = makeElement("textarea", { className: "pme-input", rows: "12", spellcheck: "false", "aria-label": "Cash flows, one per line: year-month, amount" });
  input.value = pmeText ?? EXAMPLE_CASH_FLOWS;
  const pick = makeElement("select", { "aria-label": "Index to compare with" }, PME_INDEXES.map((index) => makeElement("option", { value: index.key, text: index.name })));
  pick.value = pmeIndex;
  const results = makeElement("div", { className: "pme-results", "aria-live": "polite" });
  const isExample = () => input.value.trim() === EXAMPLE_CASH_FLOWS.trim();
  const show = () => {
    const { flows, problems } = parseCashFlows(input.value);
    if (problems.length) { results.replaceChildren(makeElement("p", { className: "data-warning", text: problems.slice(0, 3).join(" ") })); return; }
    if (flows.length < 2 || !flows.some((flow) => flow.amount < 0)) { results.replaceChildren(makeElement("p", { className: "empty", text: "Add at least one payment in (negative) and one payment out or latest value (positive)." })); return; }
    const prices = analysis.prices[pick.value];
    if (!prices) { results.replaceChildren(makeElement("p", { className: "empty", text: "This index's prices are still loading." })); return; }
    const figures = pmeFigures(flows, prices);
    if (figures.missing) { results.replaceChildren(makeElement("p", { className: "data-warning", text: `No index price for ${figures.missing.slice(0, 3).join(", ")}. Prices run from ${[...prices.keys()][0]} to ${[...prices.keys()].at(-1)}.` })); return; }
    const beat = figures.pme > 1;
    results.replaceChildren(
      makeElement("p", { className: "headline" }, [isExample() ? "The made-up example fund " : "This fund ", beat ? "beat" : "trailed", ` the same cash put into the ${PME_INDEXES.find((index) => index.key === pick.value).name.split(" (")[0]}: a public market equivalent of `,
        makeElement("strong", { text: fixed(figures.pme) }), `, and a direct alpha of `, makeElement("strong", { text: signedPercent(figures.directAlpha, 1) }), " a year."]),
      dataTable([{ key: "label", label: "Measure" }, { key: "value", label: "Value" }, { key: "meaning", label: "What it means" }], [
        { label: "Money-weighted return (IRR)", value: signedPercent(figures.irr, 1), meaning: "The yearly return on the cash while it was invested." },
        { label: "Total value to paid in (TVPI)", value: `${fixed(figures.multiple)}x`, meaning: "Cash back plus latest value, for each £1 paid in." },
        { label: "Cash back to paid in (DPI)", value: `${fixed(figures.cashBack)}x`, meaning: "Cash actually returned for each £1 paid in." },
        { label: "Public market equivalent (KS-PME)", value: fixed(figures.pme), meaning: "Above 1: the fund did better than the index would have with the same cash at the same times." },
        { label: "Direct alpha", value: signedPercent(figures.directAlpha, 1), meaning: "The yearly rate by which the fund beat (or trailed) the index." },
      ]));
  };
  const remember = () => { pmeText = isExample() ? null : input.value; pmeIndex = pick.value; try { if (pmeText) localStorage.setItem("fund-overlap-cash-flows", pmeText); else localStorage.removeItem("fund-overlap-cash-flows"); } catch { /* fine */ } };
  input.addEventListener("input", () => { remember(); show(); });
  pick.addEventListener("change", () => { remember(); show(); });
  const reset = makeElement("button", { type: "button", className: "btn", text: "Show the example again" });
  reset.addEventListener("click", () => { input.value = EXAMPLE_CASH_FLOWS; remember(); show(); });
  box.append(
    makeElement("div", { className: "pme-form" }, [
      makeElement("label", { className: "pme-label" }, [makeElement("span", { text: "Cash flows, one per line: year-month, amount. Paid in is negative, paid out positive; mark the latest value with \", value\"." }), input]),
      makeElement("div", { className: "pme-controls" }, [makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Compare with" }), pick]), reset])]),
    results);
  show();
  return finding({
    ...meta,
    headline: ["Private funds report a money-weighted return (IRR), which cannot be set against an index's return directly. The public market equivalent asks instead: if every payment in and out had gone into the index at the same dates, would you be better or worse off?"],
    figure: [box, noteBox("How to read this", [
      "The figures start with a made-up example fund (£m), labelled as such. Paste a real fund's cash flows from its reports and they replace it; they stay in this browser only.",
      "KS-PME (Kaplan and Schoar, 2005) divides what the fund paid out, grown by the index to the last date, by what was paid in, grown the same way. Above 1 means the fund beat the index.",
      "Direct alpha (Gredil, Griffiths and Stucke, 2014) turns the same comparison into a yearly rate.",
      "Index prices are trackers' prices in pounds, with dividends included, and start in October 2016.",
    ], "Sources: Kaplan, S. and Schoar, A. (2005), Journal of Finance; Gredil, O., Griffiths, B. and Stucke, R. (2014), Benchmarking Private Equity: The Direct Alpha Method.")],
  });
}

/* 4. Commitment planner: the Takahashi and Alexander (2002) model used by the Yale endowment. */
const PLANNER_DEFAULTS = { target: 0.10, years: 10, growth: 0.11, portfolioGrowth: 0.06, life: 12, bow: 2.5 };
let plannerInputs = { ...PLANNER_DEFAULTS };

// Yearly paths for a programme committing `rate` of the whole portfolio every year.
function commitmentPaths(rate, inputs, horizon) {
  const callRates = [0.25, 0.333, 0.5];   // share of the uncalled commitment drawn in years 1, 2 and 3 onwards
  const vintages = [];
  let total = 1;
  const rows = [];
  for (let year = 1; year <= horizon; year++) {
    let called = 0, paid = 0;
    for (const vintage of vintages) {
      vintage.age += 1;
      const call = (callRates[Math.min(vintage.age - 1, 2)]) * vintage.uncalled;
      const grown = vintage.nav * (1 + inputs.growth);
      const paidOut = grown * Math.min(1, (vintage.age / inputs.life) ** inputs.bow);
      vintage.uncalled -= call; vintage.nav = grown + call - paidOut;
      called += call; paid += paidOut;
    }
    const nav = vintages.reduce((sum, vintage) => sum + vintage.nav, 0);
    total *= 1 + inputs.portfolioGrowth;   // the whole portfolio, private equity included, grows at this rate
    const commitment = rate * total;
    vintages.push({ age: 0, uncalled: commitment, nav: 0 });
    const uncalled = vintages.reduce((sum, vintage) => sum + vintage.uncalled, 0);
    rows.push({ year, share: nav / total, uncalledShare: uncalled / total, commitment: rate, called: called / total, paid: paid / total });
  }
  return rows;
}

function commitmentPlanner() {
  const meta = { id: "private-planner", section: "Private markets · Commitment planner", title: "How much to commit each year to reach a private equity allocation?" };
  const inputs = plannerInputs;
  // Find the yearly commitment that brings the private equity share to the target by the chosen year.
  let low = 0, high = 1;
  for (let i = 0; i < 60; i++) { const middle = (low + high) / 2; if (commitmentPaths(middle, inputs, inputs.years).at(-1).share < inputs.target) low = middle; else high = middle; }
  const rate = (low + high) / 2;
  const rows = commitmentPaths(rate, inputs, 20);
  const atTarget = rows[inputs.years - 1];
  const field = (label, key, step, scale, unit) => {
    const input = makeElement("input", { type: "number", step, min: "0", value: String(+(inputs[key] * scale).toFixed(2)) });
    input.addEventListener("change", () => { const value = Number(input.value); if (Number.isFinite(value) && value > 0) { plannerInputs = { ...plannerInputs, [key]: value / scale }; renderPrivateMarkets(); } });
    return makeElement("label", { className: "cost-field" }, [makeElement("span", { text: label }), makeElement("span", { className: "cost-input" }, [input, makeElement("span", { text: unit })])]);
  };
  return finding({
    ...meta,
    headline: [`To hold ${percent(inputs.target, 0)} of a portfolio in private equity after ${inputs.years} years, commit about `, [percent(rate, 1)], ` of the portfolio every year. `,
      `By then a further ${percent(atTarget.uncalledShare, 0)} of the portfolio is promised to funds but not yet called, so the cash kept ready has to cover that on top of the target.`],
    figure: [
      makeElement("div", { className: "cost-fields" }, [field("Target private equity share", "target", "1", 100, "% of the portfolio"), field("Reach it after", "years", "1", 1, "years"),
        field("Private equity growth", "growth", "0.5", 100, "% a year"), field("Whole portfolio's growth", "portfolioGrowth", "0.5", 100, "% a year"),
        field("Fund life", "life", "1", 1, "years"), field("Payout timing (bow)", "bow", "0.1", 1, "")]),
      makeElement("h3", { text: "Share of the portfolio in private equity, and promised but not yet called" }),
      legend([{ name: "Invested in private equity (NAV)", colour: "var(--accent)" }, { name: "Promised, not yet called", colour: "var(--warm)" }]),
      lineChart({ series: [{ values: rows.map((row) => row.share), colour: "var(--accent)", width: 2 }, { values: rows.map((row) => row.uncalledShare), colour: "var(--warm)", width: 2 },
        { values: rows.map(() => inputs.target), colour: "var(--muted)", width: 1, dashed: true }],
        xLabels: rows.map((row) => (row.year % 2 === 0 ? `Year ${row.year}` : undefined)), yFormat: (value) => percent(value, 0) }),
      noteBox("How to read this", [
        "Private equity funds do not take your money at once. They call it over the first few years (here 25%, then 33%, then 50% of what is left each year), grow it, and pay it back as they sell companies.",
        "Payout timing (bow) sets how late the money comes back: higher means later. Fund life is when everything is returned.",
        "The dashed line is the target. Committing a steady share each year builds up to it slowly, then the money paid back funds the next commitments.",
        "The growth rates are assumptions, not forecasts. Private equity's share is its value against the whole portfolio, which grows at its own rate.",
      ], "Model: Takahashi, D. and Alexander, S. (2002), Illiquid Alternative Asset Fund Modeling, Yale School of Management."),
    ],
  });
}

/* 5. Private credit: listed lenders (US BDCs) against US high yield bonds and the S&P 500, all in pounds. */
function listedPrivateCredit() {
  const meta = { id: "private-credit", section: "Private markets · Private credit", title: "Has listed private credit earned more than high yield bonds?" };
  const bonds = peerPrices(analysis.peerSeries?.[HIGH_YIELD.symbol]);
  const shares = analysis.prices.VUSA;
  if (bonds.size < 14 || !shares) return notEnough(meta.id, meta.section, meta.title, "The lenders' and bond prices are still loading from Yahoo.");
  const rows = [];
  for (const lender of PRIVATE_CREDIT_LENDERS) {
    const prices = peerPrices(analysis.peerSeries?.[lender.symbol]);
    if (prices.size < 14) continue;
    const { a, b, months } = pairedReturns(prices, bonds);
    if (months.length < 13) continue;
    const withShares = pairedReturns(prices, shares);
    rows.push({ name: lender.name, style: lender.style, lenderReturn: annualisedReturn(a), bondReturn: annualisedReturn(b), gap: annualisedReturn(a) - annualisedReturn(b),
      volatility: standardDeviation(a) * Math.sqrt(12), bondVolatility: standardDeviation(b) * Math.sqrt(12), fall: worstFall(a), bondFall: worstFall(b),
      withBonds: correlation(a, b), withShares: correlation(withShares.a, withShares.b), years: months.length / 12 });
  }
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "The lenders' prices are still loading from Yahoo.");
  rows.sort((rowA, rowB) => rowB.gap - rowA.gap);
  const ahead = rows.filter((row) => row.gap > 0);
  return finding({
    ...meta,
    headline: [`${ahead.length} of ${rows.length} listed private lenders returned more than US high yield bonds in pounds, dividends included. `,
      `They swung about `, [percent(mean(rows.map((row) => row.volatility)), 0)], ` a year against ${percent(rows[0].bondVolatility, 0)} for the bonds, and moved more with shares (average correlation ${fixed(mean(rows.map((row) => row.withShares)))}) than a loan's steady interest suggests.`],
    figure: [
      makeElement("h3", { text: "Each lender's share price against US high yield bonds, over the same months" }),
      dataTable([{ key: "name", label: "Lender" }, { key: "lenderReturn", label: "Lender / yr", format: percent }, { key: "bondReturn", label: "Bonds / yr", format: percent },
        { key: "gap", label: "Gap / yr", format: (value) => signedPercent(value, 1) }, { key: "volatility", label: "Volatility", format: (value) => percent(value, 0) },
        { key: "fall", label: "Worst fall", format: (value) => signedPercent(value, 0) }, { key: "bondFall", label: "Bonds' worst", format: (value) => signedPercent(value, 0) },
        { key: "withShares", label: "Correlation with S&P 500", format: fixed }, { key: "years", label: "Years", format: (value) => fixed(value, 1) }], rows),
      noteBox("How to read this", [
        "Business development companies (BDCs) are US companies, listed on the stock market, that lend to mid-sized private companies: the closest listed view of private credit.",
        "High yield bonds are loans to the same kind of riskier companies, but traded publicly. Both are in pounds, so the dollar's moves are part of each.",
        "Private credit funds report smooth values, like private equity; the share prices show how these loans are priced when they can be traded every day.",
      ], "Sources: Yahoo prices (dividends included) for ARCC, MAIN, FSK, OBDC, BXSL, HYG and VUSA."),
    ],
    details: [dataTable([{ key: "name", label: "Lender" }, { key: "style", label: "What it does" }], rows)],
  });
}
