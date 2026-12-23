/* Manager checks: four more ways to judge an active fund, each from prices alone.
   1. Factor check: is the extra return skill, or a lean towards cheap factors (value, quality, momentum, size)?
   2. Closet tracker check: does an active fund charge an active fee while moving like its index?
   3. Manager consistency: calendar years ahead, the worst fall and how long it took to recover.
   4. All-in yearly cost: the fund's fee plus platform, dealing and spread costs, for your Portfolio. */

// Factor trackers: iShares Edge MSCI World factor ETFs, against the MSCI World itself (SWDA).
// Keep in step with PEER_SYMBOLS in build_explorer.py, which saves their prices with the page.
const FACTORS = [
  { key: "value", name: "Value", symbol: "IWFV.L", note: "cheap companies, by price to earnings, sales and cash flow" },
  { key: "quality", name: "Quality", symbol: "IWFQ.L", note: "profitable companies with steady earnings and little debt" },
  { key: "momentum", name: "Momentum", symbol: "IWFM.L", note: "companies whose shares have risen most over the last year" },
  { key: "size", name: "Size", symbol: "IWFS.L", note: "smaller companies, weighted more equally" },
];
const FACTOR_MARKET = "SWDA.L";   // iShares Core MSCI World

// Ordinary least squares with an intercept: y = a + b1 x1 + ... ; returns coefficients, their standard errors and R squared.
function regression(y, columns) {
  const rows = y.length, k = columns.length + 1;
  const x = y.map((_, i) => [1, ...columns.map((column) => column[i])]);
  const xtx = Array.from({ length: k }, (_, a) => Array.from({ length: k }, (_, b) => x.reduce((sum, row) => sum + row[a] * row[b], 0)));
  const xty = Array.from({ length: k }, (_, a) => x.reduce((sum, row, i) => sum + row[a] * y[i], 0));
  const inverse = invertMatrix(xtx);
  if (!inverse) return null;
  const coefficients = inverse.map((row) => row.reduce((sum, value, j) => sum + value * xty[j], 0));
  const fitted = x.map((row) => row.reduce((sum, value, j) => sum + value * coefficients[j], 0));
  const residuals = y.map((value, i) => value - fitted[i]);
  const residualVariance = residuals.reduce((sum, value) => sum + value * value, 0) / (rows - k);
  const yMean = mean(y);
  const total = y.reduce((sum, value) => sum + (value - yMean) ** 2, 0);
  return { coefficients, errors: inverse.map((row, i) => Math.sqrt(residualVariance * row[i])),
    rSquared: 1 - residuals.reduce((sum, value) => sum + value * value, 0) / total };
}

// Gauss-Jordan inverse of a small square matrix; null if it cannot be inverted.
function invertMatrix(matrix) {
  const size = matrix.length;
  const work = matrix.map((row, i) => [...row, ...Array.from({ length: size }, (_, j) => (i === j ? 1 : 0))]);
  for (let column = 0; column < size; column++) {
    let pivot = column;
    for (let row = column + 1; row < size; row++) if (Math.abs(work[row][column]) > Math.abs(work[pivot][column])) pivot = row;
    if (Math.abs(work[pivot][column]) < 1e-12) return null;
    [work[column], work[pivot]] = [work[pivot], work[column]];
    const scale = work[column][column];
    for (let j = 0; j < 2 * size; j++) work[column][j] /= scale;
    for (let row = 0; row < size; row++) {
      if (row === column) continue;
      const factor = work[row][column];
      for (let j = 0; j < 2 * size; j++) work[row][j] -= factor * work[column][j];
    }
  }
  return work.map((row) => row.slice(size));
}

// Monthly returns for several price maps over the months they all cover.
function alignedReturns(priceMaps) {
  const months = [...priceMaps[0].keys()].filter((month) => priceMaps.every((prices) => prices.has(month))).sort();
  const series = priceMaps.map(() => []);
  for (let i = 1; i < months.length; i++) priceMaps.forEach((prices, j) => series[j].push(prices.get(months[i]) / prices.get(months[i - 1]) - 1));
  return { months: months.slice(1), series };
}

function activeFundsWithBenchmarks() {
  return includedFunds().filter((fund) => analysis.fundSettings[fund]?.benchmark && analysis.prices[fund] && analysis.prices[analysis.fundSettings[fund].benchmark]);
}

