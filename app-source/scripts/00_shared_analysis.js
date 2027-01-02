/* Shared analysis code: the maths (returns, volatility, correlation, overlap, simulations), the chart helpers
   and the findings sections. Every other script in this folder builds on it. */

// An error nothing else caught would leave the page half-working with no sign of it. Say so once, with a way out;
// saved choices survive a reload. Errors with no details come from other sites' scripts (extensions) and are skipped.
function showPageFailure() {
  if (document.getElementById("page-failure")) return;
  const reload = makeElement("button", { type: "button", className: "btn", text: "Reload the page" });
  reload.addEventListener("click", () => location.reload());
  document.body.append(makeElement("div", { id: "page-failure", className: "page-failure", role: "alert" }, [makeElement("span", { className: "status-mark", "aria-hidden": "true" }),
    makeElement("span", { text: "Something on this page stopped working. Reloading starts it again, and your choices are kept." }), reload]));
}
window.addEventListener("error", (event) => { if (event.error) showPageFailure(); });
window.addEventListener("unhandledrejection", showPageFailure);

// A section whose code failed. Trying again would fail the same way, so it says what happened and logs the
// details for whoever fixes it.
function brokenSection(error) {
  console.error(error);
  return makeElement("p", { className: "data-warning", text: "This section could not be shown because of a fault in the site. The other sections are unaffected." });
}

/* ---------- Run analysis: the same maths as the Python project, in the browser ---------- */

const MONTHS_PER_YEAR = 12;
const PERCENTILES = [5, 50, 95];
const PORTFOLIO_NAMES = ["Cautious", "Balanced", "Growth"];

const analysis = {
  source: "example",        // "example" or "files"
  holdings: {},             // fund -> [{isin, name, weight, sector, country}]
  prices: {},               // name -> Map("YYYY-MM" -> price)
  fundSettings: {},         // name -> {ocf, expected, benchmark}
  portfolios: {},           // portfolio -> {fund: weight}
  warnings: [],
};

/* Small helpers */

function makeElement(tag, attributes = {}, children = []) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attributes)) {
    if (key === "text") element.textContent = value;
    else if (key === "className") element.className = value;
    else element.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child !== null && child !== undefined) element.append(child);
  }
  return element;
}
const percent = (value, digits = 1) => Number.isFinite(value) ? `${(value * 100).toFixed(digits).replace("-", "−")}%` : "–";   // a real minus sign
const pounds = (value) => Number.isFinite(value) ? "£" + Math.round(value).toLocaleString("en-GB") : "–";
const fixed = (value, digits = 2) => Number.isFinite(value) ? value.toFixed(digits).replace("-", "−") : "–";   // a real minus sign

function mean(values) { return values.reduce((sum, value) => sum + value, 0) / values.length; }
function covariance(seriesA, seriesB) {
  const meanA = mean(seriesA), meanB = mean(seriesB);
  let total = 0;
  for (let i = 0; i < seriesA.length; i++) total += (seriesA[i] - meanA) * (seriesB[i] - meanB);
  return total / (seriesA.length - 1);   // same as pandas: divide by n - 1
}
function standardDeviation(values) { return Math.sqrt(covariance(values, values)); }
function correlation(seriesA, seriesB) { return covariance(seriesA, seriesB) / (standardDeviation(seriesA) * standardDeviation(seriesB)); }

// Seeded random numbers, so the same seed always gives the same simulation.
function seededRandom(seed) {
  let state = seed >>> 0;
  return function () {
    state = (state + 0x6D2B79F5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
function normalGenerator(random) {
  let spare = null;
  return function () {
    if (spare !== null) { const value = spare; spare = null; return value; }
    let uniformA = 0;
    while (uniformA === 0) uniformA = random();
    const uniformB = random();
    const radius = Math.sqrt(-2 * Math.log(uniformA));
    spare = radius * Math.sin(2 * Math.PI * uniformB);
    return radius * Math.cos(2 * Math.PI * uniformB);
  };
}

/* Reading CSV files */

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inQuotes) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (char === '"') inQuotes = false;
      else field += char;
    } else if (char === '"') inQuotes = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((cell) => cell.trim() !== "")) rows.push(row);
      row = [];
    } else field += char;
  }
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) rows.push(row);
  if (rows.length === 0) return [];

  const headers = rows[0].map((header) => header.replace(/^﻿/, "").trim().toLowerCase());
  return rows.slice(1).map((cells) => Object.fromEntries(headers.map((header, i) => [header, (cells[i] ?? "").trim()])));
}

function nameFromFile(fileName, prefix) {
  let name = fileName.replace(/\.csv$/i, "");
  if (prefix && name.toLowerCase().startsWith(prefix)) name = name.slice(prefix.length);
  return name.toUpperCase();
}

function readHoldings(fileName, text) {
  const fund = nameFromFile(fileName, "holdings_");
  const rows = parseCsv(text);
  const missing = ["isin", "name", "weight"].filter((column) => rows.length && !(column in rows[0]));
  if (!rows.length || missing.length) {
    analysis.warnings.push(`${fileName}: needs columns isin, name, weight (missing: ${missing.join(", ") || "all rows"}).`);
    return;
  }
  const holdings = rows
    .map((row) => ({ isin: row.isin, name: row.name, weight: Number(row.weight),
                     sector: row.sector || "Unknown", country: row.country || "Unknown" }))
    .filter((holding) => holding.isin && Number.isFinite(holding.weight));
  const total = holdings.reduce((sum, holding) => sum + holding.weight, 0);
  if (total > 1.5) {
    holdings.forEach((holding) => { holding.weight /= 100; });
    analysis.warnings.push(`${fileName}: weights looked like percentages, so they were divided by 100.`);
  }
  analysis.holdings[fund] = mergeSameIsin(holdings);
}

function mergeSameIsin(holdings) {
  const byIsin = new Map();
  for (const holding of holdings) {
    const existing = byIsin.get(holding.isin);
    if (existing) existing.weight += holding.weight;
    else byIsin.set(holding.isin, { ...holding });
  }
  return [...byIsin.values()].sort((holdingA, holdingB) => holdingB.weight - holdingA.weight);
}

function monthKey(dateText) {
  const isoDate = dateText.match(/^(\d{4})-(\d{1,2})/);
  if (isoDate) return `${isoDate[1]}-${isoDate[2].padStart(2, "0")}`;
  const ukDate = dateText.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);   // dd/mm/yyyy
  if (ukDate) return `${ukDate[3]}-${ukDate[2].padStart(2, "0")}`;
  return null;
}

function readPrices(fileName, text) {
  const name = nameFromFile(fileName);
  const rows = parseCsv(text);
  if (!rows.length || !("date" in rows[0]) || !("price" in rows[0])) {
    analysis.warnings.push(`${fileName}: needs columns date, price.`);
    return;
  }
  const prices = new Map();
  for (const row of rows) {
    const key = monthKey(row.date);
    const price = Number(row.price);
    if (key && Number.isFinite(price) && price > 0) prices.set(key, price);   // last row of a month wins
  }
  analysis.prices[name] = new Map([...prices.entries()].sort());
}

/* Prices -> returns */

// Same as pandas: line all the series up by month, take each month's change,
// then keep only months where every series has a return.
function monthlyReturns(names) {
  const allMonths = [...new Set(names.flatMap((name) => [...analysis.prices[name].keys()]))].sort();
  const months = [];
  const returns = Object.fromEntries(names.map((name) => [name, []]));
  for (let i = 1; i < allMonths.length; i++) {
    const changes = names.map((name) => {
      const before = analysis.prices[name].get(allMonths[i - 1]);
      const after = analysis.prices[name].get(allMonths[i]);
      return before && after ? after / before - 1 : NaN;
    });
    if (changes.every(Number.isFinite)) {
      months.push(allMonths[i]);
      names.forEach((name, j) => returns[name].push(changes[j]));
    }
  }
  return { months, returns };
}

function annualisedReturn(monthly) {
  const growth = monthly.reduce((product, monthReturn) => product * (1 + monthReturn), 1);
  return growth ** (MONTHS_PER_YEAR / monthly.length) - 1;
}

function rollingAnnualisedReturn(monthly, window) {
  const result = [];
  for (let end = window; end <= monthly.length; end++) {
    result.push(annualisedReturn(monthly.slice(end - window, end)));
  }
  return result;
}

/* Overlap and exposure */

function calculateOverlap(holdingsA, holdingsB) {
  const weightsB = new Map(holdingsB.map((holding) => [holding.isin, holding.weight]));
  return holdingsA.reduce((sum, holding) => sum + (weightsB.has(holding.isin) ? Math.min(holding.weight, weightsB.get(holding.isin)) : 0), 0);
}

function listSharedHoldings(holdingsA, holdingsB) {
  const weightsB = new Map(holdingsB.map((holding) => [holding.isin, holding.weight]));
  return holdingsA
    .filter((holding) => weightsB.has(holding.isin))
    .map((holding) => ({ name: holding.name, weightA: holding.weight, weightB: weightsB.get(holding.isin),
                   overlap: Math.min(holding.weight, weightsB.get(holding.isin)) }))
    .sort((holdingA, holdingB) => holdingB.overlap - holdingA.overlap);
}

function lookThrough(portfolioWeights) {
  const combined = new Map();
  for (const [fund, fundWeight] of Object.entries(portfolioWeights)) {
    for (const holding of analysis.holdings[fund] || []) {
      const existing = combined.get(holding.isin);
      if (existing) existing.weight += holding.weight * fundWeight;
      else combined.set(holding.isin, { ...holding, weight: holding.weight * fundWeight });
    }
  }
  return [...combined.values()].sort((holdingA, holdingB) => holdingB.weight - holdingA.weight);
}

function exposureBy(holdings, column) {
  const totals = new Map();
  for (const holding of holdings) totals.set(holding[column], (totals.get(holding[column]) || 0) + holding.weight);
  return totals;
}

/* Fees */

