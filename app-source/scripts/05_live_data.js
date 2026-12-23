/* Live data: prices and holdings from Yahoo, fetched through server.py, with saved data as a fallback. */

analysis.live = null;                 // { fetchedAt } once Yahoo data has loaded
analysis.series = {};                 // name -> [[date, price in pounds], ...] straight from Yahoo
analysis.sectorWeights = {};          // fund -> { sector: share of the fund }, from Yahoo
analysis.yahooHoldings = new Set();   // funds whose holdings are Yahoo's top-10 list
let liveStatus = null;

const OWN_BENCHMARKS = { FUNDSMITH: "MSCI World", SMT: "VWRP" };
// "FTSE All-Share" is the home market of London-listed companies (scripts/18_companies.js), not a fund in the analysis.
const BENCHMARK_TICKERS = { "MSCI World": "SWDA.L", "FTSE All-Share": "FTAL.L" };
const BENCHMARK_INDEX = { "MSCI World": "MSCI World", VWRP: "FTSE All World" };
// The cheapest way to buy each benchmark: the fee an active manager has to beat before adding anything.
const BENCHMARK_TRACKER_FEES = {
  "MSCI World": [0.0020, "iShares Core MSCI World (SWDA), iShares product page, 2026"],
  VWRP: [0.0014, "Vanguard FTSE All World (VWRP), Vanguard, 28 July 2026"],
  VUSA: [0.0007, "Vanguard S&P 500 (VUSA), Vanguard cost and charges document, 2026"],
  CNX1: [0.0030, "iShares Nasdaq 100 (CNX1), iShares product page, 2026"],
  VFEM: [0.0017, "Vanguard FTSE Emerging Markets (VFEM), Vanguard factsheet, 30 November 2025"],
};

// Yearly fees (ongoing charges) from each fund's own documents, checked December 2026. Yahoo lists few UK fund fees.
const PUBLISHED_FEES = {
  VWRP: [0.0014, "Vanguard, cut from 0.19% on 28 July 2026"],
  CNX1: [0.0030, "iShares product page, 2026"],
  VUSA: [0.0007, "Vanguard cost and charges document, 2026"],
  FUNDSMITH: [0.0094, "Fundsmith factsheet, June 2026"],
  SMT: [0.0033, "Scottish Mortgage annual report, year to 31 March 2026"],
  BOND: [0.0005, "Vanguard factsheet, 2026"],
  VFEM: [0.0017, "Vanguard factsheet, 30 November 2025 (cut from 0.22% in October 2025)"],
};

function timeLabel(date = new Date()) {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}, ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function startFresh() {
  // Real prices next to made-up example data would mean nothing, so clear the example first.
  analysis.holdings = {}; analysis.prices = {}; analysis.fundSettings = {}; analysis.series = {};
  analysis.sectorWeights = {}; analysis.yahooHoldings.clear(); startingExclusions();
  analysis.portfolios = { Cautious: {}, Balanced: {}, Growth: {} };
}

// Expected yearly returns: midpoints of Vanguard's 10-year outlook for UK investors in pounds
// (Vanguard Capital Markets Model, data as at 30 June 2026, published 1 October 2026).
// Global and US equities 4.5% to 6.5%, so 5.5%; UK aggregate bonds 4.7% to 5.7%, so 5.2% (closest figure for gilts).
const EXPECTED_RETURNS = { VWRP: 0.055, VUSA: 0.055, CNX1: 0.055, FUNDSMITH: 0.055, SMT: 0.055, VFEM: 0.055, BOND: 0.052 };

// What each tracker follows, from each fund's own factsheet. A tracker is not rated: matching its index is the job.
const TRACKED_INDEX = { VWRP: "FTSE All World", CNX1: "Nasdaq 100", VUSA: "S&P 500", VFEM: "FTSE Emerging", BOND: "Bloomberg Sterling Gilt" };
const trackerLabel = (key) => TRACKED_INDEX[key] ? `Tracks ${TRACKED_INDEX[key]}` : null;

