/* Research extras: the checks fund selectors run that the site did not yet show.
   1. Active share: how much of an active fund's holdings differ from its index (Cremers and Petajisto, 2009).
   2. Style analysis: what a fund's monthly returns behave like, as a mix of style trackers (Sharpe, 1992), and how that mix drifted.
   3. Crisis replay: what each investment and your Portfolio did through the market shocks the price history covers.
   4. Fund research note: one page per fund with the measured facts and your own notes on people, process and parent.
   Every figure describes the numbers; none says what to buy or sell. */

// Benchmark holdings come from a tracker of the same or a close index. MSCI World has no tracker with holdings here,
// so the FTSE All World tracker (VWRP) stands in: the two share most of their largest companies.
const ACTIVE_SHARE_PROXY = { "MSCI World": "VWRP", VWRP: "VWRP", VUSA: "VUSA", CNX1: "CNX1", VFEM: "VFEM" };
const ACTIVE_SHARE_LINE = 0.6;   // below 60%: closet indexing in Cremers and Petajisto (2009)

function reportActiveShare() {
  const meta = { id: "active-share", section: "Active share", title: "How much of each active fund differs from its index?" };
  const active = activeFundsWithBenchmarks();
  if (!active.length) return noActiveFund(meta, "This section measures how much of each active fund's money sits in different companies from its index.");
  const rows = [];
  for (const fund of active) {
    const benchmark = analysis.fundSettings[fund].benchmark;
    const proxy = ACTIVE_SHARE_PROXY[benchmark] || (analysis.holdings[benchmark]?.length ? benchmark : null);
    const fundHoldings = analysis.holdings[fund], indexHoldings = proxy && analysis.holdings[proxy];
    if (!fundHoldings?.length || !indexHoldings?.length) continue;
    const shared = calculateOverlap(fundHoldings, indexHoldings);
    const known = fundHoldings.reduce((sum, holding) => sum + holding.weight, 0);
    const activeShare = Math.max(0, 1 - shared);   // the most it can be: shared money outside the published top 10 is not seen
    // The least it can be: assume every company outside each published list is shared as much as the lists allow.
    // A fund holding not in the index's top 10 is at most the index's 10th weight there, and the other way round.
    const fundIds = new Set(fundHoldings.map((holding) => holding.isin)), indexIds = new Set(indexHoldings.map((holding) => holding.isin));
    const indexSmallest = Math.min(...indexHoldings.map((holding) => holding.weight)), fundSmallest = Math.min(...fundHoldings.map((holding) => holding.weight));
    const indexKnown = indexHoldings.reduce((sum, holding) => sum + holding.weight, 0);
    const extraShared = fundHoldings.filter((holding) => !indexIds.has(holding.isin)).reduce((sum, holding) => sum + Math.min(holding.weight, indexSmallest), 0)
      + indexHoldings.filter((holding) => !fundIds.has(holding.isin)).reduce((sum, holding) => sum + Math.min(holding.weight, fundSmallest), 0)
      + Math.min(Math.max(1 - known, 0), Math.max(1 - indexKnown, 0));
    const activeShareLeast = Math.max(0, 1 - Math.min(1, shared + extraShared));
    const fee = analysis.fundSettings[fund].ocf, trackerFee = BENCHMARK_TRACKER_FEES[benchmark]?.[0];
    const extraFee = Number.isFinite(trackerFee) && fee ? fee - trackerFee : NaN;
    const trackingError = analysis.kpi.closet?.find((row) => row.fund === fund)?.trackingError;
    rows.push({ fund, benchmark, proxy, activeShare, activeShareLeast, shared, known, fee, extraFee,
      feePerActive: Number.isFinite(extraFee) && activeShare > 0 ? extraFee / activeShare : NaN, trackingError,
      reading: activeShare < ACTIVE_SHARE_LINE ? "Below 60% even at most: close to its index"
        : activeShareLeast >= ACTIVE_SHARE_LINE ? "Above 60% even at least: clearly active" : "Top 10s cannot settle it" });
  }
  analysis.kpi.activeShare = rows;
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "Needs published holdings for an active fund and for a tracker of its index.");
  const low = rows.filter((row) => row.activeShare < ACTIVE_SHARE_LINE);
  return finding({
    ...meta,
    madeBy: "src/active_share.py",
    intro: "Active share is the part of a fund's money held differently from its index. A tracker's is close to 0%; a fund with nothing in common with its index scores 100%.",
    stats: rows.slice(0, 3).map((row) => ({ label: `${row.fund}, possible range`, value: `${percent(row.activeShareLeast, 0)} to ${percent(row.activeShare, 0)}` })),
    headline: [low.length ? `${low.map((row) => row.fund).join(" and ")} ${low.length > 1 ? "have" : "has"} an active share below ${percent(ACTIVE_SHARE_LINE, 0)} even on the most generous estimate. `
      : `${rows.map((row) => `${row.fund}'s active share is between ${percent(row.activeShareLeast, 0)} and ${percent(row.activeShare, 0)}; its largest holdings share ${percent(row.shared, 0)} of their money with the index's. `).join("")}`,
      ...rows.filter((row) => Number.isFinite(row.feePerActive)).map((row) => `${row.fund} charges ${percent(row.extraFee, 2)} a year above a tracker, at least ${percent(row.feePerActive, 2)} for each 100% of active share. `)],
    figure: [
      makeElement("h3", { text: "Active share and what the extra fee buys" }),
      dataTable([{ key: "fund", label: "Fund" }, { key: "benchmark", label: "Index" }, { key: "proxy", label: "Index holdings from" },
        { key: "shared", label: "Shared in top 10s", format: (value) => percent(value, 0) },
        { key: "activeShareLeast", label: "Active share, at least", format: (value) => percent(value, 0) },
        { key: "activeShare", label: "Active share, at most", format: (value) => percent(value, 0) },
        { key: "trackingError", label: "Tracking error", format: (value) => (Number.isFinite(value) ? percent(value, 1) : "–") },
        { key: "extraFee", label: "Fee above a tracker", format: (value) => (Number.isFinite(value) ? percent(value, 2) : "–") },
        { key: "feePerActive", label: "Extra fee per 100% active", format: (value) => (Number.isFinite(value) ? `at least ${percent(value, 2)}` : "–") },
        { key: "reading", label: "Reading" }], rows),
      noteBox("How to read this", [
        "Active share = 100% minus the money the fund and its index hold in the same companies (Cremers and Petajisto, 2009). Below 60% is their line for closet indexing.",
        "Only each fund's 10 largest holdings are published for free, so shared money further down is not seen. At most assumes nothing else is shared; at least assumes everything outside the two lists is shared as much as the lists allow. The true figure lies between them; full holdings would pin it down.",
        "Extra fee per 100% active divides the fee above a tracker by the active share. It is what each unit of difference from the index costs, so a fund that differs little but charges a lot scores high. Because active share is at most this figure, the cost is at least this figure.",
        "Tracking error, from the closet tracker check, measures the same idea from returns. Low on both is the classic closet tracker; high active share with low tracking error is a careful stock picker.",
      ], "Sources: holdings from Yahoo and the managers' websites, top 10 only; tracker fees from each tracker's own documents; Cremers, K. and Petajisto, A. (2009), How Active Is Your Fund Manager?, Review of Financial Studies."),
    ],
  });
}