function reportFactors() {
  const meta = { id: "factors", section: "Factor check", title: "Is the extra return skill, or a lean towards cheap factors?" };
  const active = activeFundsWithBenchmarks();
  if (!active.length) return noActiveFund(meta, "This section asks how much of each active fund's return comes from leaning towards value, quality, momentum or smaller companies, which cheap factor trackers also offer, and what is left over as skill.");
  const market = peerPrices(analysis.peerSeries?.[FACTOR_MARKET]);
  const factorPrices = FACTORS.map((factor) => peerPrices(analysis.peerSeries?.[factor.symbol]));
  if (market.size < 14 || factorPrices.some((prices) => prices.size < 14)) return notEnough(meta.id, meta.section, meta.title, "Loading 10 years of prices from Yahoo Finance for the four factor trackers. This takes a few seconds.");
  const rows = [];
  for (const fund of active) {
    const { months, series } = alignedReturns([analysis.prices[fund], market, ...factorPrices]);
    if (months.length < 36) continue;
    const [fundReturns, marketReturns, ...factorReturns] = series;
    // Each factor enters as its lead over the market, so the market's own move is counted once.
    const fit = regression(fundReturns, [marketReturns, ...factorReturns.map((returns) => returns.map((value, i) => value - marketReturns[i]))]);
    if (!fit) continue;
    const [alpha, beta, ...tilts] = fit.coefficients;
    rows.push({ fund, alpha: alpha * 12, alphaT: alpha / fit.errors[0], beta, rSquared: fit.rSquared, years: months.length / 12,
      ...Object.fromEntries(FACTORS.map((factor, i) => [factor.key, tilts[i]])), tiltT: Object.fromEntries(FACTORS.map((factor, i) => [factor.key, tilts[i] / fit.errors[i + 2]])) });
  }
  analysis.kpi.factors = rows;
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "Needs at least 3 years of prices that each active fund shares with the factor trackers.");
  const strongest = (row) => FACTORS.filter((factor) => Math.abs(row.tiltT[factor.key]) >= 2).map((factor) => `${row[factor.key] > 0 ? "towards" : "away from"} ${factor.name.toLowerCase()}`);
  const sentence = (row) => {
    const leans = strongest(row);
    return `${row.fund}: ${leans.length ? `leans ${leans.join(" and ")}` : "no clear factor lean"}; alpha after factors ${signedPercent(row.alpha, 1)} a year (t ${fixed(row.alphaT)}).`;
  };
  const skilled = rows.filter((row) => row.alphaT >= 2);
  return finding({
    ...meta,
    headline: [skilled.length ? `${skilled.map((row) => row.fund).join(" and ")} kept a lead steady enough to rule out luck after allowing for factors. ` : "No active fund kept a lead steady enough to rule out luck once factor leans are allowed for. ",
      ...rows.map((row) => `${sentence(row)} `)],
    figure: [
      makeElement("h3", { text: "What each active fund's monthly returns are made of" }),
      dataTable([{ key: "fund", label: "Fund" }, { key: "alpha", label: "Alpha / yr", format: (value) => signedPercent(value, 1) }, { key: "alphaT", label: "Alpha t stat", format: fixed },
        { key: "beta", label: "Market beta", format: fixed }, ...FACTORS.map((factor) => ({ key: factor.key, label: factor.name, format: fixed })),
        { key: "rSquared", label: "R²", format: fixed }, { key: "years", label: "Years", format: (value) => fixed(value, 1) }], rows),
      noteBox("How to read this", [
        "Each fund's monthly return is split into the world market (MSCI World), four factor leans and what is left: alpha.",
        ...FACTORS.map((factor) => `${factor.name}: ${factor.note}. A positive number means the fund leaned towards it, negative away from it.`),
        "Part of a fund's return can come from leaning towards factors that cheap trackers also offer. Alpha is the return left after those leans, and its t statistic measures whether it could be luck (2 or more: unlikely).",
        "R² is the share of the fund's monthly ups and downs the market and the factors explain.",
      ], "Factor trackers: iShares Edge MSCI World Value, Quality, Momentum and Size factor ETFs (IWFV, IWFQ, IWFM, IWFS), against iShares Core MSCI World (SWDA). Prices from Yahoo, dividends included."),
    ],
  });
}

// Cremers and Petajisto (2009) call a fund with tracking error under 4% a year and low active share a closet indexer.
// Active share needs every holding, which is not published for free, so this check uses the return side only.
const CLOSET_TRACKING_ERROR = 0.04;