function projectValues(startValue, grossReturn, feeRate, years) {
  return Array.from({ length: years + 1 }, (_, year) => startValue * (1 + grossReturn - feeRate) ** year);
}

/* Skill vs luck */

function skillStatistics(fundReturns, benchmarkReturns, window) {
  const active = fundReturns.map((fundReturn, i) => fundReturn - benchmarkReturns[i]);
  const averageActiveReturn = mean(active) * MONTHS_PER_YEAR;
  const trackingError = standardDeviation(active) * Math.sqrt(MONTHS_PER_YEAR);
  const informationRatio = averageActiveReturn / trackingError;
  const years = active.length / MONTHS_PER_YEAR;
  const fundRolling = rollingAnnualisedReturn(fundReturns, window);
  const benchmarkRolling = rollingAnnualisedReturn(benchmarkReturns, window);
  const excess = fundRolling.map((fundRollingReturn, i) => fundRollingReturn - benchmarkRolling[i]);
  // Beta: how far the fund moves for each 1% move in the benchmark.
  const fundMean = mean(fundReturns), benchmarkMean = mean(benchmarkReturns);
  let covariance = 0, variance = 0;
  fundReturns.forEach((fundReturn, i) => {
    covariance += (fundReturn - fundMean) * (benchmarkReturns[i] - benchmarkMean);
    variance += (benchmarkReturns[i] - benchmarkMean) ** 2;
  });
  // Capture: the fund's average month as a share of the benchmark's, in rising and in falling months.
  const capture = (keep) => {
    const months = benchmarkReturns.map((benchmarkReturn, i) => [fundReturns[i], benchmarkReturn]).filter(([, benchmarkReturn]) => keep(benchmarkReturn));
    return months.length ? mean(months.map(([fundReturn]) => fundReturn)) / mean(months.map(([, benchmarkReturn]) => benchmarkReturn)) : NaN;
  };
  return {
    fundReturn: annualisedReturn(fundReturns),
    benchmarkReturn: annualisedReturn(benchmarkReturns),
    // The gap an investor actually got: compounded yearly return minus the benchmark's. A fund that swings more than its
    // benchmark can have a positive average monthly gap and still end up behind, so this is the figure stated in words.
    compoundedGap: annualisedReturn(fundReturns) - annualisedReturn(benchmarkReturns),
    // Average monthly gap as a yearly rate: the basis of the information ratio and t statistic.
    averageActiveReturn, trackingError, informationRatio,
    tStat: informationRatio * Math.sqrt(years),
    beta: variance ? covariance / variance : NaN,
    upCapture: capture((benchmarkReturn) => benchmarkReturn > 0),
    downCapture: capture((benchmarkReturn) => benchmarkReturn < 0),
    years,
    windowsBeaten: excess.length ? excess.filter((excessReturn) => excessReturn > 0).length / excess.length : NaN,
    windows: excess.length,
    excess,
  };
}

/* Risk */


/* Monte Carlo */

function monthlyMeanReturns(expectedYearly, monthlyVariances) {
  // Ups and downs drag compound growth below the simple average,
  // so the simulated monthly average sits about half the variance higher.
  return expectedYearly.map((yearlyGrowth, i) => (1 + yearlyGrowth) ** (1 / 12) - 1 + monthlyVariances[i] / 2);
}

// Bootstrap: each simulated month is one real past month, picked at random, for every fund at once.
// That keeps real crashes, fat tails and the way funds fell together, which a bell curve smooths away.
// Each fund's past months are shifted so their average equals the expected return, so the projection
// does not simply assume the last 10 years repeat.
function simulatePortfolios(history, monthlyMeans, portfolioWeights, months, numPaths, startValue, seed) {
  const random = seededRandom(seed);
  const size = history.length;
  const length = history[0].length;
  const shifted = history.map((returns, i) => { const shift = monthlyMeans[i] - mean(returns); return returns.map((monthReturn) => monthReturn + shift); });
  const valuesByPortfolio = portfolioWeights.map(() => new Float64Array(numPaths * (months + 1)));

  for (let path = 0; path < numPaths; path++) {
    const current = portfolioWeights.map(() => startValue);
    valuesByPortfolio.forEach((values) => { values[path * (months + 1)] = startValue; });
    for (let month = 1; month <= months; month++) {
      const picked = Math.floor(random() * length);
      // Every portfolio sees the same fund returns, so they are compared fairly.
      portfolioWeights.forEach((weights, portfolioIndex) => {
        let portfolioReturn = 0;
        for (let i = 0; i < size; i++) portfolioReturn += weights[i] * shifted[i][picked];
        current[portfolioIndex] *= 1 + portfolioReturn;
        valuesByPortfolio[portfolioIndex][path * (months + 1) + month] = current[portfolioIndex];
      });
    }
  }
  return valuesByPortfolio;
}

function percentileOf(sortedValues, percentile) {
  // Linear interpolation, the same as numpy's default.
  const position = (percentile / 100) * (sortedValues.length - 1);
  const below = Math.floor(position);
  const above = Math.min(below + 1, sortedValues.length - 1);
  return sortedValues[below] + (sortedValues[above] - sortedValues[below]) * (position - below);
}

// Moves the k-th smallest value of values[left..right] to index k, with nothing larger before it and nothing
// smaller after it (Hoare's selection). Far quicker than sorting when only a few ranks are wanted.
function selectInPlace(values, k, left, right) {
  while (right > left) {
    const pivot = values[(left + right) >> 1];
    let i = left, j = right;
    while (i <= j) {
      while (values[i] < pivot) i++;
      while (values[j] > pivot) j--;
      if (i <= j) { const swap = values[i]; values[i] = values[j]; values[j] = swap; i++; j--; }
    }
    if (k <= j) right = j;
    else if (k >= i) left = i;
    else return;
  }
}

// The same numbers percentileOf gives after a full sort, finding only the ranks it needs. Percentiles ascending.
function percentilesOfColumn(column, percentiles) {
  const last = column.length - 1;
  let from = 0;
  return percentiles.map((percentile) => {
    const position = (percentile / 100) * last, below = Math.floor(position), above = Math.min(below + 1, last);
    selectInPlace(column, below, from, last);
    selectInPlace(column, above, below, last);
    from = below;
    return column[below] + (column[above] - column[below]) * (position - below);
  });
}

// Each simulated path is months + 1 values long, one after another. Returns one list per percentile, a value per month.
function percentilesByMonth(values, numPaths, months, percentiles = PERCENTILES) {
  const bands = percentiles.map(() => []);
  const column = new Float64Array(numPaths);
  for (let month = 0; month <= months; month++) {
    for (let path = 0; path < numPaths; path++) column[path] = values[path * (months + 1) + month];
    percentilesOfColumn(column, percentiles).forEach((value, i) => bands[i].push(value));
  }
  return bands;
}

/* Example data (made up, only to show what the results look like) */

function buildExampleData() {
  const random = seededRandom(7);
  const nextNormal = normalGenerator(random);
  const sectors = ["Information Technology", "Health Care", "Financials", "Consumer Discretionary",
                   "Industrials", "Communication Services", "Consumer Staples", "Energy"];
  const countries = ["United States", "United States", "United States", "United Kingdom", "Japan", "France", "Germany"];
  const companies = Array.from({ length: 320 }, (_, i) => ({
    isin: `XX${String(i + 1).padStart(10, "0")}`,
    name: `Example Company ${i + 1}`,
    sector: sectors[Math.floor(random() * sectors.length)],
    country: i < 120 ? "United States" : countries[Math.floor(random() * countries.length)],
    size: 1 / (i + 4) ** 1.15,
  }));
  const fundFrom = (picked, tilt = () => 1) => {
    const raw = picked.map((company) => ({ isin: company.isin, name: company.name, sector: company.sector, country: company.country, weight: company.size * tilt(company) }));
    const total = raw.reduce((sum, holding) => sum + holding.weight, 0);
    return mergeSameIsin(raw.map((holding) => ({ ...holding, weight: holding.weight / total })));
  };
  const usCompanies = companies.filter((company) => company.country === "United States");
  const techTilt = (company) => (company.sector === "Information Technology" || company.sector === "Communication Services" ? 3 : 0.4);
  const pick = (count, offset, step) => Array.from({ length: count }, (_, i) => companies[(offset + i * step) % companies.length]);
  const privateCompanies = Array.from({ length: 8 }, (_, i) => ({
    isin: `PRIVATE${i + 1}`, name: `Example Private Company ${i + 1}`, sector: "Information Technology",
    country: "United States", size: 0.012,
  }));

  analysis.holdings = {
    VWRP: fundFrom(companies),
    CNX1: fundFrom(usCompanies.slice(0, 60), techTilt),
    VUSA: fundFrom(usCompanies),
    FUNDSMITH: fundFrom(pick(26, 2, 11), (company) => (company.sector === "Consumer Staples" || company.sector === "Health Care" ? 2.5 : 1)),
    FIDELITY: fundFrom(pick(45, 5, 7)),
    SMT: fundFrom([...pick(30, 1, 9), ...privateCompanies], techTilt),
  };

  const months = [];
  for (let year = 2016, month = 10; year < 2026 || month <= 10; ) {
    months.push(`${year}-${String(month).padStart(2, "0")}`);
    month++;
    if (month > 12) { month = 1; year++; }
  }
  const market = months.map(() => 0.007 + 0.042 * nextNormal());
  const growthFactor = months.map(() => 0.03 * nextNormal());
  const series = {
    VWRP: [1.0, 0.0, 0.0006], CNX1: [1.1, 1.0, 0.0012], VUSA: [1.03, 0.3, 0.0008],
    FUNDSMITH: [0.85, 0.2, 0.0004], FIDELITY: [0.95, 0.1, 0.0002], SMT: [1.25, 1.6, 0.0008],
    FUNDSMITH_BENCHMARK: [1.0, 0.1, 0.0007], FIDELITY_BENCHMARK: [1.0, 0.0, 0.0006],
    SMT_BENCHMARK: [1.0, 0.0, 0.0006], BOND: [0.12, -0.1, 0.0002],
  };
  const noise = { VWRP: 0.004, VUSA: 0.006, CNX1: 0.01, SMT: 0.03, BOND: 0.012 };
  analysis.prices = {};
  for (const [name, [beta, growthTilt, extra]] of Object.entries(series)) {
    let price = 100;
    const prices = new Map([[months[0], price]]);
    for (let i = 1; i < months.length; i++) {
      const monthReturn = beta * market[i] + growthTilt * growthFactor[i] + extra + (noise[name] ?? 0.018) * nextNormal();
      price *= 1 + monthReturn;
      prices.set(months[i], price);
    }
    analysis.prices[name] = prices;
  }

  analysis.fundSettings = {
    VWRP: { ocf: 0.0022, expected: 0.055, benchmark: "" },
    CNX1: { ocf: 0.003, expected: 0.05, benchmark: "" },
    VUSA: { ocf: 0.0007, expected: 0.05, benchmark: "" },
    FUNDSMITH: { ocf: 0.0095, expected: 0.055, benchmark: "FUNDSMITH_BENCHMARK" },
    FIDELITY: { ocf: 0.009, expected: 0.055, benchmark: "FIDELITY_BENCHMARK" },
    SMT: { ocf: 0.0035, expected: 0.06, benchmark: "SMT_BENCHMARK" },
    BOND: { ocf: 0.0007, expected: 0.04, benchmark: "" },
  };
  analysis.portfolios = {
    Cautious: { VWRP: 0.4, VUSA: 0.1, FUNDSMITH: 0.1, BOND: 0.4 },
    Balanced: { VWRP: 0.5, VUSA: 0.1, FUNDSMITH: 0.1, FIDELITY: 0.1, BOND: 0.2 },
    Growth: { VWRP: 0.5, CNX1: 0.2, SMT: 0.15, FIDELITY: 0.15 },
  };
  analysis.source = "example";
  analysis.warnings = [];
}