/* Style analysis (Sharpe, 1992): the mix of style trackers, all weights at least 0 and adding to 100%, whose returns
   track the fund's most closely. Solved by projected gradient descent on the simplex. */
const STYLE_BASIS = [
  { key: "VUSA", name: "US shares", note: "S&P 500" },
  { key: "CNX1", name: "US technology", note: "Nasdaq 100" },
  { symbol: "IWFV.L", name: "World value", note: "MSCI World Value factor" },
  { symbol: "IWFQ.L", name: "World quality", note: "MSCI World Quality factor" },
  { symbol: "IWFS.L", name: "World smaller companies", note: "MSCI World Size factor" },
  { key: "VFEM", name: "Emerging markets", note: "FTSE Emerging" },
  { key: "BOND", name: "UK gilts", note: "Bloomberg Sterling Gilt" },
];
const STYLE_WINDOW = 36;

function projectToSimplex(values) {
  const sorted = [...values].sort((a, b) => b - a);
  let sum = 0, theta = 0;
  for (let i = 0; i < sorted.length; i++) {
    sum += sorted[i];
    const candidate = (sum - 1) / (i + 1);
    if (sorted[i] - candidate > 0) theta = candidate;
  }
  return values.map((value) => Math.max(value - theta, 0));
}
function styleWeights(y, columns) {
  const k = columns.length, n = y.length;
  const xtx = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => columns[a].reduce((sum, value, i) => sum + value * columns[b][i], 0)));
  const xty = columns.map((column) => column.reduce((sum, value, i) => sum + value * y[i], 0));
  const step = 1 / Math.max(xtx.reduce((sum, row, i) => sum + row[i], 0), 1e-9);
  let w = Array(k).fill(1 / k);
  for (let iteration = 0; iteration < 3000; iteration++) {
    const gradient = xtx.map((row, a) => row.reduce((sum, value, b) => sum + value * w[b], 0) - xty[a]);
    w = projectToSimplex(w.map((value, a) => value - step * gradient[a]));
  }
  const fitted = y.map((_, i) => columns.reduce((sum, column, a) => sum + column[i] * w[a], 0));
  const residual = y.map((value, i) => value - fitted[i]);
  const variance = (values) => { const m = mean(values); return values.reduce((sum, value) => sum + (value - m) ** 2, 0) / values.length; };
  return { weights: w, rSquared: 1 - variance(residual) / variance(y), months: n };
}

function styleBasisPrices() {
  return STYLE_BASIS.map((item) => ({ ...item, prices: item.key ? analysis.prices[item.key] : peerPrices(analysis.peerSeries?.[item.symbol]) }))
    .filter((item) => item.prices && item.prices.size >= STYLE_WINDOW + 2);
}