function reportClosetTrackers() {
  const meta = { id: "closet", section: "Closet tracker check", title: "Does any active fund charge an active fee but move like its index?" };
  const active = activeFundsWithBenchmarks();
  if (!active.length) return noActiveFund(meta, "This section checks whether an active fund strays far enough from its index to be worth an active fee, or moves so closely with it that a tracker would do the same job for less.");
  const rows = [];
  for (const fund of active) {
    const benchmark = analysis.fundSettings[fund].benchmark;
    const { months, returns } = monthlyReturns([fund, benchmark]);
    if (months.length < 36) continue;
    const gap = returns[fund].map((value, i) => value - returns[benchmark][i]);
    const trackingError = standardDeviation(gap) * Math.sqrt(12);
    const rSquared = correlation(returns[fund], returns[benchmark]) ** 2;
    const fee = analysis.fundSettings[fund].ocf, trackerFee = BENCHMARK_TRACKER_FEES[benchmark]?.[0];
    rows.push({ fund, benchmark, trackingError, rSquared, fee, extraFee: Number.isFinite(trackerFee) && fee ? fee - trackerFee : NaN,
      verdict: trackingError < CLOSET_TRACKING_ERROR ? "Moves like its index" : trackingError < 0.08 ? "Moderately active" : "Clearly active" });
  }
  analysis.kpi.closet = rows;
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "Needs at least 3 years of prices for an active fund and its benchmark.");
  const closet = rows.filter((row) => row.trackingError < CLOSET_TRACKING_ERROR);
  return finding({
    ...meta,
    headline: [closet.length ? `${closet.map((row) => row.fund).join(" and ")} strayed less than ${percent(CLOSET_TRACKING_ERROR, 0)} a year from ${closet.length > 1 ? "their indexes" : "its index"}: close to a tracker, at an active fee. `
      : `Every active fund here strays at least ${percent(CLOSET_TRACKING_ERROR, 0)} a year from its index, so none is a closet tracker on this test. `,
      rows.length > 1 ? "" : `${rows[0].fund}'s tracking error is `, rows.length > 1 ? "" : [percent(rows[0].trackingError, 1)], rows.length > 1 ? "" : "."],
    figure: [
      makeElement("h3", { text: "How far each active fund strays from its index" }),
      dataTable([{ key: "fund", label: "Fund" }, { key: "benchmark", label: "Benchmark" }, { key: "trackingError", label: "Tracking error", format: (value) => percent(value, 1) },
        { key: "rSquared", label: "R² with index", format: fixed }, { key: "fee", label: "Ongoing charge", format: (value) => percent(value, 2) },
        { key: "extraFee", label: "Fee above a tracker", format: (value) => percent(value, 2) }, { key: "verdict", label: "Result" }], rows),
      noteBox("How to read this", [
        "Tracking error is how much a fund's monthly lead or lag on its index varies, as a yearly figure. A tracker's is close to 0%.",
        `Under ${percent(CLOSET_TRACKING_ERROR, 0)} a year, the line Cremers and Petajisto (2009) used, a fund moves so closely with its index that its returns differ little from a tracker's.`,
        "The full test also uses active share (how much of the fund's holdings differ from the index), which needs every holding. Funds publish only their top 10 for free, so this check uses returns alone.",
      ], "Source: Yahoo prices; Cremers, K. and Petajisto, A. (2009), How Active Is Your Fund Manager?, Review of Financial Studies."),
    ],
  });
}

// Months from the start of the worst fall back to the old high, or null if it has not recovered yet.
function fallAndRecovery(returns, months) {
  let value = 1, peak = 1, peakAt = -1, worst = 0, worstPeakAt = -1, worstAt = 0;   // -1: the starting value, before the first month
  const values = returns.map((monthReturn) => (value *= 1 + monthReturn));
  values.forEach((level, i) => {
    if (level > peak) { peak = level; peakAt = i; }
    if (level / peak - 1 < worst) { worst = level / peak - 1; worstPeakAt = peakAt; worstAt = i; }
  });
  const peakLevel = worstPeakAt >= 0 ? values[worstPeakAt] : 1;
  const back = values.findIndex((level, i) => i > worstAt && level >= peakLevel);
  return { worst, from: months[Math.max(worstPeakAt, 0)], to: months[worstAt], recoveryMonths: back > 0 ? back - worstPeakAt : null };
}