/* Which names are funds and which are benchmarks */

function benchmarkNames() {
  return new Set(Object.values(analysis.fundSettings).map((fundSetting) => fundSetting.benchmark).filter(Boolean));
}
function fundNames() {
  const benchmarks = benchmarkNames();
  const names = new Set([...Object.keys(analysis.holdings), ...Object.keys(analysis.prices)]);
  // A name used only as someone's benchmark isn't a fund, but one of your own funds can be a benchmark too (VWRP).
  const isOwnFund = (name) => analysis.holdings[name] || FUND_ORDER.includes(name);
  // Benchmark price series (such as the FTSE All-Share tracker for UK companies) are reference prices, not investments.
  // BENCHMARK_TICKERS is set up by scripts/05_live_data.js, which runs after the first call here.
  let referenceSeries = {};
  try { referenceSeries = BENCHMARK_TICKERS; } catch { /* not set up yet: the example data has no such series */ }
  return [...names].filter((name) => !/BENCHMARK/i.test(name) && (!benchmarks.has(name) || isOwnFund(name)) && !(name in referenceSeries && !isOwnFund(name)));
}
function ensureSettings() {
  for (const fund of fundNames()) {
    if (!analysis.fundSettings[fund]) {
      const guessedBenchmark = analysis.prices[`${fund}_BENCHMARK`] ? `${fund}_BENCHMARK` : "";
      analysis.fundSettings[fund] = { ocf: 0, expected: 0.055, benchmark: guessedBenchmark };
    }
  }
  for (const name of PORTFOLIO_NAMES) analysis.portfolios[name] = analysis.portfolios[name] || {};
}

function numberInput(id, value, onChange, step = "0.01") {
  const input = makeElement("input", { type: "number", id, step, value: String(value) });
  input.dataset.last = String(value);
  input.addEventListener("change", () => { const checked = validNumber(input); if (checked !== null) onChange(checked); });
  return input;
}

/* Charts (plain SVG, coloured from the page's theme) */

const SERIES_COLOURS = ["var(--f1)", "var(--f2)", "var(--f3)", "var(--f4)", "var(--f5)", "var(--f6)", "var(--f7)", "var(--f8)", "var(--f9)", "var(--f10)", "var(--f11)", "var(--f12)"];

// Colour follows the fund, never its position in a chart, so VWRP is the same blue everywhere.
// The site's own funds keep fixed colours; each thing you add takes the next colour no other fund on screen is using.
const FUND_SLOTS = { VWRP: 0, CNX1: 1, VUSA: 2, FUNDSMITH: 3, SMT: 6, BOND: 5, VFEM: 8 };
const FUND_ORDER = Object.keys(FUND_SLOTS);
const ADDED_COLOUR_ORDER = [9, 4, 10, 7, 11];
function fundColour(name) {
  if (name in FUND_SLOTS) return SERIES_COLOURS[FUND_SLOTS[name]];
  const added = [...(analysis.watch?.keys() || [])];
  const others = fundNames().filter((fund) => !FUND_ORDER.includes(fund) && !added.includes(fund)).sort();
  const order = [...added, ...others];
  const taken = new Set(FUND_ORDER.filter((fund) => analysis.prices?.[fund] && !analysis.excluded?.has(fund)).map((fund) => FUND_SLOTS[fund]));
  const pool = [...ADDED_COLOUR_ORDER, ...[3, 6, 2, 1].filter((colourIndex) => !taken.has(colourIndex))];
  const index = order.indexOf(name);
  return index >= 0 && index < pool.length ? SERIES_COLOURS[pool[index]] : "var(--muted)";
}

function niceTicks(low, high, count = 5) {
  if (low === high) { low -= 1; high += 1; }
  const rawStep = (high - low) / count;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const step = [1, 2, 2.5, 5, 10].map((multiple) => multiple * magnitude).find((candidateStep) => candidateStep >= rawStep);
  const ticks = [];
  for (let tick = Math.ceil(low / step) * step; tick <= high + step * 1e-9; tick += step) ticks.push(+tick.toFixed(10));
  return ticks;
}

// Which points get a date label: the same number of steps between each label, the first and the latest always
// included, and as many labels as fit without any two touching (about 7px a character at the 12px axis size).
function evenLabelPicks(count, maxLabels, xOf, labelOf, minGap = 16) {
  if (count <= 1) return count ? [0] : [];
  const last = count - 1;
  const width = (index) => String(labelOf(index) ?? "").length * 7;
  const fits = (picks) => picks.every((index, n) => {
    if (n === 0) return true;
    const previous = picks[n - 1];
    // the first label is drawn from its left edge, the last up to its right edge, the rest centred
    const previousRight = xOf(previous) + (previous === 0 ? width(previous) : width(previous) / 2);
    const left = xOf(index) - (index === last ? width(index) : width(index) / 2);
    return left - previousRight >= minGap;
  });
  const pickFor = (labels) => [...new Set(Array.from({ length: labels }, (_, n) => Math.round((n * last) / (labels - 1))))];
  const counts = Array.from({ length: Math.min(maxLabels, count) - 1 }, (_, n) => Math.min(maxLabels, count) - n);   // most labels first
  const most = counts.find((labels) => fits(pickFor(labels)));   // the most labels that fit, each on the nearest month
  if (!most) return [last];
  // Up to two fewer labels if that makes every gap exactly the same number of months.
  const exact = counts.find((labels) => labels <= most && labels >= most - 2 && labels > 2 && last % (labels - 1) === 0);
  return pickFor(exact || most);
}

// width: for a chart sharing a row with another, so it is drawn at its real size rather than shrunk.
// Every line chart has the same hover: a vertical line, a dot on each line, and the values at that point.
// tipLabel(i) names the point (default: its x label); tipFormat writes the values (default: yFormat). Name each series to label it.
function lineChart({ series, xLabels, yFormat, zeroLine = false, band = null, height = 280, yMin = null, yMax = null, width: drawWidth = null, tipLabel = null, tipFormat = null }) {
  // Up to three lines get their latest value written at their end, so the current position reads straight off the chart.
  const endValues = series.filter((line) => !line.dashed).length <= 3;
  const width = drawWidth || chartWidth(), left = 84, right = endValues ? 72 : 16, top = 16, bottom = 40;
  const all = series.flatMap((series) => series.values).concat(band ? [...band.low, ...band.high] : []).filter(Number.isFinite);
  let low = Math.min(...all), high = Math.max(...all);
  if (yMin !== null) low = Math.min(low, yMin);
  if (yMax !== null) high = Math.max(high, yMax);
  if (zeroLine) { low = Math.min(low, 0); high = Math.max(high, 0); }
  // The scale starts and ends on a labelled gridline, so no line runs past the axis.
  const ticks = coverTicks(low, high);
  low = ticks[0]; high = ticks[ticks.length - 1];
  const count = Math.max(...series.map((series) => series.values.length), band ? band.low.length : 0);
  const x = (i) => left + (i / Math.max(count - 1, 1)) * (width - left - right);
  const y = (value) => top + (1 - (value - low) / (high - low)) * (height - top - bottom);

  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "chart");
  svg.setAttribute("role", "img");
  const add = (tag, attributes, text) => {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [attribute, attributeValue] of Object.entries(attributes)) node.setAttribute(attribute, attributeValue);
    if (text !== undefined) node.textContent = text;
    svg.append(node);
    return node;
  };

  for (const tick of ticks) {
    add("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), class: "grid" });
    add("text", { x: left - 12, y: y(tick) + 5, "text-anchor": "end" }, String(yFormat(tick)).replace(/^-/, "−"));
  }
  if (zeroLine) add("line", { x1: left, x2: width - right, y1: y(0), y2: y(0), class: "zero" });

  // Evenly spaced month labels, always ending on the latest month (the current one), so the chart says how up to date it is.
  const last = count - 1;
  for (const i of evenLabelPicks(count, 8, x, (index) => xLabels[index])) {
    if (xLabels[i] === undefined) continue;
    add("text", { x: x(i), y: height - 10, "text-anchor": i === 0 ? "start" : i === last ? "end" : "middle", ...(i === last && last > 0 ? { class: "x-latest" } : {}) }, xLabels[i]);
  }

  if (band) {
    const points = band.high.map((value, i) => `${x(i)},${y(value)}`).concat(band.low.map((value, i) => `${x(i)},${y(value)}`).reverse());
    add("polygon", { points: points.join(" "), fill: "var(--ink)", "fill-opacity": "0.09", stroke: "none" });
  }
  series.forEach((series, index) => {
    const points = series.values.map((value, i) => (Number.isFinite(value) ? `${x(i + (series.offset || 0))},${y(value)}` : null)).filter(Boolean);
    add("polyline", { points: points.join(" "), fill: "none", stroke: series.colour || SERIES_COLOURS[index % SERIES_COLOURS.length],
                      "stroke-width": series.width || 2.5, "stroke-dasharray": series.dashed ? "5 4" : "none", "stroke-linejoin": "round",
                      "stroke-linecap": "round", ...(series.dashed ? {} : { pathLength: "1", class: "draw" }) });
  });
  if (endValues) {
    const ends = series.filter((line) => !line.dashed).map((line, index) => {
      const at = line.values.length - 1 + (line.offset || 0), value = line.values.at(-1);
      return Number.isFinite(value) ? { at, value, colour: line.colour || SERIES_COLOURS[index % SERIES_COLOURS.length] } : null;
    }).filter(Boolean).sort((endA, endB) => y(endA.value) - y(endB.value));   // top to bottom, so labels can be nudged apart
    let previous = -Infinity;
    for (const end of ends) {
      const labelY = Math.max(y(end.value) + 5, previous + 16);   // keep end labels from overlapping
      previous = labelY;
      add("circle", { cx: x(end.at), cy: y(end.value), r: 4, fill: end.colour });
      add("text", { x: x(end.at) + 8, y: labelY, "text-anchor": "start", class: "end-value", fill: end.colour }, String(yFormat(end.value)).replace(/^-/, "−"));
    }
  }
  addChartHover(svg, add, { series, band, count, x, y, top, bottom, height, width, left, right,
    label: tipLabel || ((i) => xLabels?.[i] ?? `Point ${i + 1}`), format: tipFormat || yFormat });
  return svg;
}