let styleFund = null;
const STYLE_MOVE_LINE = 0.25;   // the site's own setting for "the matching mix changed a lot"; no standard threshold exists
function reportStyle() {
  const meta = { id: "style", section: "Style analysis", title: "What does each fund's return pattern match?" };
  const basis = styleBasisPrices();
  const basisKeys = new Set(basis.map((item) => item.key).filter(Boolean));
  const funds = includedFunds().filter((fund) => !basisKeys.has(fund) && !isCompany(fund) && analysis.prices[fund]);
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Add a fund, ETF or investment trust that is not one of the style trackers to see what its returns match.");
  if (basis.length < 4) return notEnough(meta.id, meta.section, meta.title, "Loading 10 years of prices for the style trackers from Yahoo Finance. This takes a few seconds.");
  const rows = [], detail = {};
  for (const fund of funds) {
    const { months, series } = alignedReturns([analysis.prices[fund], ...basis.map((item) => item.prices)]);
    if (months.length < STYLE_WINDOW) continue;
    const [y, ...columns] = series;
    const fit = styleWeights(y, columns);
    const path = [];
    for (let end = STYLE_WINDOW; end <= months.length; end += 3) {
      path.push({ month: months[end - 1], ...styleWeights(y.slice(end - STYLE_WINDOW, end), columns.map((column) => column.slice(end - STYLE_WINDOW, end))) });
    }
    const first = path[0]?.weights || fit.weights, last = path.at(-1)?.weights || fit.weights;
    const moved = Math.max(...first.map((value, i) => Math.abs(last[i] - value)));
    // The matching mix held passively: its monthly return, and the fund's gap to it (Sharpe's "selection return").
    const mix = y.map((_, t) => columns.reduce((sum, column, i) => sum + column[t] * fit.weights[i], 0));
    const gap = y.map((value, t) => value - mix[t]);
    const order = fit.weights.map((value, i) => [value, i]).sort((a, b) => b[0] - a[0]);
    rows.push({ fund, rSquared: fit.rSquared, years: months.length / 12, months: months.length, moved,
      fundYearly: annualisedReturn(y), mixYearly: annualisedReturn(mix), gapYearly: annualisedReturn(y) - annualisedReturn(mix),
      trackingToMix: standardDeviation(gap) * Math.sqrt(12),
      main: order.filter(([value]) => value >= 0.1).map(([value, i]) => `${basis[i].name} ${percent(value, 0)}`).join(", ") || "No style above 10%",
      ...Object.fromEntries(basis.map((item, i) => [item.name, fit.weights[i]])) });
    const ranges = basis.map((item, i) => ({ name: item.name, overall: fit.weights[i], low: Math.min(...path.map((point) => point.weights[i])), high: Math.max(...path.map((point) => point.weights[i])) }));
    detail[fund] = { path, months, y, mix, ranges };
  }
  analysis.kpi.style = rows;
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, `Needs at least ${STYLE_WINDOW} months of prices shared with the style trackers.`);
  if (!rows.some((row) => row.fund === styleFund)) styleFund = (rows.find((row) => activeFundsWithBenchmarks().includes(row.fund)) || rows[0]).fund;
  // How alike the style trackers are: the closer two move together, the less certain the split between them.
  const { series: basisSeries } = alignedReturns(basis.map((item) => item.prices));
  let closest = { value: -1, a: "", b: "" };
  for (let a = 0; a < basis.length; a++) for (let b = a + 1; b < basis.length; b++) {
    const value = correlation(basisSeries[a], basisSeries[b]);
    if (value > closest.value) closest = { value, a: basis[a].name, b: basis[b].name };
  }

  const picker = makeElement("select", { "aria-label": "Fund to look at in detail" }, rows.map((row) => makeElement("option", { value: row.fund, text: row.fund })));
  picker.value = styleFund;
  const detailBox = makeElement("div");
  const drawDetail = () => {
    const row = rows.find((item) => item.fund === styleFund), info = detail[styleFund];
    const shown = basis.map((item, i) => ({ item, i })).filter(({ i }) => info.path.some((point) => point.weights[i] >= 0.1));
    let fundValue = 1, mixValue = 1;
    const fundGrowth = info.y.map((value) => (fundValue *= 1 + value)), mixGrowth = info.mix.map((value) => (mixValue *= 1 + value));
    detailBox.replaceChildren(
      makeElement("h3", { text: `${styleFund} against the mix that matched it` }),
      makeElement("p", { className: "section-intro", text: `Over ${fixed(row.years, 1)} years, ${styleFund} returned ${signedPercent(row.fundYearly, 1)} a year and the matching mix, held unchanged, returned ${signedPercent(row.mixYearly, 1)} a year: a gap of ${signedPercent(row.gapYearly, 1)} a year. Month to month the two differed by ${percent(row.trackingToMix, 1)} a year (tracking error to the mix).` }),
      legend([{ name: styleFund, colour: fundColour(styleFund) }, { name: "Matching mix", colour: "#94A3B8" }]),
      lineChart({ series: [{ name: styleFund, values: fundGrowth.map((value) => value * 10000), colour: fundColour(styleFund), width: 2 },
        { name: "Matching mix", values: mixGrowth.map((value) => value * 10000), colour: "#94A3B8", width: 2, dashed: true }],
        xLabels: info.months.map(monthLabel), yFormat: (value) => pounds(value), tipFormat: (value) => pounds(value) }),
      makeElement("h3", { text: "How the matching mix changed, rolling 3 years" }),
      legend(shown.map(({ item }, n) => ({ name: item.name, colour: SERIES_COLOURS[n % SERIES_COLOURS.length] }))),
      lineChart({ series: shown.map(({ item, i }, n) => ({ name: item.name, values: info.path.map((point) => point.weights[i]), colour: SERIES_COLOURS[n % SERIES_COLOURS.length], width: 2 })),
        xLabels: info.path.map((point) => monthLabel(point.month)), yFormat: (value) => percent(value, 0), yMin: 0, yMax: 1, tipFormat: (value) => percent(value, 0) }),
      makeElement("h3", { text: "Range of each weight across the 3 year windows" }),
      dataTable([{ key: "name", label: "Style tracker" }, { key: "overall", label: "Whole period", format: (value) => percent(value, 0) },
        { key: "low", label: "Lowest", format: (value) => percent(value, 0) }, { key: "high", label: "Highest", format: (value) => percent(value, 0) }],
        info.ranges.filter((range) => range.high >= 0.05)));
  };
  picker.addEventListener("change", () => { styleFund = picker.value; drawDetail(); });
  drawDetail();
  const changed = rows.filter((row) => row.moved >= STYLE_MOVE_LINE);
  return finding({
    ...meta,
    madeBy: "src/style.py",
    intro: "Finds the mix of style trackers whose monthly returns came closest to each fund's, then compares the fund with that mix and repeats the fit over rolling 3 year windows.",
    stats: rows.slice(0, 3).map((row) => ({ label: `${row.fund}, matched by the mix`, value: percent(row.rSquared, 0) })),
    headline: [...rows.slice(0, 3).map((row) => `${row.fund}'s returns were closest to ${row.main}. That mix accounts for ${percent(row.rSquared, 0)} of its monthly ups and downs; the other ${percent(1 - row.rSquared, 0)} is not matched by these trackers. `),
      changed.length ? `${changed.map((row) => row.fund).join(" and ")}: at least one weight differs by ${Math.round(STYLE_MOVE_LINE * 100)} percentage points or more between the first and latest 3 year window.` : `No weight differs by ${Math.round(STYLE_MOVE_LINE * 100)} percentage points or more between the first and latest 3 year window for any fund here.`],
    figure: [
      makeElement("h3", { text: "Matching mix over the whole period" }),
      dataTable([{ key: "fund", label: "Fund" }, ...basis.map((item) => ({ key: item.name, label: item.name, format: (value) => percent(value, 0) })),
        { key: "rSquared", label: "Matched", format: (value) => percent(value, 0) }, { key: "gapYearly", label: "Gap to mix / yr", format: (value) => signedPercent(value, 1) },
        { key: "trackingToMix", label: "Tracking error to mix", format: (value) => percent(value, 1) }, { key: "months", label: "Months", format: (value) => String(value) }], rows),
      makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Look at" }), picker]),
      detailBox,
      noteBox("How to read this", [
        "Each row is the mix of style trackers, each at least 0% and all adding to 100%, whose combined monthly returns came closest to the fund's (Sharpe, 1992). It describes how the returns behaved over the period, not what the fund owns now.",
        "Matched is the share of the fund's monthly ups and downs that mix accounts for. A high figure does not on its own mean the weights are precise.",
        "Gap to mix is the fund's yearly return minus the mix's, both over the same months, with the mix held unchanged. Sharpe called this the selection return. Tracking error to mix is how much that monthly gap varied, as a yearly figure.",
        `The rolling chart repeats the fit over each 3 year window, every 3 months. The range table shows the lowest and highest weight each tracker reached. The ${Math.round(STYLE_MOVE_LINE * 100)} percentage point line used in the summary is this site's own setting; there is no standard threshold.`,
        `The two most alike style trackers, ${closest.a} and ${closest.b}, have a correlation of ${fixed(closest.value, 2)}. The more alike two trackers are, the more their weights can swap between windows.`,
        "Past performance is not a reliable indicator of future results.",
      ], "Source: Yahoo month-end prices in pounds, dividends included; Sharpe, W. F. (1992), Asset allocation: Management style and performance measurement, Journal of Portfolio Management."),
    ],
  });
}