function reportConsistency() {
  const meta = { id: "consistency", section: "Manager consistency", title: "How steady was each active fund's lead?" };
  const active = activeFundsWithBenchmarks();
  if (!active.length) return noActiveFund(meta, "This section shows how often each active fund was ahead of its benchmark year by year, its worst fall against the benchmark's, and how long it took to recover.");
  const rows = [];
  for (const fund of active) {
    const benchmark = analysis.fundSettings[fund].benchmark;
    const { months, returns } = monthlyReturns([fund, benchmark]);
    if (months.length < 24) continue;
    const years = new Map();
    months.forEach((month, i) => {
      const year = month.slice(0, 4);
      if (!years.has(year)) years.set(year, { fund: 1, benchmark: 1, months: 0 });
      const entry = years.get(year);
      entry.fund *= 1 + returns[fund][i]; entry.benchmark *= 1 + returns[benchmark][i]; entry.months += 1;
    });
    const fullYears = [...years.entries()].filter(([, entry]) => entry.months === 12).map(([year, entry]) => ({ year, gap: entry.fund - entry.benchmark }));
    const fall = fallAndRecovery(returns[fund], months), benchmarkFall = fallAndRecovery(returns[benchmark], months);
    const best = fullYears.reduce((a, b) => (b.gap > a.gap ? b : a), fullYears[0]), worstYear = fullYears.reduce((a, b) => (b.gap < a.gap ? b : a), fullYears[0]);
    rows.push({ fund, benchmark, yearsAhead: fullYears.filter((entry) => entry.gap > 0).length, fullYears: fullYears.length, best, worstYear,
      fall: fall.worst, benchmarkFall: benchmarkFall.worst, recovery: fall.recoveryMonths, benchmarkRecovery: benchmarkFall.recoveryMonths, calendar: fullYears });
  }
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "Needs at least 2 years of prices for an active fund and its benchmark.");
  const monthsText = (value) => (value === null ? "Not yet" : `${value} months`);
  const yearsShown = [...new Set(rows.flatMap((row) => row.calendar.map((entry) => entry.year)))].sort();
  return finding({
    ...meta,
    headline: rows.map((row) => `${row.fund} was ahead of ${row.benchmark} in ${row.yearsAhead} of ${row.fullYears} calendar years. Its worst fall was ${percent(-row.fall, 0)} against ${percent(-row.benchmarkFall, 0)} for ${row.benchmark}, and it ${row.recovery === null ? "has not yet recovered" : `took ${row.recovery} months to recover`}. `),
    figure: [
      makeElement("h3", { text: "Lead or lag on the benchmark in each calendar year" }),
      dataTable([{ key: "year", label: "Year" }, ...rows.map((row) => ({ key: row.fund, label: row.fund, format: (value) => signedPercent(value, 1) }))],
        yearsShown.map((year) => Object.fromEntries([["year", year], ...rows.map((row) => [row.fund, row.calendar.find((entry) => entry.year === year)?.gap])]))),
      makeElement("h3", { text: "Worst fall and recovery" }),
      dataTable([{ key: "fund", label: "Fund" }, { key: "fall", label: "Worst fall", format: (value) => signedPercent(value, 0) },
        { key: "benchmarkFall", label: "Benchmark's worst", format: (value) => signedPercent(value, 0) }, { key: "recovery", label: "Time to recover", format: monthsText },
        { key: "benchmarkRecovery", label: "Benchmark's time", format: monthsText }, { key: "yearsAhead", label: "Years ahead", format: (value) => String(value) },
        { key: "fullYears", label: "Full years", format: (value) => String(value) }], rows),
      noteBox("How to read this", [
        "Each calendar year compares the fund's return with its benchmark's, both after the fund's fee. Only full years are counted.",
        "Worst fall is the biggest drop from a high point. Time to recover runs from that high point until the fund was back above it.",
        "A fund that is ahead in most years and falls less than its benchmark is steadier than one with the same average lead built on a few big years.",
      ], "Source: Yahoo prices, dividends included."),
    ],
  });
}

/* All-in yearly cost: what holding each investment costs a year on top of, or including, its ongoing charge. */
const COST_ASSUMPTIONS = { platformFee: 0.0025, platformCap: 0, dealing: 5, tradesPerYear: 2, spread: 0.001 };   // example values: change them to your platform's
function costAssumptions() {
  try { return { ...COST_ASSUMPTIONS, ...JSON.parse(localStorage.getItem("fund-overlap-costs") || "{}") }; } catch { return { ...COST_ASSUMPTIONS }; }
}
function saveCostAssumptions(values) { try { localStorage.setItem("fund-overlap-costs", JSON.stringify(values)); } catch { /* remembering is a convenience */ } }
// A unit trust or OEIC is usually bought without a dealing charge or spread; ETFs, trusts and shares trade on the exchange.
function tradesOnExchange(key) { return isCompany(key) || !/^0P/i.test(analysis.watch?.get(key)?.symbol || liveStatus?.tickers?.[key] || key); }