function addChartHover(svg, add, { series, band, count, x, y, top, bottom, height, width, left, right, label, format }) {
  const lines = series.map((line, index) => ({ ...line, colour: line.colour || SERIES_COLOURS[index % SERIES_COLOURS.length], name: line.name || `Line ${index + 1}` }));
  if (band) lines.push({ values: band.high, offset: 0, colour: "var(--muted)", name: band.highName || "Good case" }, { values: band.low, offset: 0, colour: "var(--muted)", name: band.lowName || "Bad case" });
  const cursor = add("line", { x1: 0, x2: 0, y1: top, y2: height - bottom, class: "cursor", visibility: "hidden" });
  const dots = lines.map((line) => add("circle", { r: 4, fill: line.colour, class: "cursor-dot", visibility: "hidden" }));
  const readout = makeElement("div", { className: "chart-tip", hidden: true });
  const valueAt = (line, i) => line.values[i - (line.offset || 0)];
  svg.addEventListener("pointermove", (event) => {
    if (!readout.isConnected && svg.parentElement) {   // placed beside the chart the first time it is needed
      if (getComputedStyle(svg.parentElement).position === "static") svg.parentElement.style.position = "relative";
      svg.after(readout);
    }
    const rect = svg.getBoundingClientRect();
    const pointerX = ((event.clientX - rect.left) / rect.width) * width;
    if (pointerX < left || pointerX > width - right) return;
    const i = Math.max(0, Math.min(count - 1, Math.round(((pointerX - left) / (width - left - right)) * (count - 1))));
    cursor.setAttribute("x1", x(i)); cursor.setAttribute("x2", x(i)); cursor.setAttribute("visibility", "visible");
    lines.forEach((line, n) => {
      const value = valueAt(line, i);
      dots[n].setAttribute("visibility", Number.isFinite(value) ? "visible" : "hidden");
      if (Number.isFinite(value)) { dots[n].setAttribute("cx", x(i)); dots[n].setAttribute("cy", y(value)); }
    });
    readout.hidden = false;
    readout.replaceChildren(makeElement("strong", { text: label(i) }), ...lines.map((line) => [line, valueAt(line, i)]).filter(([, value]) => Number.isFinite(value))
      .sort((entryA, entryB) => entryB[1] - entryA[1])
      .map(([line, value]) => makeElement("span", {}, [makeElement("i", { style: `background:${line.colour}` }), `${line.name} `, makeElement("b", { text: String(format(value)).replace(/^-/, "−") })])));
    const share = x(i) / width;   // flip to the left once past the middle
    readout.style.top = "8px";
    readout.style.left = share > 0.55 ? "auto" : `calc(${share * 100}% + 16px)`;
    readout.style.right = share > 0.55 ? `calc(${(1 - share) * 100}% + 16px)` : "auto";
  });
  svg.addEventListener("pointerleave", () => { readout.hidden = true; cursor.setAttribute("visibility", "hidden"); dots.forEach((dot) => dot.setAttribute("visibility", "hidden")); });
}

function legend(items) {
  return makeElement("div", { className: "legend" }, items.map((item, index) =>
    makeElement("span", {}, [makeElement("i", { style: `background:${item.colour || SERIES_COLOURS[index % SERIES_COLOURS.length]}` }), item.name])));
}

// Short column heading for a long name: "Lindsell Train Global Equity" becomes "Lindsell Train"; the full name shows on hover.
function shortLabel(name) {
  if (name.length <= 12) return name;
  const words = name.split(" ");
  let label = words[0];
  for (const word of words.slice(1)) { if ((label + " " + word).length > 16) break; label += " " + word; }
  return label;
}

function heatmapTable(labels, valueAt, format) {
  // Squares get smaller as more funds are added, so ten still fit without scrolling.
  const size = labels.length > 8 ? "heat-dense" : labels.length > 6 ? "heat-mid" : "heat-roomy";
  const table = makeElement("table", { className: `heat ${size}`, "data-count": String(labels.length), style: `--heat-columns:${labels.length}` });
  table.append(makeElement("tr", {}, [makeElement("th"), ...labels.map((label) => makeElement("th", { text: shortLabel(label), title: label, "data-label": label }))]));
  for (const rowLabel of labels) {
    const row = makeElement("tr", {}, makeElement("th", { text: shortLabel(rowLabel), title: rowLabel }));
    for (const columnLabel of labels) {
      const value = valueAt(rowLabel, columnLabel);
      const strength = Math.max(0, Math.min(1, value));
      row.append(makeElement("td", {
        text: format(value),
        style: `background:color-mix(in srgb, var(--heat) ${Math.round(strength * 88)}%, var(--surface));` +
               `color:${strength > 0.55 ? "var(--surface)" : "var(--ink)"}`,
      }));
    }
    table.append(row);
  }
  // Column names must sit on one line each, never on top of one another. Whenever the table's width changes
  // (including when a hidden section is first opened), each name is tried in full, then as its first word,
  // then in smaller type, until it fits its column.
  new ResizeObserver(() => fitHeatHeadings(table)).observe(table);
  return makeElement("div", { className: "table-wrap" }, table);
}

function fitHeatHeadings(table) {
  if (!table.offsetWidth) return;
  // On a phone the squares keep a readable size and the table scrolls sideways instead; say so when it does.
  const wrap = table.parentElement;
  if (wrap) wrap.toggleAttribute("data-scrolls", wrap.scrollWidth > wrap.clientWidth + 1);
  for (const heading of table.querySelectorAll("th[data-label]")) {
    const fullName = heading.dataset.label;
    const firstWord = fullName.split(" ")[0];
    const titleCase = firstWord.length > 5 && firstWord === firstWord.toUpperCase()
      ? firstWord[0] + firstWord.slice(1).toLowerCase() : firstWord;   // FUNDSMITH takes less room as Fundsmith
    const choices = [shortLabel(fullName), firstWord, titleCase];
    heading.style.removeProperty("font-size");
    const fits = () => heading.scrollWidth <= heading.clientWidth + 1;
    let fitted = false;
    for (const text of choices) {
      heading.textContent = text;
      if (fits()) { fitted = true; break; }
    }
    for (let fontSize = 13; !fitted && fontSize >= 10; fontSize -= 1) {
      heading.textContent = titleCase;
      heading.style.setProperty("font-size", `${fontSize}px`, "important");
      fitted = fits();
    }
  }
}

// Numbers sit right so their digits line up; words sit left and wrap, so a column of sentences never runs off the card.
const looksNumeric = (text) => /^[−+\-]?[£$€]?\s?[\d.,]+\s?(%|x|k|m|bn|pts| months| years)?$|^–$|^N\/A$|^Not yet$/i.test(String(text ?? "").trim());
// One look for every place you have to pick something before the numbers appear.
function pickPrompt(...parts) {
  return makeElement("p", { className: "pick-prompt" }, [makeElement("span", { className: "pick-badge", text: "Pick" }), makeElement("span", { className: "pick-text" }, parts)]);
}

function dataTable(columns, rows) {
  const table = makeElement("table", { className: "data-table" });
  const cells = rows.map((row) => columns.map((column) => (column.format ? column.format(row[column.key]) : row[column.key])));
  const numeric = columns.map((_, i) => i > 0 && cells.length > 0 && cells.every((row) => looksNumeric(row[i])));
  table.append(makeElement("tr", {}, columns.map((column, i) => makeElement("th", { text: column.label, className: numeric[i] ? "num" : "text" }))));
  for (const row of cells) table.append(makeElement("tr", {}, row.map((text, i) => makeElement("td", { text, className: numeric[i] ? "num" : "text" }))));
  return makeElement("div", { className: "table-wrap" }, table);
}