/* Crisis replay: each investment's change from the month end before a shock to the month end at its low, against
   world shares, how far below its previous high it was, and how long it took to get back to its pre-shock level. */
const CRISES = [
  { name: "2018 sell-off", from: "2018-09", to: "2018-12", note: "rate rise and trade war fears in late 2018" },
  { name: "Covid crash", from: "2020-01", to: "2020-03", note: "the first Covid lockdowns, February and March 2020" },
  { name: "2022 bear market", from: "2021-12", to: "2022-09", note: "inflation and rate rises, January to September 2022" },
  { name: "Gilt crisis", from: "2022-08", to: "2022-10", note: "the September 2022 fiscal statement and the Bank of England's gilt purchases" },
];
const CRISIS_REFERENCE = "MSCI World";
let crisisPick = null, crisisFund = null;
function crisisChange(fund, crisis) {
  const prices = analysis.prices[fund];
  return prices?.has(crisis.from) && prices.has(crisis.to) ? prices.get(crisis.to) / prices.get(crisis.from) - 1 : NaN;
}
// Months from the end of the shock until the month-end price was back at or above its level before the shock.
function crisisRecovery(fund, crisis) {
  const prices = analysis.prices[fund];
  if (!prices?.has(crisis.from) || !prices.has(crisis.to)) return undefined;
  const start = prices.get(crisis.from), months = [...prices.keys()].sort().filter((month) => month > crisis.to);
  if (prices.get(crisis.to) >= start) return 0;
  const back = months.findIndex((month) => prices.get(month) >= start);
  return back < 0 ? null : back + 1;
}
function reportCrises() {
  const meta = { id: "crises", section: "Crisis replay", title: "What happened to each investment in past market shocks?" };
  const funds = includedFunds().filter((fund) => analysis.prices[fund]);
  const covered = CRISES.filter((crisis) => funds.some((fund) => analysis.prices[fund].has(crisis.from) && analysis.prices[fund].has(crisis.to)));
  if (!covered.length) return notEnough(meta.id, meta.section, meta.title, "Needs prices that reach back to at least 2018.");
  const hasReference = Boolean(analysis.prices[CRISIS_REFERENCE]);
  const rows = funds.map((fund) => Object.fromEntries([["fund", fund], ...covered.map((crisis) => [crisis.name, crisisChange(fund, crisis)])]));
  const referenceRow = hasReference ? Object.fromEntries([["fund", "World shares (MSCI World)"], ...covered.map((crisis) => [crisis.name, crisisChange(CRISIS_REFERENCE, crisis)])]) : null;
  const weights = typeof sectionWeights === "function" ? sectionWeights() : {};
  const hasMix = Object.keys(weights).length > 0;
  const mixLabel = typeof usingStandIn === "function" && usingStandIn() ? "Your Portfolio (stand-in mix)" : "Your Portfolio";
  const mixRow = { fund: mixLabel };
  for (const crisis of covered) {
    const parts = Object.entries(weights).map(([fund, weight]) => [weight, crisisChange(fund, crisis)]).filter(([, value]) => Number.isFinite(value));
    const total = parts.reduce((sum, [weight]) => sum + weight, 0);
    mixRow[crisis.name] = total ? parts.reduce((sum, [weight, value]) => sum + weight * value, 0) / total : NaN;
  }
  analysis.kpi.crises = { covered, rows };
  const window = (crisis) => `end of ${monthLabel(crisis.from)} to end of ${monthLabel(crisis.to)}`;
  if (!covered.some((crisis) => crisis.name === crisisPick)) crisisPick = covered.at(-1).name;
  if (!funds.includes(crisisFund)) crisisFund = funds[0];

  // One shock in detail: change, gap to world shares in percentage points, and months to get back to the pre-shock level.
  const shockPicker = makeElement("select", { "aria-label": "Shock to look at" }, covered.map((crisis) => makeElement("option", { value: crisis.name, text: crisis.name })));
  shockPicker.value = crisisPick;
  const shockBox = makeElement("div");
  const drawShock = () => {
    const crisis = covered.find((item) => item.name === crisisPick);
    const reference = hasReference ? crisisChange(CRISIS_REFERENCE, crisis) : NaN;
    const monthsText = (value) => (value === undefined ? "–" : value === null ? "Not yet back" : value === 0 ? "Did not fall" : `${value} month${value === 1 ? "" : "s"}`);
    const detailRows = funds.map((fund) => ({ fund, change: crisisChange(fund, crisis), gap: crisisChange(fund, crisis) - reference, back: crisisRecovery(fund, crisis) }));
    shockBox.replaceChildren(
      makeElement("p", { className: "section-intro", text: `${crisis.name}: ${crisis.note}. Measured from the ${window(crisis)}${hasReference ? `, when world shares (MSCI World) changed by ${signedPercent(reference, 1)}` : ""}.` }),
      dataTable([{ key: "fund", label: "Investment" }, { key: "change", label: "Change", format: (value) => (Number.isFinite(value) ? signedPercent(value, 1) : "Not held then") },
        ...(hasReference ? [{ key: "gap", label: "Against world shares", format: (value) => (Number.isFinite(value) ? `${value >= 0 ? "+" : "−"}${fixed(Math.abs(value) * 100, 1)} pts` : "–") }] : []),
        { key: "back", label: "Back to pre-shock level", format: monthsText }], detailRows));
  };
  shockPicker.addEventListener("change", () => { crisisPick = shockPicker.value; drawShock(); });
  drawShock();

  // How far below its previous high each investment was at every month end.
  const fundPicker = makeElement("select", { "aria-label": "Investment for the fall-from-high chart" }, funds.map((fund) => makeElement("option", { value: fund, text: fund })));
  fundPicker.value = crisisFund;
  const fallBox = makeElement("div");
  const drawFall = () => {
    const prices = analysis.prices[crisisFund], months = [...prices.keys()].sort();
    let peak = -Infinity;
    const below = months.map((month) => { peak = Math.max(peak, prices.get(month)); return prices.get(month) / peak - 1; });
    const worst = below.reduce((a, b, i) => (b < below[a] ? i : a), 0);
    fallBox.replaceChildren(
      makeElement("p", { className: "section-intro", text: `${crisisFund} was furthest below its previous high at the end of ${monthLabel(months[worst])}: ${signedPercent(below[worst], 1)}. At the latest month end it was ${below.at(-1) >= -0.0005 ? "at its high" : `${percent(-below.at(-1), 1)} below its high`}.` }),
      lineChart({ series: [{ name: crisisFund, values: below, colour: fundColour(crisisFund), width: 2 }], xLabels: months.map(monthLabel),
        yFormat: (value) => percent(value, 0), yMax: 0, tipFormat: (value) => signedPercent(value, 1) }));
  };
  fundPicker.addEventListener("change", () => { crisisFund = fundPicker.value; drawFall(); });
  drawFall();

  const worst = covered.map((crisis) => rows.filter((row) => Number.isFinite(row[crisis.name])).reduce((a, b) => (b[crisis.name] < a[crisis.name] ? b : a), rows[0]));
  return finding({
    ...meta,
    madeBy: "src/drawdowns.py",
    intro: "Shows each investment's change through past market shocks, measured month end to month end, next to world shares, and how long each took to get back to where it started.",
    stats: hasMix ? covered.map((crisis) => ({ label: `${mixLabel.startsWith("Your Portfolio (") ? "Stand-in mix" : "Your Portfolio"}, ${crisis.name}`, value: signedPercent(mixRow[crisis.name], 0) })) : null,
    headline: covered.map((crisis, i) => `${crisis.name} (${window(crisis)}): the largest fall here was ${worst[i].fund}, ${signedPercent(worst[i][crisis.name], 0)}${hasReference ? `; world shares changed by ${signedPercent(referenceRow[crisis.name], 0)}` : ""}. `),
    figure: [
      makeElement("h3", { text: "Change through each shock" }),
      dataTable([{ key: "fund", label: "Investment" }, ...covered.map((crisis) => ({ key: crisis.name, label: crisis.name, format: (value) => (Number.isFinite(value) ? signedPercent(value, 1) : "Not held then") }))],
        [...(referenceRow ? [referenceRow] : []), ...(hasMix ? [mixRow] : []), ...rows]),
      makeElement("h3", { text: "One shock in detail" }),
      makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Shock" }), shockPicker]),
      shockBox,
      makeElement("h3", { text: "How far below its previous high, every month" }),
      makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Investment" }), fundPicker]),
      fallBox,
      noteBox("How to read this", [
        "Each change runs from the month end before a shock to the month end at its low, in pounds with dividends included. Daily moves inside those months were larger than these figures show.",
        "Against world shares is the investment's change minus the MSCI World's over the same months, in percentage points.",
        "Back to pre-shock level counts the month ends after the shock until the price was at or above where it started. Not yet back means it has not returned to that level by the latest month end.",
        "Figures are in pounds, so investments holding overseas shares include currency moves; the pound fell sharply in March 2020, for example.",
        "The dates are this site's choice; other providers date the same events differently. The 2008 financial crisis is not shown because the saved prices start in 2016. Your Portfolio's figure holds its current mix through each shock, without rebalancing.",
        "Past performance is not a reliable indicator of future results, and a past shock does not show how an investment will behave in the next one.",
      ], "Source: Yahoo month-end prices in pounds, dividends included; MSCI World from iShares Core MSCI World (SWDA)."),
    ],
  });
}