function reportTrueCost(settings) {
  const meta = { id: "true-cost", section: "All-in yearly cost", title: "What does each investment really cost to hold?" };
  const weights = portfolioWeights();
  const members = Object.keys(weights);
  if (!members.length) return notEnough(meta.id, meta.section, meta.title, "Build your Portfolio on the My Portfolio page to see what holding it costs.");
  const costs = costAssumptions();
  const amount = portfolioTotal() || settings.start;
  const rows = members.map((key) => {
    const held = amount * weights[key];
    const fee = isCompany(key) ? 0 : analysis.fundSettings[key]?.ocf || 0;
    const exchange = tradesOnExchange(key);
    const platform = costs.platformCap > 0 && exchange ? Math.min(held * costs.platformFee, costs.platformCap * weights[key]) : held * costs.platformFee;
    const dealing = exchange ? costs.dealing * costs.tradesPerYear : 0;
    const spread = exchange ? held * costs.spread * costs.tradesPerYear : 0;
    const total = held * fee + platform + dealing + spread;
    return { key, held, fee: held * fee, platform, dealing, spread, total, rate: held ? total / held : NaN, feeKnown: isCompany(key) || Boolean(analysis.fundSettings[key]?.ocf) };
  }).sort((rowA, rowB) => rowB.rate - rowA.rate);
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  analysis.kpi.trueCost = { amount, total };
  const tenYears = amount * ((1 + 0.055) ** 10 - (1 + 0.055 - total / amount) ** 10);
  const field = (label, key, step, unit, scale = 1) => {
    const input = makeElement("input", { type: "number", step, min: "0", value: String(+(costs[key] * scale).toFixed(4)) });
    input.addEventListener("change", () => { const value = Number(input.value); if (Number.isFinite(value) && value >= 0) { costs[key] = value / scale; saveCostAssumptions(costs); refresh(); } });
    return makeElement("label", { className: "cost-field" }, [makeElement("span", { text: label }), makeElement("span", { className: "cost-input" }, [input, makeElement("span", { text: unit })])]);
  };
  return finding({
    ...meta,
    headline: [`Holding ${pounds(amount)} in your Portfolio costs about `, [pounds(total)], ` a year (${percent(total / amount, 2)}) with these platform assumptions. Over 10 years at 5.5% a year before costs, that is about ${pounds(tenYears)} less. `,
      `${rows[0].key} is the dearest to hold at ${percent(rows[0].rate, 2)} a year.`],
    figure: [
      makeElement("div", { className: "cost-fields" }, [field("Platform fee", "platformFee", "0.05", "% a year", 100), field("Platform fee cap for ETFs, trusts and shares", "platformCap", "1", "£ a year (0: no cap)"),
        field("Dealing charge", "dealing", "0.5", "£ a trade"), field("Trades a year", "tradesPerYear", "1", "each"), field("Spread", "spread", "0.05", "% a trade", 100)]),
      makeElement("h3", { text: `Yearly cost of each investment in your Portfolio, on ${pounds(amount)}` }),
      dataTable([{ key: "key", label: "Investment" }, { key: "held", label: "Amount held", format: pounds }, { key: "fee", label: "Ongoing charge", format: pounds },
        { key: "platform", label: "Platform", format: pounds }, { key: "dealing", label: "Dealing", format: pounds }, { key: "spread", label: "Spread", format: pounds },
        { key: "total", label: "Total a year", format: pounds }, { key: "rate", label: "As a share", format: (value) => percent(value, 2) }], rows),
      rows.some((row) => !row.feeKnown) ? makeElement("p", { className: "muted", text: `No ongoing charge published for ${rows.filter((row) => !row.feeKnown).map((row) => row.key).join(", ")}, so it counts as nothing here; the all-in cost is higher.` }) : null,
      noteBox("How to read this", [
        "The ongoing charge comes out of the fund's own value. The other costs are charged by the platform you hold it on, and differ between platforms.",
        "Unit trusts and OEICs are usually bought without a dealing charge or spread. ETFs, investment trusts and shares trade on the stock exchange, so each trade costs a dealing charge and the gap between the buying and selling price.",
        "The figures above are example assumptions, not any platform's prices. Type your own platform's charges and the table updates.",
      ]),
    ].filter(Boolean),
  });
}

// The factor trackers' prices load with the peer groups; on this computer they are fetched live first.
const loadPeersBeforeFactors = loadPeers;
loadPeers = async function () {
  const missing = [FACTOR_MARKET, ...FACTORS.map((factor) => factor.symbol)].filter((symbol) => !analysis.peerSeries?.[symbol]);
  const results = await Promise.allSettled(missing.map((symbol) => getJson(`/api/security?symbol=${encodeURIComponent(symbol)}`, { quiet: true })));
  results.forEach((result, i) => { if (result.status === "fulfilled") analysis.peerSeries[missing[i]] = result.value.monthly_gbp; });
  runAnalysis();
  await loadPeersBeforeFactors();
};