function barList(items, maxValue, marketValues = null) {
  return makeElement("div", { className: "bars" }, items.map(([label, value]) => {
    const fill = makeElement("div", { className: "fill", style: `width:${(value / maxValue) * 100}%` });
    const track = makeElement("div", { className: "track" }, fill);
    if (marketValues) track.append(makeElement("div", { className: "fill market", style: `width:${((marketValues.get(label) || 0) / maxValue) * 100}%` }));
    return makeElement("div", { className: "bar-row" }, [
      makeElement("span", { className: "label", text: label, title: label }), track,
      makeElement("span", { className: "value", text: percent(value) }),
    ]);
  }));
}

const monthLabel = (key) => {
  const [year, month] = key.split("-");
  // The month still running is shown with today's date, so it is clear the figures run up to today.
  if (typeof currentMonthKey === "function" && key === currentMonthKey()) return `${new Date().getDate()} ${MONTHS[Number(month) - 1]} ${year}`;
  return `${MONTHS[Number(month) - 1]} ${year}`;
};

async function readFiles(fileList, reader) {
  if (analysis.source === "example") {
    analysis.holdings = {}; analysis.prices = {}; analysis.fundSettings = {};
    analysis.portfolios = { Cautious: {}, Balanced: {}, Growth: {} };
    analysis.source = "files";
  }
  analysis.warnings = [];
  for (const file of fileList) reader(file.name, await file.text());
  renderSettings();
  runAnalysis();
}

/* ---------- Report ---------- */

function readSettings() {
  const read = (id, fallback) => { const number = Number(document.getElementById(id).value); return Number.isFinite(number) ? number : fallback; };
  return {
    gross: read("set-gross", 7) / 100,
    years: Math.max(1, Math.min(60, Math.round(read("set-years", 30)))),
    start: currentAmount(),
    sims: Math.max(100, Math.min(50000, Math.round(read("set-sims", 10000)))),
    seed: Math.round(read("set-seed", 42)),
    window: Math.max(12, Math.min(120, Math.round(read("set-window", 36)))),
  };
}

let refreshTimer = null;

// headline: array of strings and [text] pairs; [text] is shown in bold accent.
function headlineElement(parts) {
  return makeElement("p", { className: "headline" }, parts.map((part) => (Array.isArray(part) ? makeElement("strong", { text: part[0] }) : part)));
}

// Which kinds of investment each section looks at, shown under its title so it is never a guess.
const COVERAGE = {
  "recommendations": "Active funds, including investment trusts. Trackers and company shares are not rated.",
  "monte-carlo": "Everything in your Portfolio: funds, ETFs, investment trusts and company shares.",
  "risk": "Every investment in the analysis: funds, ETFs, investment trusts and company shares.",
  "fees": "Funds, ETFs and investment trusts. Company shares have no ongoing charge.",
  "skill": "Active funds, including investment trusts, against the benchmark each one names.",
  "factors": "Active funds, including investment trusts.",
  "consistency": "Active funds, including investment trusts.",
  "closet": "Active funds, including investment trusts.",
  "active-share": "Active funds, including investment trusts, with published holdings and a tracker of their index.",
  "style": "Funds, ETFs and investment trusts. Company shares and the style trackers themselves are left out.",
  "crises": "Every investment in the analysis with prices back to each shock, plus your Portfolio.",
  "patterns": "Every investment in the analysis with at least 2 years of prices.",
  "research-note": "Any fund, ETF or investment trust in the analysis.",
  "true-cost": "Everything in your Portfolio. Dealing and spread costs apply to ETFs, investment trusts and company shares; unit trusts and OEICs usually have neither.",
  "companies": "Company shares only.",
  "peers": "Active funds and trackers that belong to a peer group: UK global investment trusts and the main UK trackers.",
  "overlap": "Every investment in the analysis. Funds are compared through their largest holdings; a company share counts as holding itself.",
  "exposure": "Everything in your Portfolio, looking through funds to the companies they hold.",
  "co-movement": "Every investment in the analysis that has both prices and holdings.",
  "portfolio-replay": "Everything in your Portfolio: funds, ETFs, investment trusts and company shares.",
  "portfolio-xray": "Everything in your Portfolio. Funds are looked through to their holdings; company shares count as themselves.",
  "portfolio-whatif": "Everything in your Portfolio, swapped for any investment loaded on the site.",
  "portfolio-projection": "Everything in your Portfolio: funds, ETFs, investment trusts and company shares.",
  "portfolio-costs": "Funds, ETFs and investment trusts in your Portfolio. Company shares have no ongoing charge.",
};
// intro: one plain line saying what the section does. stats: two to four key figures, [{ label, value }], shown large.
function finding({ id, section, title, headline, figure, details, madeBy, intro, stats }) {
  const children = [makeElement("p", { className: "eyebrow", text: section }), makeElement("h2", { text: title })];
  if (COVERAGE[id]) children.push(makeElement("p", { className: "covers" }, [makeElement("strong", { text: "Covers: " }), COVERAGE[id]]));
  if (intro) children.push(makeElement("p", { className: "section-intro", text: intro }));
  if (headline) children.push(headlineElement(headline));
  if (stats?.length) children.push(makeElement("dl", { className: "stat-row" }, stats.filter(Boolean).map((stat) =>
    makeElement("div", { className: "stat" }, [makeElement("dt", { text: stat.label }), makeElement("dd", { text: stat.value })]))));
  if (figure) children.push(makeElement("div", { className: "figure" }, [].concat(figure)));
  if (details && details.length) {
    children.push(makeElement("details", { className: "details" }, [
      makeElement("summary", { text: "Show the numbers" }), makeElement("div", {}, details)]));
  }
  if (madeBy) children.push(makeElement("p", { className: "made-by", text: `Python equivalent: ${madeBy}` }));
  return makeElement("section", { className: "finding", id: `finding-${id}`, "data-title": title }, children);
}
// While data is on its way, grey shapes stand where the chart will be, with the message under them.
const notEnough = (id, section, title, message) => finding({ id, section, title, figure: /^Loading\b/.test(message)
  ? makeElement("div", { className: "loading-shape", "aria-busy": "true" }, [makeElement("div", { className: "shape-lines", "aria-hidden": "true" }, [makeElement("i"), makeElement("i"), makeElement("i")]),
    makeElement("div", { className: "shape-chart", "aria-hidden": "true" }), makeElement("p", { className: "empty", text: message })])
  : makeElement("p", { className: "empty", text: message }) });

// Sections that work on your Portfolio say so plainly while it is empty, with one button to go and build it.
function needsPortfolio(meta, what) {
  // Adding an investment puts it in the comparison; your Portfolio is what you own, in pounds. Say which is missing,
  // and if you have added investments, offer to make them your Portfolio in one click.
  const added = [...(analysis.watch?.keys() || [])].filter((key) => analysis.prices[key] && !analysis.excluded?.has(key));
  const names = added.map((key) => (typeof labelOf === "function" ? labelOf(key) : key));
  const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];
  const text = added.length
    ? `You have added ${list} to compare; this section reads what you own.`
    : "This section reads what you own, in pounds.";
  const actions = [];
  if (added.length) {
    const use = makeElement("button", { type: "button", className: "btn btn-primary", text: added.length > 1 ? `Use these ${added.length} as my Portfolio, split evenly` : `Use ${added[0]} as my Portfolio` });
    use.addEventListener("click", () => {
      const holdings = portfolioHoldings();
      for (const key of Object.keys(holdings)) delete holdings[key];
      Object.assign(holdings, scaledToAmount(Object.fromEntries(added.map((key) => [key, 1]))));
      portfolioTemplate = null;
      portfolioChanged();
      if (typeof pageStatus === "function") pageStatus("ok", added.length > 1 ? `Your Portfolio is now ${list}, split evenly. Change the amounts on My Portfolio.` : `Your Portfolio is now ${list}. Add more on My Portfolio.`, 6000);
    });
    actions.push(use, makeElement("a", { className: "btn", href: "#portfolio", text: "Set amounts myself" }));
  } else {
    actions.push(makeElement("a", { className: "btn btn-primary", href: "#portfolio", text: "Build your Portfolio" }));
  }
  return finding({ ...meta, figure: makeElement("div", { className: "needs-portfolio waiting-panel" }, [
    makeElement("p", { className: "waiting-title" }, [makeElement("strong", { text: "Build your Portfolio to see this." }), ` ${text}`]),
    makeElement("div", { className: "waiting-actions" }, actions),
  ]) });
}