// Yahoo lists no holdings for an investment trust or a gilt fund, so these come from each manager's own website.
// Tickers match the ones Yahoo uses for the other funds, so shared companies are counted as overlap.
const PUBLISHED_HOLDINGS = {
  SMT: {
    source: "Scottish Mortgage website, top 10",
    note: "scottishmortgage.com, holdings as at 31 October 2026",
    holdings: [
      ["SPACEX", "Space Exploration Technologies (private)", 0.112, "Industrials"],
      ["2330.TW", "Taiwan Semiconductor Manufacturing Co Ltd", 0.064, "Technology"],
      ["NVDA", "NVIDIA Corp", 0.060, "Technology"],
      ["MRNA", "Moderna Inc", 0.046, "Healthcare"],
      ["BYTEDANCE", "ByteDance Ltd (private)", 0.043, "Communication services"],
      ["ANTHROPIC", "Anthropic (private)", 0.042, "Technology"],
      ["ZIPLINE", "Zipline (private)", 0.039, "Industrials"],
      ["MELI", "MercadoLibre Inc", 0.034, "Consumer cyclical"],
      ["AMZN", "Amazon.com Inc", 0.027, "Consumer cyclical"],
      ["ASML", "ASML Holding NV", 0.026, "Technology"],
    ],
  },
  BOND: {
    source: "Vanguard website, top 10 of 66",
    note: "vanguardinvestor.co.uk, holdings as at 31 October 2026",
    holdings: [
      ["GILT-2028-03", "UK Gilt 4.375% March 2028", 0.0527],
      ["GILT-2030-03", "UK Gilt 4.375% March 2030", 0.0384],
      ["GILT-2028-06", "UK Gilt 4.5% June 2028", 0.0349],
      ["GILT-2029-07", "UK Gilt 4.125% July 2029", 0.0339],
      ["GILT-2031-10", "UK Gilt 4% October 2031", 0.0309],
      ["GILT-2035-10", "UK Gilt 4.75% October 2035", 0.0298],
      ["GILT-2029-05", "UK Gilt 4% May 2029", 0.0293],
      ["GILT-2035-03", "UK Gilt 4.5% March 2035", 0.0285],
      ["GILT-2031-03", "UK Gilt 4.125% March 2031", 0.0282],
      ["GILT-2034-01", "UK Gilt 4.625% January 2034", 0.0257],
    ],
    sectors: { "Government bonds": 0.995, Cash: 0.005 },   // Vanguard's split by issuer
  },
};

// Sector split for a fund with no published one: its top holdings' sectors, scaled up to 100%.
function sectorsFromHoldings(rows) {
  const total = rows.reduce((sum, row) => sum + row[2], 0);
  const sectors = {};
  for (const [, , weight, sector] of rows) sectors[sector] = (sectors[sector] || 0) + weight / total;
  return sectors;
}

// Yearly fees Yahoo does not give, from each fund's factsheet or platform page, matched to the exact share class.
const SYMBOL_FEES = {
  "0P000125KV.L": [0.0012, "Fidelity factsheet, 30 June 2026"],               // Fidelity Index World P Acc
  "0P00013O91.L": [0.0012, "Fidelity factsheet, 30 June 2026"],               // Fidelity Index World P Inc
  "0P00000VC9.L": [0.0052, "Hargreaves Lansdown and Fidelity fund pages"],    // Baillie Gifford American B Acc
  "0P00000QX4.L": [0.0052, "Hargreaves Lansdown and Fidelity fund pages"],    // Baillie Gifford American B Inc
  "0P0001OWVF.L": [0.0068, "AJ Bell and Fidelity fund pages"],                // Lindsell Train Global Equity B GBP Acc
  "0P0000SVHP.L": [0.0068, "AJ Bell and Fidelity fund pages"],                // Lindsell Train Global Equity B GBP Inc
  // Listed private equity trusts: AIC ongoing charges, read 22 December 2026 (theaic.co.uk, Charges tab of each company).
  // Performance fees come on top. 3i Group is not an AIC member and publishes no ongoing charge, so it stays N/A.
  "HGT.L": [0.015, "AIC ongoing charge at 31 December 2025; a 20% performance fee over an 8% hurdle comes on top"],
  "PIN.L": [0.0139, "AIC ongoing charge at 31 May 2026"],
  "HVPE.L": [0.0217, "AIC ongoing charge at 31 January 2026 (2.74% including performance fees)"],
  "ICGT.L": [0.0139, "AIC ongoing charge at 31 January 2026; performance fees come on top"],
};
const FEE_NOTE = {};   // analysis name -> where its fee came from

