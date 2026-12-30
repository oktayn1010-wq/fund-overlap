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
function reportStyle() {
  const meta = { id: "style", section: "Style analysis", title: "What does each fund actually behave like?" };
  const basis = styleBasisPrices();
  const basisKeys = new Set(basis.map((item) => item.key).filter(Boolean));
  const funds = includedFunds().filter((fund) => !basisKeys.has(fund) && !isCompany(fund) && analysis.prices[fund]);
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Add a fund, ETF or investment trust that is not one of the style trackers to see what it behaves like.");
  if (basis.length < 4) return notEnough(meta.id, meta.section, meta.title, "Loading 10 years of prices for the style trackers from Yahoo Finance. This takes a few seconds.");
  const rows = [], drift = {};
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
    const order = fit.weights.map((value, i) => [value, i]).sort((a, b) => b[0] - a[0]);
    rows.push({ fund, rSquared: fit.rSquared, years: months.length / 12, moved,
      main: order.filter(([value]) => value >= 0.1).map(([value, i]) => `${basis[i].name} ${percent(value, 0)}`).join(", ") || "No style above 10%",
      ...Object.fromEntries(basis.map((item, i) => [item.name, fit.weights[i]])) });
    drift[fund] = path;
  }
  analysis.kpi.style = rows;
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, `Needs at least ${STYLE_WINDOW} months of prices shared with the style trackers.`);
  if (!rows.some((row) => row.fund === styleFund)) styleFund = (rows.find((row) => activeFundsWithBenchmarks().includes(row.fund)) || rows[0]).fund;
  const picker = makeElement("select", { "aria-label": "Fund whose style drift to show" }, rows.map((row) => makeElement("option", { value: row.fund, text: row.fund })));
  picker.value = styleFund;
  const chartBox = makeElement("div");
  const drawDrift = () => {
    const path = drift[styleFund] || [];
    const shown = basis.map((item, i) => ({ item, i })).filter(({ i }) => path.some((point) => point.weights[i] >= 0.1));
    chartBox.replaceChildren(
      legend(shown.map(({ item }, n) => ({ name: item.name, colour: SERIES_COLOURS[n % SERIES_COLOURS.length] }))),
      lineChart({ series: shown.map(({ item, i }, n) => ({ name: item.name, values: path.map((point) => point.weights[i]), colour: SERIES_COLOURS[n % SERIES_COLOURS.length], width: 2 })),
        xLabels: path.map((point) => monthLabel(point.month)), yFormat: (value) => percent(value, 0), yMin: 0, yMax: 1, tipFormat: (value) => percent(value, 0) }));
  };
  picker.addEventListener("change", () => { styleFund = picker.value; drawDrift(); });
  drawDrift();
  const drifted = rows.filter((row) => row.moved >= 0.25);
  return finding({
    ...meta,
    intro: "Splits each fund's monthly returns into the mix of style trackers that tracks them most closely, then repeats it over rolling 3 year windows to show whether that mix moved.",
    headline: [...rows.slice(0, 3).map((row) => `${row.fund} behaved most like ${row.main}, which explains ${percent(row.rSquared, 0)} of its monthly moves. `),
      drifted.length ? `${drifted.map((row) => row.fund).join(" and ")} shifted by 25 points or more in one style between the first and latest 3 year window.` : "No fund's style mix moved by 25 points or more between the first and latest 3 year window."],
    figure: [
      makeElement("h3", { text: "Style mix over the whole period" }),
      dataTable([{ key: "fund", label: "Fund" }, ...basis.map((item) => ({ key: item.name, label: item.name, format: (value) => percent(value, 0) })),
        { key: "rSquared", label: "Explained", format: (value) => percent(value, 0) }, { key: "years", label: "Years", format: (value) => fixed(value, 1) }], rows),
      makeElement("h3", { text: "How the style mix moved, rolling 3 years" }),
      makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Fund" }), picker]),
      chartBox,
      noteBox("How to read this", [
        "Each row is the mix of style trackers, all at least 0% and adding to 100%, whose combined monthly returns came closest to the fund's (Sharpe, 1992). It describes how the fund behaved, not what it owns.",
        "Explained is the share of the fund's monthly ups and downs that mix reproduces. Under about 70%, the fund did something none of these styles captures.",
        "The chart repeats the fit over each 3 year window. Lines that move a lot mean the fund's behaviour changed, which fund selectors call style drift.",
        "The style trackers are " + basis.map((item) => `${item.name} (${item.note})`).join(", ") + ". Some move together, so neighbouring styles can trade weight with each other from one window to the next.",
      ], "Source: Yahoo prices, dividends included; Sharpe, W. F. (1992), Asset allocation: Management style and performance measurement, Journal of Portfolio Management."),
    ],
  });
}