// The site starts with trackers only, so the active fund checks wait for an active fund. Offer the two ways to add one.
function addActiveFund(fund) {
  if (includedFunds().length >= MAX_ANALYSED) { pageStatus("error", `The analysis holds up to ${MAX_ANALYSED}. Remove one with its × first.`, 6000); return; }
  // Bring it back whether it was switched off in Settings or removed with its ×.
  analysis.excluded.delete(fund);
  analysis.removed?.delete(fund);
  if (typeof shownInSettings !== "undefined") shownInSettings.add(fund);
  if (typeof renderSettings === "function") renderSettings();
  if (typeof saveChoices === "function") saveChoices();
  refresh();
  if (typeof pageStatus === "function") pageStatus("ready", `${FUND_LABELS[fund] || fund} added. Remove it any time with its ×.`, 5000);
}
// Add a well known fund by its exact UK listing, through the same search the top bar uses.
async function addFundBySymbol(query, symbol) {
  if (includedFunds().length >= MAX_ANALYSED) { pageStatus("error", `The analysis holds up to ${MAX_ANALYSED}. Remove one with its × first.`, 6000); return; }
  activeBar = SEARCH_BARS.shares;
  const input = searchInput();
  input.value = query;
  await runSearch(query);
  const match = searchResults.find((result) => result.symbol === symbol) || searchResults[0];
  if (match) chooseResult(match); else goToSearch("shares");
}
// Well known active funds, offered as one-tap buttons. The first two come with the site, so they load at once.
const ACTIVE_EXAMPLES = [
  { key: "FUNDSMITH", label: "Fundsmith Equity" },
  { key: "SMT", label: "Scottish Mortgage" },
  { label: "Baillie Gifford American", query: "Baillie Gifford American", symbol: "0P00000VC9.L" },
  { label: "Lindsell Train Global Equity", query: "Lindsell Train Global Equity", symbol: "0P0000SVHP.L" },
];
// A section that needs an active fund shows only this: what to add, and the buttons to add it.
const noActiveFund = (meta, what) => finding({ ...meta, figure: makeElement("div", { className: "active-nudge waiting-panel" }, [
  makeElement("p", { className: "waiting-title" }, [makeElement("strong", { text: "Add an active fund to see this." }), " Trackers have no manager to judge."]),
  makeElement("p", { className: "report-only" }, "To include one here, switch on Fundsmith or Scottish Mortgage in Settings, or search an active fund at the top of the page, then build the report again."),
  makeElement("div", { className: "waiting-actions waiting-grid" }, [
    ...ACTIVE_EXAMPLES.filter((item) => !item.key || (analysis.prices[item.key] && !includedFunds().includes(item.key))).map((item) =>
      Object.assign(makeElement("button", { type: "button", className: "btn", text: `+ ${item.label}` }), {
        onclick: () => (item.key ? addActiveFund(item.key) : addFundBySymbol(item.query, item.symbol)) })),
  ]),
  Object.assign(makeElement("button", { type: "button", className: "btn btn-link waiting-more", text: "Search for another" }), { onclick: () => goToSearch("shares") }),
]) });

function scatterChart(points, xFormat, yFormat) {
  const width = chartWidth(), height = 420, left = 72, right = 24, top = 16, bottom = 64;
  const xTicks = coverTicks(0, Math.max(...points.map((point) => point.x), 0.1));
  const yValues = points.map((point) => point.y);
  const yTicks = coverTicks(Math.min(...yValues, 0), Math.max(...yValues, 1));
  const xMax = Math.max(xTicks.at(-1), ...points.map((point) => point.x * 1.08)), yMin = yTicks[0], yMax = yTicks.at(-1);
  const x = (value) => left + (value / xMax) * (width - left - right);
  const y = (value) => top + (1 - (value - yMin) / (yMax - yMin)) * (height - top - bottom);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "chart"); svg.dataset.kind = "scatter";
  svg.setAttribute("role", "img");
  const add = (tag, attributes, text) => {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [attribute, attributeValue] of Object.entries(attributes)) node.setAttribute(attribute, attributeValue);
    if (text !== undefined) node.textContent = text;
    svg.append(node);
    return node;
  };
  for (const tick of yTicks) {
    add("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), class: "grid" });
    add("text", { x: left - 8, y: y(tick) + 4, "text-anchor": "end" }, yFormat(tick));
  }
  for (const tick of xTicks) add("text", { x: x(tick), y: height - 36, "text-anchor": "middle" }, xFormat(tick));
  add("text", { x: (left + width - right) / 2, y: height - 8, "text-anchor": "middle", class: "axis-title" }, "Holdings the two investments share");
  const labelled = new Set([...points].sort((pointA, pointB) => pointB.x - pointA.x).slice(0, 3).concat([...points].sort((pointA, pointB) => pointA.y - pointB.y).slice(0, 1)));
  for (const point of points) {
    const dot = add("circle", { cx: x(point.x), cy: y(point.y), r: 5, class: "dot" });
    const tip = document.createElementNS(svgNamespace, "title");
    tip.textContent = `${point.label}: overlap ${xFormat(point.x)}, correlation ${yFormat(point.y)}`;
    dot.append(tip);
    if (labelled.has(point)) add("text", { x: x(point.x) + 12 + point.label.length * 9 > width - right ? x(point.x) - 12 : x(point.x) + 12, y: y(point.y) + 5, class: "dot-label", "text-anchor": x(point.x) + 12 + point.label.length * 9 > width - right ? "end" : "start" }, point.label);
  }
  return svg;
}

function reportOverlap() {
  // A Company counts as holding 100% of itself, so its overlap with a fund is its weight in that fund.
  const funds = includedHoldingFunds();
  const meta = { id: "overlap", section: "Overlap", title: "How much do your investments overlap?" };
  if (funds.length < 2) return notEnough(meta.id, meta.section, meta.title, "Needs holdings for at least two investments. Yahoo does not publish them for every investment.");
  const matrix = {};
  for (const fundA of funds) for (const fundB of funds) matrix[`${fundA}|${fundB}`] = fundA === fundB ? 1 : calculateOverlap(analysis.holdings[fundA], analysis.holdings[fundB]);
  const pairs = [];
  funds.forEach((fundA, i) => funds.slice(i + 1).forEach((fundB) => pairs.push({ a: fundA, b: fundB, overlap: matrix[`${fundA}|${fundB}`] })));
  pairs.sort((pairA, pairB) => pairB.overlap - pairA.overlap);
  analysis.overlapPairs = pairs;
  const top = pairs[0], bottom = pairs.at(-1);

  const pickA = makeElement("select", { id: "pair-a", "aria-label": "First investment" });
  const pickB = makeElement("select", { id: "pair-b", "aria-label": "Second investment" });
  funds.forEach((fund) => { pickA.append(new Option(fund, fund)); pickB.append(new Option(fund, fund)); });
  pickA.value = top.a; pickB.value = top.b;
  const sharedBox = makeElement("div");
  const showShared = () => {
    const shared = listSharedHoldings(analysis.holdings[pickA.value], analysis.holdings[pickB.value]).slice(0, 10);
    sharedBox.replaceChildren(shared.length
      ? dataTable([{ key: "name", label: "Company" }, { key: "weightA", label: pickA.value, format: (value) => percent(value, 2) },
                   { key: "weightB", label: pickB.value, format: (value) => percent(value, 2) }, { key: "overlap", label: "Counts as overlap", format: (value) => percent(value, 2) }], shared)
      : makeElement("p", { className: "empty", text: "These two share no companies." }));
  };
  pickA.addEventListener("change", showShared);
  pickB.addEventListener("change", showShared);
  showShared();

  return finding({
    ...meta,
    // When several pairs share nothing, naming just one of them reads as if it were special, so count them instead.
    headline: (() => {
      const none = analysis.overlapPairs.filter((overlapPair) => overlapPair.overlap < 0.005).length;
      const tail = none > 1 ? [`. ${none} of the ${analysis.overlapPairs.length} pairs share none of their largest holdings.`]
        : [`. ${bottom.a} and ${bottom.b} share only `, [percent(bottom.overlap, 0)], "."];
      return [`${top.a} and ${top.b} share `, [percent(top.overlap, 0)], " of their money, the most of any pair", ...tail];
    })(),
    figure: [makeElement("h3", { text: "Share of holdings two investments have in common" }), holdingsNote(), heatmapTable(funds, (fundA, fundB) => matrix[`${fundA}|${fundB}`], (value) => percent(value, 0))],
    details: [makeElement("h3", { text: "Biggest shared companies for a pair" }), pickPrompt("Choose two investments to list the companies they both hold."), makeElement("div", { className: "pair-picker" }, [pickA, makeElement("span", { text: "vs" }), pickB]), sharedBox],
    madeBy: "src/overlap.py",
  });
}

function reportExposure() {
  const weights = sectionWeights();
  const funds = Object.keys(weights).filter((fund) => weights[fund] > 0 && analysis.holdings[fund]);   // what you own, compared or not
  const meta = { id: "exposure", section: "Combined exposure", title: "What does your Portfolio add up to?" };
  if (!Object.keys(weights).length) return needsPortfolio(meta, "adds up the sectors and countries of what you own");
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Yahoo does not publish holdings for the funds in your Portfolio.");
  const heldWeight = funds.reduce((total, fund) => total + weights[fund], 0);
  const scaled = Object.fromEntries(funds.map((fund) => [fund, weights[fund] / heldWeight]));
  const portfolio = lookThrough(scaled);
  const marketFund = funds.includes("VWRP") ? "VWRP" : funds.find((fund) => !isCompany(fund)) || funds[0];
  const market = analysis.holdings[marketFund];
  const topShare = (holdings) => [...holdings].sort((holdingA, holdingB) => holdingB.weight - holdingA.weight).slice(0, 10).reduce((total, holding) => total + holding.weight, 0);
  const portfolioTop = topShare(portfolio), marketTop = topShare(market);
  const top = portfolio.slice(0, 10).map((holding) => [holding.name, holding.weight]);
  const sectors = [...sectorTotals(funds, portfolio, scaled).entries()].sort((sectorA, sectorB) => sectorB[1] - sectorA[1]);
  const marketSectors = sectorTotals([marketFund], market);
  const countries = [...exposureBy(portfolio, "country").entries()].filter(([country]) => country !== "Unknown").sort((countryA, countryB) => countryB[1] - countryA[1]).slice(0, 8);
  const marketCountries = exposureBy(market, "country");
  const covered = portfolio.reduce((total, holding) => total + holding.weight, 0);
  const moreConcentrated = portfolioTop > marketTop;
  analysis.kpi.concentration = { portfolioTop, marketTop, marketFund };

  return finding({
    ...meta,
    headline: [`Your Portfolio, across ${funds.length} investment${funds.length === 1 ? "" : "s"} (${describeMix(funds)}), puts `,
      [percent(portfolioTop, 0)], " into just 10 companies, ",
      moreConcentrated ? "more than " : "less than ", "the ", [percent(marketTop, 0)], ` in ${marketFund} on its own.`,
      moreConcentrated ? " Owning more investments made the Portfolio less diversified, not more." : ""],
    figure: [makeElement("h3", { text: `Top 10 companies across your Portfolio: ${describeMix(funds)}` }), barList(top, top[0][1]),
      exposureComparison(funds, sectors, countries, marketFund),
      covered < 0.995 ? makeElement("p", { className: "muted", text: `${percent(1 - covered)} of the money isn't covered by the holdings files (some funds list only their 10 largest holdings).` }) : null,
    ].filter(Boolean),
    madeBy: "src/exposure.py",
  });
}