function applyLiveData(name, data, displayName) {
  analysis.series[name] = data.monthly_gbp;
  const held = data.holdings;
  if (held.holdings.length) {
    analysis.holdings[name] = held.holdings.map((holding) => ({
      isin: holding.id, name: held.kind === "company" ? displayName : holding.name, weight: holding.weight, sector: "Unknown", country: "Unknown",
    }));
    if (held.kind === "fund") analysis.yahooHoldings.add(name);
  } else if (PUBLISHED_HOLDINGS[name]) {
    const published = PUBLISHED_HOLDINGS[name];
    analysis.holdings[name] = published.holdings.map(([id, holdingName, weight, sector]) => ({
      isin: id, name: holdingName, weight, sector: sector || "Government bonds", country: "Unknown" }));
    analysis.sectorWeights[name] = published.sectors || sectorsFromHoldings(published.holdings);
  }
  if (Object.keys(held.sectors).length) analysis.sectorWeights[name] = held.sectors;
  // Anything added gets the same Vanguard outlook as the site's own funds: 5.2% for a bond fund, 5.5% for shares.
  const isBondFund = /gilt|bond|treasur|government/i.test(`${displayName || ""} ${name}`);
  analysis.fundSettings[name] = analysis.fundSettings[name] || { ocf: 0, expected: EXPECTED_RETURNS[name] ?? (isBondFund ? 0.052 : 0.055), benchmark: "" };
  const settings = analysis.fundSettings[name];
  const bySymbol = SYMBOL_FEES[data.symbol || (analysis.watch?.get(name)?.symbol)];
  if (PUBLISHED_FEES[name]) settings.ocf = PUBLISHED_FEES[name][0];   // the fund's own documents win
  else if (bySymbol) { settings.ocf = bySymbol[0]; FEE_NOTE[name] = bySymbol[1]; }
  else if (held.fee) { settings.ocf = held.fee; FEE_NOTE[name] = "Yahoo"; }   // otherwise Yahoo's, when it has one
  if (OWN_BENCHMARKS[name] && !settings.benchmark) settings.benchmark = OWN_BENCHMARKS[name];
}

function applyLivePrices() {
  const includePartial = document.getElementById("include-partial").checked;
  for (const [name, rows] of Object.entries(analysis.series)) {
    const prices = new Map();
    for (const [day, price] of rows) {
      const key = day.slice(0, 7);
      if (key === currentMonthKey() && !includePartial) continue;   // this month isn't finished yet
      prices.set(key, price);
    }
    analysis.prices[name] = prices;
  }
}

async function loadProjectFunds() {
  const button = document.getElementById("get-live");
  const note = document.getElementById("live-note");
  button.disabled = true;
  button.textContent = "Loading from Yahoo…";
  document.getElementById("data-status").textContent = "Loading from Yahoo…";
  note.textContent = "Fetching prices, holdings and sectors for your investments. This takes a few seconds.";
  const fundCount = Object.keys(liveStatus.tickers).length;
  const funds = Object.entries(liveStatus.tickers);
  // Say what is loading and count it off, so the wait never looks stuck.
  let done = 0;
  const progress = () => pageStatus("loading", `Loading 10 years of prices and holdings from Yahoo Finance: ${done} of ${funds.length} investments so far. The charts fill in when it finishes.`);
  progress();
  const results = await Promise.allSettled(funds.map(([, symbol]) => getJson(`/api/security?symbol=${encodeURIComponent(symbol)}`).finally(() => { done += 1; progress(); })));
  const benchmarks = await Promise.allSettled(Object.values(BENCHMARK_TICKERS).map((symbol) => getJson(`/api/security?symbol=${encodeURIComponent(symbol)}`)));
  useLiveResults({ funds, results, benchmarks }, timeLabel());
  note.textContent = `${results.filter((result) => result.status === "fulfilled").length} funds loaded on ${analysis.live.fetchedAt}. Holdings are each fund's 10 largest, from Yahoo, or from the manager's own website for Scottish Mortgage and the gilt fund. Search at the top to add any company or fund.`;
  button.disabled = false;
  button.textContent = "Refresh from Yahoo";
  const loaded = results.filter((result) => result.status === "fulfilled").length;
  if (loaded === funds.length) pageStatus("ready", `Live prices and holdings loaded from Yahoo on ${analysis.live.fetchedAt}.`, 7000);
  else pageStatus("error", `Only ${loaded} of ${funds.length} funds loaded from Yahoo. Use Refresh from Yahoo under Settings to try again.`, 12000);
}

// Shared by live loading and the saved copy built into the published page.
function useLiveResults({ funds, results, benchmarks }, fetchedAt, saved = false) {
  if (analysis.source === "example") startFresh();
  analysis.warnings = [];
  const noHoldings = [];
  results.forEach((result, index) => {
    const [name, symbol] = funds[index];
    if (result.status === "rejected") {
      analysis.warnings.push(`Yahoo couldn't load ${name} (${symbol}): ${result.reason.message}`);
      return;
    }
    applyLiveData(name, result.value, liveStatus.fund_names[name] || name);
    if (result.value.holdings.kind === "none") noHoldings.push(liveStatus.fund_names[name] || name);
  });

  Object.keys(BENCHMARK_TICKERS).forEach((name, index) => {
    if (benchmarks[index]?.status === "fulfilled") analysis.series[name] = benchmarks[index].value.monthly_gbp;
  });
  analysis.source = "live";
  analysis.live = { fetchedAt, saved };
  applyLivePrices();
  ensureSettings();
  renderSettings();
  runAnalysis();
}