/* Fund research note: the measured facts for one fund on one page, with space for your own notes under the three
   headings fund researchers use: people, process and parent (the firm behind the fund). Notes stay in this browser. */
const NOTE_STORE = "fund-overlap-notes";
const NOTE_FIELDS = [
  ["people", "People", "Who runs it, for how long, and has the team changed?"],
  ["process", "Process", "How do they pick investments, and do the numbers above match that story?"],
  ["parent", "Parent", "The firm behind it: its focus, fees across its range and how it treats investors."],
  ["view", "Your view", "Your own summary, in your words."],
];
function loadNotes() { try { return JSON.parse(localStorage.getItem(NOTE_STORE) || "{}"); } catch { return {}; } }
function saveNotes(notes) { try { localStorage.setItem(NOTE_STORE, JSON.stringify(notes)); } catch { /* a convenience */ } }

let noteFund = null, notePicked = false;
function reportResearchNote() {
  const meta = { id: "research-note", section: "Fund research note", title: "One page on one fund" };
  const funds = includedFunds().filter((fund) => !isCompany(fund) && analysis.prices[fund]);
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Add a fund, ETF or investment trust to write a research note on it.");
  if (!funds.includes(noteFund) || (!notePicked && activeFundsWithBenchmarks()[0])) noteFund = (notePicked && funds.includes(noteFund) ? noteFund : activeFundsWithBenchmarks()[0]) || funds[0];
  const fund = noteFund, settingsFor = analysis.fundSettings[fund] || {};
  const benchmark = settingsFor.benchmark || "";
  const benchName = /_BENCHMARK$/.test(benchmark) ? "its benchmark" : benchmark;   // example data uses internal names
  const tracked = TRACKED_INDEX[fund];
  const facts = [];
  facts.push(["Type", tracked ? `Tracker of the ${tracked}` : benchmark ? `Active, measured against ${benchName}` : "No benchmark set"]);
  if (settingsFor.ocf) facts.push(["Yearly fee", percent(settingsFor.ocf, 2)]);
  const trackerFee = BENCHMARK_TRACKER_FEES[benchmark]?.[0];
  if (Number.isFinite(trackerFee) && settingsFor.ocf) facts.push(["Fee above a tracker of its index", percent(settingsFor.ocf - trackerFee, 2)]);
  if (benchmark && analysis.prices[benchmark]) {
    const { months, returns } = monthlyReturns([fund, benchmark]);
    for (const years of [3, 5]) {
      if (months.length >= years * 12) {
        const n = years * 12;
        facts.push([`Return a year, last ${years} years`, `${signedPercent(annualisedReturn(returns[fund].slice(-n)), 1)}, against ${signedPercent(annualisedReturn(returns[benchmark].slice(-n)), 1)} for ${benchName}`]);
      }
    }
  } else {
    const { months, returns } = monthlyReturns([fund]);
    if (months.length >= 36) facts.push(["Return a year, last 3 years", signedPercent(annualisedReturn(returns[fund].slice(-36)), 1)]);
  }
  const closet = analysis.kpi.closet?.find((row) => row.fund === fund);
  if (closet) facts.push(["Tracking error", percent(closet.trackingError, 1)]);
  const share = analysis.kpi.activeShare?.find((row) => row.fund === fund);
  if (share) facts.push(["Active share", `between ${percent(share.activeShareLeast, 0)} and ${percent(share.activeShare, 0)}`]);
  const style = analysis.kpi.style?.find((row) => row.fund === fund);
  if (style) facts.push(["Behaved most like", `${style.main} (explains ${percent(style.rSquared, 0)})`]);
  const { months: allMonths, returns: own } = monthlyReturns([fund]);
  if (allMonths.length >= 12) {
    const fall = fallAndRecovery(own[fund], allMonths);
    facts.push(["Worst fall", `${signedPercent(fall.worst, 0)}, ${fall.recoveryMonths === null ? "not yet recovered" : `recovered in ${fall.recoveryMonths} months`}`]);
  }
  const pair = analysis.overlapPairs?.filter((item) => item.a === fund || item.b === fund).sort((a, b) => b.overlap - a.overlap)[0];
  if (pair && pair.overlap > 0) facts.push(["Most overlap with", `${pair.a === fund ? pair.b : pair.a}, ${percent(pair.overlap, 0)} in common`]);
  const crises = analysis.kpi.crises;
  if (crises) for (const crisis of crises.covered) { const row = crises.rows.find((item) => item.fund === fund); if (row && Number.isFinite(row[crisis.name])) facts.push([crisis.name, signedPercent(row[crisis.name], 0)]); }

  const notes = loadNotes(), mine = notes[fund] || {};
  const picker = makeElement("select", { "aria-label": "Fund for the research note" }, funds.map((key) => makeElement("option", { value: key, text: labelOf(key) === key ? key : `${key}, ${labelOf(key)}` })));
  picker.value = fund;
  picker.addEventListener("change", () => { noteFund = picker.value; notePicked = true; runAnalysis(); showQuestion("research-note"); });
  const fields = NOTE_FIELDS.map(([key, label, hint]) => {
    const area = makeElement("textarea", { className: "note-field", rows: "3", placeholder: hint, "aria-label": `${label} notes for ${fund}` });
    area.value = mine[key] || "";
    area.addEventListener("input", () => { const all = loadNotes(); all[fund] = { ...(all[fund] || {}), [key]: area.value }; saveNotes(all); });
    return makeElement("label", { className: "note-row" }, [makeElement("span", { className: "note-label", text: label }), area]);
  });
  const copy = makeElement("button", { type: "button", className: "btn", text: "Copy the note as text" });
  copy.addEventListener("click", async () => {
    const saved = loadNotes()[fund] || {};
    const text = [`Fund research note: ${labelOf(fund)} (${fund})`, "", ...facts.map(([label, value]) => `${label}: ${value}`), "",
      ...NOTE_FIELDS.map(([key, label]) => `${label}: ${saved[key] || ""}`), "", "Figures from Fund Overlap, for education only; not financial advice."].join("\n");
    try { await navigator.clipboard.writeText(text); pageStatus("ok", "Research note copied.", 3000); } catch { pageStatus("error", "Your browser blocked copying. Select the text and copy it instead.", 5000); }
  });
  return finding({
    ...meta,
    intro: "The measured facts for one fund on one page, with space for your own notes under the headings fund researchers use. Your notes stay in this browser.",
    figure: [
      makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Fund" }), picker]),
      makeElement("h3", { text: `The numbers for ${labelOf(fund)}` }),
      makeElement("dl", { className: "note-facts" }, facts.map(([label, value]) => makeElement("div", {}, [makeElement("dt", { text: label }), makeElement("dd", { text: value })]))),
      makeElement("h3", { text: "Your notes" }),
      makeElement("div", { className: "note-fields" }, fields),
      makeElement("div", { className: "waiting-actions" }, [copy]),
      noteBox("How to use this", [
        "The numbers come from the other sections, for the same fund and dates.",
        "People, process and parent are the three headings fund research teams use to judge a manager. Writing a few lines under each is the core of a fund review.",
        "Your notes are saved in this browser only; nothing is sent anywhere.",
      ]),
    ],
  });
}