// Sectors and countries for all funds together against one fund on its own, full width, in the style of the top 10 list.
// The comparison fund can be switched to any fund ticked in Settings.
function exposureComparison(funds, sectors, countries, defaultBench) {
  const box = makeElement("div", { className: "exposure-compare" });
  const pick = makeElement("select", { "aria-label": "Compare with" }, funds.map((fund) => makeElement("option", { value: fund, text: fund })));
  pick.value = defaultBench;
  const signed = (value) => { const roundedPoints = Math.round(value * 1000) / 10; return `${roundedPoints > 0 ? "+" : roundedPoints < 0 ? "−" : ""}${Math.abs(roundedPoints).toFixed(1)} pts`; };
  const table = (title, items, benchValues, bench) => {
    const max = Math.max(...items.map(([, weight]) => weight), ...items.map(([name]) => benchValues.get(name) || 0), 0.0001);
    return makeElement("div", { className: "xc-block" }, [
      makeElement("div", { className: "xc-row xc-head" }, [makeElement("h3", { text: title }), makeElement("span", {}),
        makeElement("span", { text: "Portfolio" }), makeElement("span", { text: bench }), makeElement("span", { text: "Difference" })]),
      ...items.map(([label, value]) => {
        const other = benchValues.get(label) || 0, diff = value - other;
        const track = makeElement("div", { className: "xc-track" }, [
          makeElement("div", { className: "xc-fill", style: `width:${(value / max) * 100}%` }),
          makeElement("i", { className: "xc-mark", style: `left:${(other / max) * 100}%`, title: `${bench}: ${percent(other)}` })]);
        return makeElement("div", { className: "xc-row" }, [
          makeElement("span", { className: "xc-label", text: label, title: label }), track,
          makeElement("span", { className: "xc-num", text: percent(value) }),
          makeElement("span", { className: "xc-num xc-bench", text: percent(other) }),
          makeElement("span", { className: `xc-num xc-diff ${Math.abs(diff) < 0.0005 ? "flat" : diff > 0 ? "more" : "less"}`, text: signed(diff) })]);
      })]);
  };
  const render = () => {
    const bench = pick.value, holdings = analysis.holdings[bench] || [];
    box.replaceChildren(
      pickPrompt("Choose one investment to set its sectors and countries against your whole Portfolio's."),
      makeElement("div", { className: "xc-controls" }, [
        makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Compare with" }), pick]),
        makeElement("p", { className: "xc-key" }, [makeElement("i", { className: "xc-key-fill" }), "Your Portfolio ",
          makeElement("i", { className: "xc-key-mark" }), `${bench} on its own`])]),
      table("Sectors", sectors, sectorTotals([bench], holdings), bench),
      ...(countries.length ? [table("Countries", countries, exposureBy(holdings, "country"), bench)] : []));
  };
  pick.addEventListener("change", render);
  render();
  return box;
}

function reportOverlapVsCorrelation() {
  const meta = { id: "co-movement", section: "Overlap and risk", title: "Do investments that own the same companies move together?" };
  const funds = includedFunds().filter((fund) => analysis.prices[fund] && analysis.holdings[fund]);
  if (funds.length < 3 || !analysis.overlapPairs) return notEnough(meta.id, meta.section, meta.title, "Needs holdings and prices for at least three investments.");
  const { months, returns } = monthlyReturns(funds);
  if (months.length < 13) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months that every investment covers.");
  const overlapByPair = new Map(analysis.overlapPairs.map((overlapPair) => [[overlapPair.a, overlapPair.b].sort().join("|"), overlapPair.overlap]));
  const points = [];
  funds.forEach((fundA, i) => funds.slice(i + 1).forEach((fundB) => {
    points.push({ label: `${fundA}/${fundB}`, x: overlapByPair.get([fundA, fundB].sort().join("|")), y: correlation(returns[fundA], returns[fundB]) });
  }));
  const link = correlation(points.map((point) => point.x), points.map((point) => point.y));
  const strength = Math.abs(link) >= 0.5 ? "clearly" : Math.abs(link) >= 0.3 ? "somewhat" : "barely";
  return finding({
    ...meta,
    headline: ["Pairs with more overlap ", [strength], ` move together more (r = ${fixed(link)} across ${points.length} pairs). Even investments with little overlap are highly correlated, because they all follow the same market. With this few pairs, treat it as a hint, not proof.`],
    figure: [makeElement("h3", { text: "Each dot is a pair of investments (hover for the name)" }), scatterChart(points, (value) => percent(value, 0), (value) => fixed(value, 1))],
    details: [dataTable([{ key: "label", label: "Pair" }, { key: "x", label: "Overlap", format: (value) => percent(value, 0) }, { key: "y", label: "Correlation", format: fixed }],
      [...points].sort((pointA, pointB) => pointB.x - pointA.x))],
    madeBy: "src/risk.py",
  });
}

function reportFees(settings) {
  const meta = { id: "fees", section: "Fees", title: "What do the fees cost?" };
  let funds = includedFunds().filter((fund) => analysis.fundSettings[fund]);
  funds = funds.filter((fund) => fund !== "BOND");   // share funds only: a gilt fund is a different kind of investment
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Add funds and their OCFs in the controls.");
  if (funds.every((fund) => !analysis.fundSettings[fund].ocf)) return notEnough(meta.id, meta.section, meta.title, "Enter each fund's fee (OCF %) in the Funds controls, from its factsheet.");
  funds = funds.filter((fund) => !isCompany(fund));   // companies have no fund fee
  const unknownFees = funds.filter((fund) => !analysis.fundSettings[fund].ocf);
  funds = funds.filter((fund) => analysis.fundSettings[fund].ocf);
  if (funds.length < 2) return notEnough(meta.id, meta.section, meta.title, `Yahoo doesn't publish fees for ${unknownFees.join(", ")}. Type each fee once in the Funds panel (from the fund's factsheet or KID) and this page remembers it.`);
  const trackers = funds.filter((fund) => !analysis.fundSettings[fund].benchmark);
  const cheapest = (trackers.length ? trackers : funds).reduce((fundA, fundB) => (analysis.fundSettings[fundA].ocf <= analysis.fundSettings[fundB].ocf ? fundA : fundB));
  const projections = Object.fromEntries(funds.map((fund) => [fund, projectValues(settings.start, settings.gross, analysis.fundSettings[fund].ocf, settings.years)]));
  const rows = funds.map((fund) => ({ fund: fund, ocf: analysis.fundSettings[fund].ocf, final: projections[fund].at(-1), cost: projections[cheapest].at(-1) - projections[fund].at(-1) }))
    .sort((rowA, rowB) => rowB.final - rowA.final);
  const priciest = rows.at(-1);
  analysis.kpi.fees = { priciest, cheapest, years: settings.years };
  const chartFunds = [cheapest, ...funds.filter((fund) => analysis.fundSettings[fund].benchmark)];
  return finding({
    ...meta,
    headline: [`Over ${settings.years} years, ${pounds(settings.start)} in ${priciest.fund} (${percent(priciest.ocf, 2)} a year) ends up `, [pounds(priciest.cost)],
      ` behind ${cheapest} (${percent(analysis.fundSettings[cheapest].ocf, 2)}), if both earn ${percent(settings.gross)} a year before fees.${funds.some((fund) => analysis.fundSettings[fund].benchmark) ? " The active funds must beat the market by their fee every year just to break even." : ""}`, unknownFees.length ? ` (No fee found for ${unknownFees.join(", ")}: type it in the Funds panel from the factsheet.)` : ""],
    figure: [unknownFees.length ? makeElement("p", { className: "fee-missing" }, [makeElement("strong", { text: "Fee N/A: " }),
        `${unknownFees.join(", ")}. Yahoo does not publish ${unknownFees.length > 1 ? "these funds' fees" : "this fund's fee"}, so ${unknownFees.length > 1 ? "they are" : "it is"} left out here rather than guessed. The fee is on the fund's factsheet.`]) : null,
      makeElement("h3", { text: `Value of ${pounds(settings.start)} over ${settings.years} years` }),
      legend(chartFunds.map((chartFund, i) => ({ name: i === 0 ? `${chartFund} (cheapest tracker)` : chartFund, colour: fundColour(chartFund) }))),
      lineChart({ series: chartFunds.map((chartFund, i) => ({ name: chartFund, values: projections[chartFund], colour: fundColour(chartFund), width: 2, dashed: i === 0 })),
        xLabels: projections[cheapest].map((_, year) => `Yr ${year}`), yFormat: (value) => "£" + Math.round(value / 1000) + "k",
        tipLabel: (year) => `After ${year} ${year === 1 ? "year" : "years"}`, tipFormat: pounds })],
    details: [dataTable([{ key: "fund", label: "Fund" }, { key: "ocf", label: "OCF", format: (value) => percent(value, 2) },
      { key: "final", label: `After ${settings.years} years`, format: pounds }, { key: "cost", label: `Less than ${cheapest}`, format: pounds }], rows)],
    madeBy: "src/fees.py",
  });
}