// The published page cannot reach Yahoo, so it uses the copy saved when it was built.
function useSnapshot() {
  const saved = window.SNAPSHOT;
  if (!saved) return false;
  analysis.peerSeries = Object.fromEntries(Object.entries(saved.peers || {}).filter(([, rows]) => rows));
  liveStatus = saved.status;
  const settle = (value) => (value ? { status: "fulfilled", value } : { status: "rejected", reason: new Error("not saved") });
  const funds = Object.entries(saved.status.tickers);
  useLiveResults({ funds, results: funds.map(([name]) => settle(saved.funds[name])),
    benchmarks: Object.keys(BENCHMARK_TICKERS).map((name) => settle(saved.benchmarks[name])) }, saved.savedAt, true);
  document.getElementById("live-box").hidden = true;   // no refreshing without the server
  const off = document.getElementById("live-off");
  off.hidden = false;
  off.textContent = `Prices are Yahoo data saved on ${saved.savedAt}. Search covers the funds, stocks and ETFs saved the same morning.`;
  return true;
}

async function checkLiveLink() {
  const onThisComputer = ["localhost", "127.0.0.1"].includes(location.hostname);
  const off = document.getElementById("live-off");
  if (!onThisComputer) {
    if (useSnapshot()) enableSearch();   // search reads the list saved with this copy
    else { disableSearch(); off.hidden = false; }
    return;
  }
  try {
    liveStatus = await getJson("/api/status");
  } catch {
    off.hidden = false;
    off.textContent = "Live data could not be reached, so this shows made up example data.";
    disableSearch();
    return;
  }
  document.getElementById("live-box").hidden = false;
  enableSearch();
  await loadProjectFunds();
  await loadPeers();
}

// A Company is all in its own sector, from Yahoo's company profile.
function companySectors(key) {
  const sector = analysis.screens?.[key]?.basic?.sector;
  // Yahoo writes "Consumer Cyclical" for companies but "Consumer cyclical" for funds, so match the funds' style.
  return isCompany(key) && sector ? { [sector.charAt(0).toUpperCase() + sector.slice(1).toLowerCase()]: 1 } : null;
}

// Sectors straight from Yahoo's full-fund split when every investment has one; otherwise from the holdings.
// weights: each investment's share of the money (equal when left out).
function sectorTotals(funds, holdings, weights = null) {
  const split = (fund) => analysis.sectorWeights[fund] || companySectors(fund);
  if (!funds.every(split)) return exposureBy(holdings, "sector");
  const totals = new Map();
  for (const fund of funds) {
    const share = weights ? weights[fund] : 1 / funds.length;
    for (const [sector, weight] of Object.entries(split(fund))) {
      totals.set(sector, (totals.get(sector) || 0) + weight * share);
    }
  }
  return totals;
}

function holdingsNote() {
  const listed = includedHoldingFunds().filter((fund) => analysis.yahooHoldings.has(fund) || PUBLISHED_HOLDINGS[fund]);
  if (!listed.length) return null;
  const covered = listed.map((fund) => analysis.holdings[fund].reduce((sum, holding) => sum + holding.weight, 0));
  const fromSites = listed.some((fund) => !analysis.yahooHoldings.has(fund));
  return makeElement("p", { className: "muted", text:
    `Uses each fund's 10 largest holdings, ${percent(Math.min(...covered), 0)} to ${percent(Math.max(...covered), 0)} of each fund${fromSites ? " (Yahoo and the managers' websites)" : " (Yahoo)"}. `
    + "Smaller holdings overlap too, so the true figure is higher." });
}

document.getElementById("get-live").addEventListener("click", () => { loadProjectFunds(); refreshQuotes(); });
document.getElementById("include-partial").addEventListener("change", () => {
  if (analysis.live) { applyLivePrices(); runAnalysis(); }
});

// Keep the live figures current while the page stays open: every 30 minutes, and whenever you come back
// to the tab, fetch everything from Yahoo again if the last load was more than 6 hours ago.
(function keepLiveDataFresh() {
  if (!["localhost", "127.0.0.1"].includes(location.hostname)) return;   // the online copy has no server to ask
  const SIX_HOURS = 6 * 60 * 60 * 1000;
  let lastLoad = Date.now();
  const refreshIfStale = () => {
    if (document.hidden || Date.now() - lastLoad < SIX_HOURS) return;
    lastLoad = Date.now();
    loadProjectFunds();
    refreshQuotes();
  };
  document.addEventListener("visibilitychange", refreshIfStale);
  setInterval(refreshIfStale, 30 * 60 * 1000);
})();