/* Crisis replay: each investment's change from the month end before a shock to the month end at its low point. */
const CRISES = [
  { name: "2018 sell-off", from: "2018-09", to: "2018-12", note: "Interest rate and trade war fears, late 2018" },
  { name: "Covid crash", from: "2020-01", to: "2020-03", note: "February and March 2020" },
  { name: "2022 bear market", from: "2021-12", to: "2022-09", note: "Inflation and rate rises, January to September 2022" },
  { name: "Gilt crisis", from: "2022-08", to: "2022-10", note: "The mini-budget and pension fund selling, September and October 2022" },
];
function reportCrises() {
  const meta = { id: "crises", section: "Crisis replay", title: "What happened to each investment in past market shocks?" };
  const funds = includedFunds().filter((fund) => analysis.prices[fund]);
  const covered = CRISES.filter((crisis) => funds.some((fund) => analysis.prices[fund].has(crisis.from) && analysis.prices[fund].has(crisis.to)));
  if (!covered.length) return notEnough(meta.id, meta.section, meta.title, "Needs prices that reach back to at least 2018.");
  const change = (fund, crisis) => { const prices = analysis.prices[fund]; return prices.has(crisis.from) && prices.has(crisis.to) ? prices.get(crisis.to) / prices.get(crisis.from) - 1 : NaN; };
  const rows = funds.map((fund) => Object.fromEntries([["fund", fund], ...covered.map((crisis) => [crisis.name, change(fund, crisis)])]));
  const weights = typeof sectionWeights === "function" ? sectionWeights() : {};
  const mixRow = { fund: typeof usingStandIn === "function" && usingStandIn() ? "Your Portfolio (stand-in mix)" : "Your Portfolio" };
  for (const crisis of covered) {
    const parts = Object.entries(weights).map(([fund, weight]) => [weight, change(fund, crisis)]).filter(([, value]) => Number.isFinite(value));
    const total = parts.reduce((sum, [weight]) => sum + weight, 0);
    mixRow[crisis.name] = total ? parts.reduce((sum, [weight, value]) => sum + weight * value, 0) / total : NaN;
  }
  const hasMix = Object.keys(weights).length > 0;
  const worst = covered.map((crisis) => rows.filter((row) => Number.isFinite(row[crisis.name])).reduce((a, b) => (b[crisis.name] < a[crisis.name] ? b : a), rows[0]));
  analysis.kpi.crises = { covered, rows };
  return finding({
    ...meta,
    intro: "Replays the market shocks the price history covers: each investment's change from the month end before the shock to the month end at its low.",
    stats: hasMix ? covered.map((crisis) => ({ label: `Portfolio, ${crisis.name}`, value: signedPercent(mixRow[crisis.name], 0) })) : null,
    headline: covered.map((crisis, i) => `${crisis.name}: ${worst[i].fund} fell most, ${signedPercent(worst[i][crisis.name], 0)}${hasMix && Number.isFinite(mixRow[crisis.name]) ? `; ${mixRow.fund.startsWith("Your Portfolio (") ? "the even mix of what you added" : "your Portfolio"} ${signedPercent(mixRow[crisis.name], 0)}` : ""}. `),
    figure: [
      makeElement("h3", { text: "Change through each shock, month end to month end" }),
      dataTable([{ key: "fund", label: "Investment" }, ...covered.map((crisis) => ({ key: crisis.name, label: crisis.name, format: (value) => (Number.isFinite(value) ? signedPercent(value, 1) : "Not held then") }))],
        hasMix ? [mixRow, ...rows] : rows),
      noteBox("How to read this", [
        ...covered.map((crisis) => `${crisis.name}: ${crisis.note}, measured from the end of ${monthLabel(crisis.from)} to the end of ${monthLabel(crisis.to)}.`),
        "Prices are month ends in pounds, so a fall and rebound inside one month is smoothed out: the worst day was lower than these figures.",
        "Your Portfolio's figure holds its current mix through each shock, without rebalancing. The 2008 financial crisis is not shown because the saved prices start later.",
        "A shock that has happened tells you how an investment behaved then; the next one can differ.",
      ], "Source: Yahoo month-end prices in pounds, dividends included."),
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