function reportSkill(settings) {
  const meta = { id: "skill", section: "Skill vs luck", title: "Did the active funds earn their fees?" };
  const active = includedFunds().filter((fund) => analysis.fundSettings[fund]?.benchmark && analysis.prices[fund] && analysis.prices[analysis.fundSettings[fund].benchmark]);
  if (!active.length) return noActiveFund(meta, "This section measures each active fund against its benchmark index, after fees, and asks whether the gap is steady enough to rule out luck.");
  const rows = [], excessSeries = [];
  for (const fund of active) {
    const benchmark = analysis.fundSettings[fund].benchmark;
    const { months, returns } = monthlyReturns([fund, benchmark]);
    if (months.length <= settings.window) continue;
    const stats = skillStatistics(returns[fund], returns[benchmark], settings.window);
    rows.push({ fund, ...stats });
    excessSeries.push({ name: fund, values: stats.excess, months: months.slice(settings.window - 1) });
  }
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, `Not enough shared months (needs more than ${settings.window}).`);
  const skilled = rows.filter((row) => row.tStat >= 2).map((row) => row.fund);
  const beat = rows.filter((row) => row.compoundedGap > 0).map((row) => row.fund);
  const longest = excessSeries.reduce((seriesA, seriesB) => (seriesA.months.length >= seriesB.months.length ? seriesA : seriesB));
  const listNames = (names) => names.length ? names.join(" and ") : "none";
  return finding({
    ...meta,
    headline: [`Ahead of the benchmark on average: `, [listNames(beat)], `. Reliably ahead, with a t statistic of 2 or more: `, [listNames(skilled)], ".",
      skilled.length ? "" : " No fund has a lead steady enough to rule out luck yet."],
    figure: [makeElement("h3", { text: `Rolling ${settings.window} month return above the benchmark, per year` }),
      legend(excessSeries.map((excessSeries) => ({ name: excessSeries.name, colour: fundColour(excessSeries.name) }))),
      lineChart({ series: excessSeries.map((excessSeries) => ({ name: excessSeries.name, values: excessSeries.values, colour: fundColour(excessSeries.name), offset: longest.months.length - excessSeries.months.length })),
        xLabels: longest.months.map(monthLabel), yFormat: (value) => percent(value, 0), zeroLine: true, tipFormat: (value) => percent(value, 1) })],
    details: [
      noteBox("How to read the t statistic", [
        "It asks one question: is the fund's lead over its benchmark steady enough to rule out luck?",
        "It is the information ratio multiplied by the square root of the years, so a bigger, steadier lead held for longer gives a bigger number.",
        "2 or more: very unlikely to be luck (about 95% confidence). Between −2 and 2: too close to call. −2 or less: reliably behind.",
        "Windows beaten is the share of rolling periods in which the fund was ahead. The periods overlap, so it describes the record but is not a test.",
      ]),
      dataTable([{ key: "fund", label: "Fund" }, { key: "fundReturn", label: "Fund / yr", format: percent }, { key: "benchmarkReturn", label: "Benchmark / yr", format: percent },
        { key: "compoundedGap", label: "Gap / yr", format: percent }, { key: "trackingError", label: "Tracking error", format: percent },
        { key: "informationRatio", label: "Info ratio", format: fixed }, { key: "tStat", label: "t stat", format: fixed },
        { key: "windowsBeaten", label: "Windows beaten", format: (value) => percent(value, 0) }, { key: "years", label: "Years", format: (value) => fixed(value, 1) }], rows),
    ],
    madeBy: "src/performance.py",
  });
}

function reportRisk() {
  const meta = { id: "risk", section: "Risk", title: "How bumpy is each investment, and do they move together?" };
  const funds = includedFunds().filter((fund) => analysis.prices[fund]);
  if (funds.length < 2) return notEnough(meta.id, meta.section, meta.title, "Add price files for at least two investments.");
  const { months, returns } = monthlyReturns(funds);
  if (months.length < 13) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months that every investment covers.");
  const rows = funds.map((fund) => ({ fund: fund, yearly: annualisedReturn(returns[fund]), volatility: standardDeviation(returns[fund]) * Math.sqrt(12) }))
    .sort((rowA, rowB) => rowA.volatility - rowB.volatility);
  const correlations = {};
  for (const fundA of funds) for (const fundB of funds) correlations[`${fundA}|${fundB}`] = correlation(returns[fundA], returns[fundB]);
  const equity = funds.filter((fund) => fund !== "BOND");
  const equityPairs = [];
  equity.forEach((fundA, i) => equity.slice(i + 1).forEach((fundB) => equityPairs.push(correlations[`${fundA}|${fundB}`])));
  const averageCorrelation = equityPairs.length ? mean(equityPairs) : NaN;
  analysis.kpi.avgCorrelation = averageCorrelation;
  return finding({
    ...meta,
    headline: [`Over ${Math.round(months.length / 12)} years, ${withKind(rows[0].fund)} was the calmest (`, [percent(rows[0].volatility, 0)], ` volatility) and ${withKind(rows.at(-1).fund)} the bumpiest (`, [percent(rows.at(-1).volatility, 0)],
      `). The share funds, stocks and ETFs (everything except the gilt fund) have an average correlation of `, [fixed(averageCorrelation)],
      averageCorrelation >= 0.6 ? ", so in a bad month they tend to fall together."
        : averageCorrelation >= 0.3 ? ", so they only partly move together."
        : ", so they mostly move independently, which helps spread risk."],
    figure: [makeElement("h3", { text: `Correlation of monthly returns, ${monthLabel(months[0])} to ${monthLabel(months.at(-1))}` }),
      heatmapTable(funds, (fundA, fundB) => correlations[`${fundA}|${fundB}`], (value) => fixed(value))],
    details: [dataTable([{ key: "fund", label: "Fund" }, { key: "yearly", label: "Return / yr", format: percent }, { key: "volatility", label: "Volatility / yr", format: percent }], rows)],
    madeBy: "src/risk.py",
  });
}

function reportMonteCarlo(settings) {
  const meta = { id: "monte-carlo", section: "Portfolios", title: "What could £10,000 become in 10 years?" };
  const problems = PORTFOLIO_NAMES.filter((name) => Math.abs(Object.values(analysis.portfolios[name]).reduce((total, weight) => total + weight, 0) - 1) >= 0.0005);
  if (problems.length) return notEnough(meta.id, meta.section, meta.title, `Portfolio weights must add up to 100% (check ${problems.join(", ")} in the controls).`);
  const funds = [...new Set(PORTFOLIO_NAMES.flatMap((name) => Object.entries(analysis.portfolios[name]).filter(([, weight]) => weight > 0).map(([fund]) => fund)))].filter((fund) => analysis.prices[fund]);
  if (!funds.length) return notEnough(meta.id, meta.section, meta.title, "Set portfolio weights for funds that have price files.");
  const { months, returns } = monthlyReturns(funds);
  if (months.length < 13) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months that every portfolio fund covers.");

  const monthlyCovariance = funds.map((fundA) => funds.map((fundB) => covariance(returns[fundA], returns[fundB])));
  const means = monthlyMeanReturns(funds.map((fund) => analysis.fundSettings[fund]?.expected ?? 0.05), funds.map((_, i) => monthlyCovariance[i][i]));
  const weights = PORTFOLIO_NAMES.map((name) => funds.map((fund) => analysis.portfolios[name][fund] || 0));
  const horizon = 120;
  const values = simulatePortfolios(funds.map((fund) => returns[fund]), means, weights, horizon, settings.sims, settings.start, settings.seed);
  const bands = values.map((value) => percentilesByMonth(value, settings.sims, horizon));
  const sharedTop = Math.max(...bands.map((band) => Math.max(...band[2])));
  const rows = PORTFOLIO_NAMES.map((name, portfolioIndex) => ({ portfolio: name, p5: bands[portfolioIndex][0].at(-1), p50: bands[portfolioIndex][1].at(-1), p95: bands[portfolioIndex][2].at(-1) }));
  const cautious = rows[0], growth = rows[2];
  analysis.kpi.mc = { cautious, growth };
  const panels = PORTFOLIO_NAMES.map((name, portfolioIndex) => makeElement("div", {}, [
    makeElement("h4", { text: name }),
    lineChart({ series: [{ name: "Median", values: bands[portfolioIndex][1], colour: "var(--ink)", width: 2 }, { name: "Amount invested", values: Array(horizon + 1).fill(settings.start), colour: "var(--muted)", width: 1, dashed: true }],
      band: { low: bands[portfolioIndex][0], high: bands[portfolioIndex][2], lowName: "5th percentile", highName: "95th percentile" }, height: 300, yMin: 0, yMax: sharedTop,
      tipLabel: (month) => (month % 12 ? `Year ${Math.floor(month / 12)}, month ${month % 12}` : `After ${month / 12} ${month === 12 ? "year" : "years"}`), tipFormat: pounds,
      xLabels: Array.from({ length: horizon + 1 }, (_, i) => (i % 24 === 0 ? `Yr ${i / 12}` : undefined)), yFormat: (value) => "£" + Math.round(value / 1000) + "k" }),
  ]));
  return finding({
    ...meta,
    headline: [`Growth has the highest middle outcome (`, [pounds(growth.p50)], `) but in a bad case (1 in 20) ends at `, [pounds(growth.p5)],
      `. Cautious gives up some upside, with a middle outcome of ${pounds(cautious.p50)} and a bad case of ${pounds(cautious.p5)}.`],
    figure: [makeElement("h3", { text: `${settings.sims.toLocaleString("en-GB")} simulated 10 year paths per portfolio (same scale)` }),
      legend([{ name: "Middle outcome (median)", colour: "var(--ink)" }, { name: "Shaded: 90% of outcomes", colour: "color-mix(in srgb, var(--ink) 18%, transparent)" }, { name: "Starting amount", colour: "var(--muted)" }]),
      makeElement("div", { className: "small-multiples" }, panels)],
    details: [
      dataTable([{ key: "portfolio", label: "Portfolio" }, { key: "p5", label: "Bad case (5th pct)", format: pounds }, { key: "p50", label: "Middle (median)", format: pounds }, { key: "p95", label: "Good case (95th pct)", format: pounds }], rows),
      makeElement("p", { className: "muted", text: `Seed ${settings.seed}. Each simulated month is a real past month picked at random, shifted to the expected return.` }),
    ],
    madeBy: "src/monte_carlo.py",
  });
}