/* Return patterns: three plain counts from month-end prices. The range of returns over every 1, 3 and 5 year window,
   how often months rose and by how much, and the worst months. Nothing is modelled; every figure is a real past result. */
const PATTERN_WINDOWS = [1, 3, 5];
let patternFund = null;
function patternStats(fund) {
  const { months, returns } = monthlyReturns([fund]);
  const r = returns[fund], n = r.length;
  const windows = PATTERN_WINDOWS.map((years) => {
    const size = years * 12;
    if (n < size * 2) return { years, size, available: false };   // fewer than twice the window: too few distinct periods
    const results = [];
    for (let end = size; end <= n; end++) results.push(annualisedReturn(r.slice(end - size, end)));
    const sorted = [...results].sort((a, b) => a - b);
    return { years, size, available: true, count: results.length, low: sorted[0], median: sorted[Math.floor(sorted.length / 2)], high: sorted.at(-1),
      belowZero: results.filter((value) => value < 0).length / results.length };
  });
  const ups = r.filter((value) => value > 0), downs = r.filter((value) => value < 0);
  const ranked = r.map((value, i) => ({ month: months[i], value })).sort((a, b) => a.value - b.value);
  const tailCount = Math.ceil(n * 0.05);
  return { months: n, windows, upShare: ups.length / n, avgUp: ups.length ? mean(ups) : NaN, avgDown: downs.length ? mean(downs) : NaN,
    worst: ranked.slice(0, 3), tail: n >= 60 ? { count: tailCount, value: ranked[tailCount - 1].value } : null, firstMonth: months[0] };
}
function benchmarkCounts(fund) {
  const benchmark = analysis.fundSettings[fund]?.benchmark;
  if (!benchmark || !analysis.prices[benchmark]) return null;
  const { returns } = monthlyReturns([fund, benchmark]);
  const gaps = returns[fund].map((value, i) => value - returns[benchmark][i]);
  if (gaps.length < 24) return null;
  const ahead = gaps.filter((gap) => gap > 0), behind = gaps.filter((gap) => gap < 0);
  return { benchmark, months: gaps.length, aheadShare: ahead.length / gaps.length, avgLead: ahead.length ? mean(ahead) : NaN, avgLag: behind.length ? mean(behind) : NaN };
}
function reportReturnPatterns() {
  const meta = { id: "patterns", section: "Return patterns", title: "What range of results has each investment given?" };
  const funds = includedFunds().filter((fund) => analysis.prices[fund] && analysis.prices[fund].size >= 25);
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Needs at least 2 years of month-end prices for an investment.");
  const stats = Object.fromEntries(funds.map((fund) => [fund, patternStats(fund)]));
  if (!funds.includes(patternFund)) patternFund = funds[0];
  const three = (fund) => stats[fund].windows.find((window) => window.years === 3);
  const summary = funds.map((fund) => ({ fund, months: stats[fund].months, low3: three(fund).available ? three(fund).low : NaN, median3: three(fund).available ? three(fund).median : NaN,
    high3: three(fund).available ? three(fund).high : NaN, upShare: stats[fund].upShare, worst: stats[fund].worst[0]?.value }));
  const pct = (value, digits = 1) => (Number.isFinite(value) ? signedPercent(value, digits) : "–");

  const picker = makeElement("select", { "aria-label": "Investment to look at in detail" }, funds.map((fund) => makeElement("option", { value: fund, text: fund })));
  picker.value = patternFund;
  const box = makeElement("div");
  const draw = () => {
    const s = stats[patternFund], bench = benchmarkCounts(patternFund);
    const missing = s.windows.filter((window) => !window.available);
    box.replaceChildren(
      makeElement("p", { className: "section-intro", text: `${s.months} monthly results for ${patternFund}, from ${monthLabel(s.firstMonth)}.` }),
      makeElement("h3", { text: "Return a year over every period of each length" }),
      dataTable([{ key: "label", label: "Period" }, { key: "count", label: "Periods", format: (value) => String(value) }, { key: "low", label: "Lowest", format: pct },
        { key: "median", label: "Middle", format: pct }, { key: "high", label: "Highest", format: pct }, { key: "belowZero", label: "Ended below 0%", format: (value) => percent(value, 0) }],
        s.windows.filter((window) => window.available).map((window) => ({ ...window, label: `${window.years} year${window.years > 1 ? "s" : ""}` }))),
      missing.length ? makeElement("p", { className: "caption", text: `${missing.map((window) => `${window.years} year`).join(" and ")} periods need at least ${missing[0].years * 2} years of prices, so they are not shown for ${patternFund}.` }) : "",
      makeElement("h3", { text: "Rising and falling months" }),
      dataTable([{ key: "label", label: "" }, { key: "value", label: "Figure" }], [
        { label: "Months that rose", value: percent(s.upShare, 0) },
        { label: "Average rising month", value: pct(s.avgUp) },
        { label: "Average falling month", value: pct(s.avgDown) },
        ...(bench ? [{ label: `Months ahead of ${bench.benchmark}`, value: percent(bench.aheadShare, 0) },
          { label: "Average lead in those months", value: `${fixed(bench.avgLead * 100, 1)} pts` },
          { label: "Average lag in the other months", value: `${fixed(bench.avgLag * 100, 1)} pts` }] : []),
      ]),
      makeElement("h3", { text: "Worst months" }),
      dataTable([{ key: "month", label: "Month" }, { key: "value", label: "Change", format: pct }], s.worst.map((item) => ({ month: monthLabel(item.month), value: item.value }))),
      s.tail ? makeElement("p", { className: "section-intro", text: `In ${s.tail.count} of its ${s.months} months, about 1 month in 20, ${patternFund} fell by ${percent(-s.tail.value, 1)} or more.` }) : makeElement("p", { className: "caption", text: "The 1 month in 20 figure needs at least 60 months of prices, so it is not shown." }),
    );
  };
  picker.addEventListener("change", () => { patternFund = picker.value; draw(); });
  draw();
  const shown = summary.filter((row) => Number.isFinite(row.low3)).slice(0, 3);
  return finding({
    ...meta,
    madeBy: "src/drawdowns.py",
    intro: "Counts what actually happened in every past period: the range of returns over 1, 3 and 5 year holding periods, how often months rose, and the worst months.",
    headline: shown.length ? [`Across every 3 year period, the return a year ranged from ${shown.map((row, i) => `${pct(row.low3)} to ${pct(row.high3)} for ${row.fund} (middle ${pct(row.median3)})${i < shown.length - 2 ? ", " : i === shown.length - 2 ? " and " : ""}`).join("")}.`]
      : ["The investments here have fewer than 6 years of prices, so 3 year ranges are not shown."],
    figure: [
      makeElement("h3", { text: "Every investment at a glance" }),
      dataTable([{ key: "fund", label: "Investment" }, { key: "low3", label: "3 yr lowest / yr", format: pct }, { key: "median3", label: "3 yr middle / yr", format: pct },
        { key: "high3", label: "3 yr highest / yr", format: pct }, { key: "upShare", label: "Months that rose", format: (value) => percent(value, 0) },
        { key: "worst", label: "Worst month", format: pct }, { key: "months", label: "Months", format: (value) => String(value) }], summary),
      makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Look at" }), picker]),
      box,
      noteBox("How to read this", [
        "Every period starts at a different month end, so the 3 year periods are all the 36 month stretches in the price history, each one month after the last. They overlap, so they are not separate results.",
        "Return a year is the yearly rate over each period, in pounds with dividends included. Ended below 0% is the share of periods that finished lower than they started.",
        "A period length is shown only when the price history is at least twice as long, so there are enough different periods to compare.",
        "Months ahead of the benchmark counts months only. The average lead and lag sit next to it because a fund can be ahead in most months by a little and behind in a few by a lot.",
        "The 1 month in 20 figure is the fall reached or passed in the worst 5% of past months. It describes the past, not the chance of a fall in any future month.",
        "Past performance is not a reliable indicator of future results.",
      ], "Source: Yahoo month-end prices in pounds, dividends included."),
    ],
  });
}
