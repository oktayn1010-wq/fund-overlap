/* Search: find a fund, stock or ETF, add it to the analysis and keep its price up to date. */

analysis.watch = new Map();   // symbol -> { symbol, name, exchange, type, quote }
const QUOTE_REFRESH_MS = 60_000;

function currentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

// What each item is, in plain words, so text about a mixed list says which are funds, stocks and ETFs.
const OWN_KINDS = { VWRP: "ETF", CNX1: "ETF", VUSA: "ETF", VFEM: "ETF", BOND: "ETF", FUNDSMITH: "fund", SMT: "investment trust" };
function kindOf(key) {
  if (OWN_KINDS[key]) return OWN_KINDS[key];
  const entry = analysis.watch?.get(key);
  const type = String(entry?.type || "").toLowerCase();
  if (entry?.company || /equity|stock/.test(type) || isCompany(key)) return "stock";
  if (/etf/.test(type)) return "ETF";
  if (/trust/.test(type)) return "investment trust";
  if (/fund|mutual/.test(type)) return "fund";
  return "";
}
const withKind = (key) => (kindOf(key) ? `${key} (${kindOf(key)})` : key);
// "6: 5 ETFs and 1 fund"
function describeMix(keys) {
  const counts = new Map();
  for (const key of keys) { const kind = kindOf(key) || "fund"; counts.set(kind, (counts.get(kind) || 0) + 1); }
  const plural = (kind, count) => (count === 1 ? kind : kind === "ETF" ? "ETFs" : kind === "investment trust" ? "investment trusts" : `${kind}s`);
  const parts = [...counts].map(([kind, count]) => `${count} ${plural(kind, count)}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0] || "";
}

// While anything the reader is waiting for is loading, a thin blue bar runs across the top of the page.
// Background refreshes (quotes every minute) pass quiet, so the bar only means "wait".
let pendingLoads = 0;
const pageBar = makeElement("div", { className: "page-loading", "aria-hidden": "true", hidden: true });
document.body.prepend(pageBar);
function trackLoad(change) {
  pendingLoads = Math.max(0, pendingLoads + change);
  pageBar.hidden = pendingLoads === 0;
  document.body.toggleAttribute("aria-busy", pendingLoads > 0);
}

// The online copy has no server to ask Yahoo, so it reads the funds, stocks and ETFs saved each morning
// by save_search_data.py: data/index.json lists them, and data/<symbol>.json holds each one's figures.
const usesSavedData = () => !["localhost", "127.0.0.1"].includes(location.hostname);
const savedFileName = (symbol) => `${symbol.replace(/[^A-Za-z0-9]/g, "_")}.json`;   // must match file_name() in save_search_data.py
let savedList = null;

async function loadSavedList() {
  if (!savedList) {
    const response = await fetch("data/index.json");
    if (!response.ok) throw new Error("the saved list of funds, stocks and ETFs could not be loaded");
    savedList = await response.json();
  }
  return savedList;
}

// Best matches first: an exact ticker, then names that start with what was typed, then any name containing every word.
function searchSaved(query) {
  const text = query.toLowerCase().trim(), words = text.split(/\s+/).filter(Boolean);
  const score = (entry) => {
    const symbol = entry.symbol.toLowerCase(), ticker = symbol.split(".")[0], name = entry.name.toLowerCase();
    if (!words.every((word) => name.includes(word) || symbol.includes(word))) return 0;
    return ticker === text || symbol === text ? 4 : name.startsWith(text) ? 3 : ticker.startsWith(text) ? 2 : 1;
  };
  return savedList.map((entry) => [score(entry), entry]).filter(([matchScore]) => matchScore > 0)
    .sort((first, second) => second[0] - first[0] || first[1].name.localeCompare(second[1].name))
    .slice(0, 10).map(([, entry]) => entry);
}

// Answers the same questions as the local server (search, security, quote, screener) from the saved files.
async function savedAnswer(url) {
  const address = new URL(url, location.href);
  if (address.pathname.endsWith("/api/search")) {
    await loadSavedList();
    return { results: searchSaved(address.searchParams.get("q") || "") };
  }
  const symbol = address.searchParams.get("symbol");
  if (!symbol) throw new Error("this copy has no server to ask");
  const response = await fetch(`data/${savedFileName(symbol)}`);
  if (!response.ok) throw new Error(`${symbol} is not in the saved list`);
  const saved = await response.json();
  if (address.pathname.endsWith("/api/screener")) {
    if (!saved.screener) throw new Error(`no key figures were saved for ${symbol}`);
    return saved.screener;
  }
  return saved.security;
}

async function getJson(url, { quiet = false } = {}) {
  if (!quiet) trackLoad(1);
  try {
    if (usesSavedData()) return await savedAnswer(url);
    const response = await fetch(url, { cache: "no-store" });
    const body = await response.json();
    if (!response.ok || body.error) throw new Error(body.error || `server answered ${response.status}`);
    return body;
  } finally {
    if (!quiet) trackLoad(-1);
  }
}

function disableSearch() {
  for (const bar of Object.values(SEARCH_BARS)) {
    const input = document.getElementById(bar.input);
    if (!input) continue;
    input.disabled = true;
    input.placeholder = "Search is off in this copy";
  }
  document.querySelectorAll(".field-examples").forEach((line) => { line.hidden = true; line.dataset.offline = "1"; });
}

let searchTimer = null, searchResults = [], highlighted = -1;

// Two search bars: funds, and stocks and ETFs. Neither shows the other's results. Each keeps its own results list.
const SEARCH_BARS = {
  funds: { input: "fund-search", list: "fund-search-results", keep: (result) => /fund/i.test(result.type || "") && !/etf/i.test(result.type || ""), noun: "funds" },
  // One bar for everything: funds, ETFs, investment trusts and companies all join the same list and analysis.
  shares: { input: "security-search", list: "search-results", keep: (result) => /^(equity|etf|fund|mutual ?fund|trust)$/i.test((result.type || "").trim()), noun: "investments" },
};
let activeBar = SEARCH_BARS.shares;
const searchInput = () => document.getElementById(activeBar.input);
const searchList = () => document.getElementById(activeBar.list);

function enableSearch() {
  document.querySelectorAll("button[data-query]").forEach((button) => button.addEventListener("click", async () => {
    activeBar = SEARCH_BARS[button.dataset.bar] || SEARCH_BARS.shares;
    const input = searchInput(), query = button.dataset.query;
    input.value = query;
    await runSearch(query);
    // The top match is the example itself, so it is added at once; if the search found nothing, the list says why.
    // An example names the exact listing it means (the UK share class), so a similar name elsewhere is never added instead.
    const exact = button.dataset.symbol && searchResults.find((result) => result.symbol === button.dataset.symbol);
    if (searchResults.length && searchInput().value.trim() === query) chooseResult(exact || searchResults[0]);
    else input.focus();
  }));
  for (const bar of Object.values(SEARCH_BARS)) {
    const input = document.getElementById(bar.input);
    if (!input) continue;
    input.disabled = false;
    input.addEventListener("focus", () => { if (activeBar !== bar) { closeResults(); activeBar = bar; } });
    input.addEventListener("input", () => {
      if (activeBar !== bar) { closeResults(); activeBar = bar; }
      clearTimeout(searchTimer);
      const query = input.value.trim();
      if (query.length < 2) { closeResults(); return; }
      showSearching(query);   // straight away, so the wait before the request starts is covered too
      searchTimer = setTimeout(() => runSearch(query), 300);
    });
    input.addEventListener("keydown", (event) => {
      activeBar = bar;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (!searchResults.length) return;
        highlighted = (highlighted + (event.key === "ArrowDown" ? 1 : -1) + searchResults.length) % searchResults.length;
        renderResults();
      } else if (event.key === "Enter" && searchResults.length) {
        event.preventDefault();
        chooseResult(searchResults[Math.max(highlighted, 0)]);
      } else if (event.key === "Escape") {
        closeResults();
      }
    });
  }
  document.addEventListener("click", (event) => { if (!event.target.closest(".search-wrap")) closeResults(); });
}

function showSearching(query) {
  searchResults = [];
  const list = searchList();
  list.replaceChildren(makeElement("li", { className: "search-message searching", role: "status" }, [
    makeElement("span", { text: usesSavedData() ? `Searching for "${query}"` : `Searching Yahoo for "${query}"` }), makeElement("span", { className: "search-status-bar", "aria-hidden": "true" })]));
  list.hidden = false;
  searchInput().setAttribute("aria-expanded", "true");
}

async function runSearch(query) {
  showSearching(query);
  try {
    const bar = activeBar;
    const found = await getJson(`/api/search?q=${encodeURIComponent(query)}`);
    if (bar !== activeBar || searchInput().value.trim() !== query) return;   // a newer search is on its way
    // The site is about UK investing, so London listings come first; otherwise Yahoo's order is kept.
    const london = (result) => /\.L$/.test(result.symbol || "") || /london/i.test(result.exchange || "");
    searchResults = (found.results || []).filter(bar.keep).map((result, i) => [result, i])
      .sort(([a, i], [b, j]) => (london(b) - london(a)) || i - j).map(([result]) => result);
    highlighted = searchResults.length ? 0 : -1;
    if (searchResults.length) renderResults();
    else if ((found.results || []).length) showResultsMessage(`No ${bar.noun} match "${query}". Try the other search bar.`);
    else if (usesSavedData()) showResultsMessage(`"${query}" is not on this site's list of ${savedList.length.toLocaleString("en-GB")}. It covers every S&P 500, FTSE 100 and FTSE 250 company, plus popular UK funds and ETFs. Try the company's full name or ticker.`);
    else showResultsMessage(`Nothing found for "${query}"`);
  } catch (error) {
    showResultsMessage(`Search failed: ${error.message}`);
  }
}

function showResultsMessage(text) {
  searchResults = [];
  const list = searchList();
  list.replaceChildren(makeElement("li", { className: "search-message", text }));
  list.hidden = false;
  searchInput().setAttribute("aria-expanded", "true");
}

// What you add is shown by a readable name, never Yahoo's code: "Fidelity Index World P Acc" becomes "Fidelity Index World".
let restoringChoices = false;   // true while a refresh puts back what you had added, so no messages pop up
const MAX_ADDED = 5;   // added funds, stocks and ETFs at once, on top of the site's own trackers
// Words that only describe the share class, currency or legal form. They are removed from the end of a name only,
// so "Artemis Income" and "Fidelity Index US" keep their meaning.
const CLASS_WORDS = new Set(["acc", "inc", "accumulation", "accumulating", "dist", "dis", "distributing", "hedged", "gbp", "usd", "eur",
  "gbpacc", "gbpinc", "net", "ucits", "etf", "plc", "corporation", "corp", "ltd", "limited", "incorporated", "class", "share",
  "shares", "unit", "units", "fund", "a/s", "se", "ag", "nv", "n.v", "sa", "asa", "ord", "européenne", "société"]);
const isShareClassCode = (word) => /^[A-Z]\d{0,2}$/.test(word);   // "P", "B", "W4"; never "US" or "UK"

function readableName(result) {
  const clean = (part) => {
    const words = part.replace(/\(.*?\)/g, " ").replace(/\.com\b/gi, "").replace(/,/g, " ")
      .replace(/-(?=(Acc|Inc|Dis|GBP|USD|EUR|Hedged)\b)/gi, " ")   // "W-Acc-GBP" becomes "W Acc GBP"; "Rolls-Royce" keeps its hyphen
      .split(/\s+/).map((word) => word.replace(/\.$/, "")).filter(Boolean);
    while (words.length > 1 && (CLASS_WORDS.has(words.at(-1).toLowerCase()) || isShareClassCode(words.at(-1)))) words.pop();
    return words.join(" ");
  };
  // "iShares VII PLC - iShares Core FTSE 100 ETF" keeps the fund's own name; "Cloud Computing ETF - USD Acc" drops the class part.
  let parts = String(result.name || result.symbol).split(/\s+-\s+/).map(clean).filter((part) => part && !CLASS_WORDS.has(part.toLowerCase()));
  if (parts.length > 1 && /\b[IVX]+\b/.test(parts[0])) parts = parts.slice(1);   // an umbrella company such as "iShares VII"
  let name = parts.join(" - ") || result.symbol;
  if (name === name.toUpperCase() && name.length > 4) name = name.charAt(0) + name.slice(1).toLowerCase();   // "NVIDIA" stays readable
  let key = name, copyNumber = 2;
  while ((fundNames().includes(key) || [...analysis.watch.values()].some((entry) => entry.key === key && entry.symbol !== result.symbol))) key = `${name} ${copyNumber++}`;
  return key;
}
const watchBySymbol = (symbol) => [...analysis.watch.values()].find((entry) => entry.symbol === symbol);

// Never the same fund, stock or ETF twice. A search result matches something you have if it is one of the site's own funds
// (by its Yahoo code, or VWRP's own listing), or the same code or the same name as something you already added.
const OWN_ALIASES = { "VWRP.L": "VWRP" };
const plainName = (name) => String(name || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/\b(plc|inc|corporation|corp|ltd|limited|the|class [a-z])\b/g, "").trim();
function alreadyHave(result) {
  const tickers = (typeof liveStatus !== "undefined" && liveStatus?.tickers) || {};
  const own = Object.entries(tickers).find(([, symbol]) => symbol === result.symbol)?.[0] || OWN_ALIASES[result.symbol];
  if (own) return { kind: "own", key: own, on: !analysis.excluded.has(own) };
  const bySymbol = watchBySymbol(result.symbol);
  if (bySymbol) return { kind: "watch", key: bySymbol.key };
  const same = [...analysis.watch.values()].find((entry) => plainName(entry.name) && plainName(entry.name) === plainName(result.name));
  return same ? { kind: "watch", key: same.key } : null;
}

// A short note in the status card, for when nothing new is loaded.
function searchNotice(title, text) {
  if (restoringChoices) return;
  const box = document.getElementById("search-status");
  if (!box) return;
  clearTimeout(statusTimer);
  box.dataset.state = "ready";
  box.replaceChildren(statusMark("ready"), makeElement("span", { className: "search-status-text" }, [makeElement("strong", { text: title }), makeElement("span", { text })]));
  box.hidden = false;
  fadeStatus(box, 6000);
}

function renderResults() {
  const list = searchList();
  list.replaceChildren(...searchResults.map((result, index) => {
    const have = alreadyHave(result);
    const item = makeElement("li", { role: "option", id: `result-${index}`, "aria-selected": String(index === highlighted), className: have && (have.kind === "watch" || have.on) ? "is-added" : "" }, [
      makeElement("span", { className: "result-name", text: result.name }),
      makeElement("span", { className: "result-meta", text: have && (have.kind === "watch" || have.on) ? `Already in your list as ${have.key}`
        : have ? `One of the site's funds (${have.key}), switched off. Pick it to switch it on.` : `${result.type || "Security"}, ${result.exchange}` }),
    ]);
    item.addEventListener("mousedown", (event) => { event.preventDefault(); chooseResult(result); });
    return item;
  }));
  list.hidden = false;
  const input = searchInput();
  input.setAttribute("aria-expanded", "true");
  input.setAttribute("aria-activedescendant", highlighted >= 0 ? `result-${highlighted}` : "");
}

function closeResults() {
  for (const bar of Object.values(SEARCH_BARS)) {
    const list = document.getElementById(bar.list), input = document.getElementById(bar.input);
    if (list) list.hidden = true;
    if (input) input.setAttribute("aria-expanded", "false");
  }
  highlighted = -1;
}


// A line under the search bar, so it is clear something is loading and when it is ready.
let statusTimer = null;
// Fades the message out, then hides it once the fade has finished.
function fadeStatus(box, after) {
  statusTimer = setTimeout(() => {
    box.classList.add("fading");
    statusTimer = setTimeout(() => { box.hidden = true; box.classList.remove("fading"); }, 600);
  }, after);
}
function showStatus(box) { box.classList.remove("fading"); box.hidden = false; }
const statusMark = (state) => makeElement("span", { className: "status-mark", "aria-hidden": "true" });
// A message with an Undo button, shown for 8 seconds: every remove, reset and template swap can be taken back.
const UNDO_MS = 8000;
function undoStatus(text, undo) { pageStatus("ready", text, UNDO_MS, { label: "Undo", onClick: undo }); }
function pageStatus(state, text, hideAfter = 0, action = null) {
  const box = document.getElementById("search-status");
  clearTimeout(statusTimer);
  box.dataset.state = state;
  const button = action ? makeElement("button", { type: "button", className: "status-action", text: action.label }) : null;
  button?.addEventListener("click", () => { clearTimeout(statusTimer); box.hidden = true; action.onClick(); });
  box.replaceChildren(statusMark(state), makeElement("span", { className: "search-status-text", text }), ...(button ? [button] : []),
    ...(state === "loading" ? [makeElement("span", { className: "search-status-bar", "aria-hidden": "true" })] : []));
  showStatus(box);
  if (hideAfter) fadeStatus(box, hideAfter);
}

function searchStatus(state, result, detail = "") {
  if (restoringChoices) return;
  const box = document.getElementById("search-status");
  clearTimeout(statusTimer);
  const label = result.key || result.name;
  box.dataset.state = state;
  document.querySelector(".search-go")?.toggleAttribute("aria-busy", state === "loading");
  if (state === "loading") {
    box.replaceChildren(statusMark(state), makeElement("span", { className: "search-status-text", }, [
      makeElement("strong", { text: `Loading ${label}…` }),
      makeElement("span", { text: "Getting its prices, holdings and fee. This usually takes a few seconds, and a message here says when it is ready." })]),
      makeElement("span", { className: "search-status-bar", "aria-hidden": "true" }));
  } else if (state === "ready") {
    const open = makeElement("a", { href: "#markets", text: "Open it in Watchlist" });
    open.addEventListener("click", () => { box.hidden = true; });
    const entry = analysis.watch.get(result.key || result.name) || watchBySymbol(result.symbol), company = entry?.company, full = entry?.full;
    const settingsLink = makeElement("button", { type: "button", className: "status-link", text: "Open Settings" });
    settingsLink.addEventListener("click", () => { box.hidden = true; document.getElementById("toggle-controls")?.click(); });
    box.replaceChildren(statusMark(state), makeElement("span", { className: "search-status-text" }, [
      makeElement("strong", { text: company || full ? `Loaded: ${label} is in your list` : `Loaded: ${label} is in every chart` }),
      makeElement("span", { text: full ? `The analysis already has ${MAX_ANALYSED} investments, so it is in Settings but unticked. Untick another to swap it in.` : company
        ? "It is in the analysis like any other investment. Companies are not rated, as they have no fee or manager."
        : "It is now in Settings and included in every section of the analysis. Untick it in Settings to leave it out." })]),
      makeElement("span", { className: "status-links" }, company ? [open] : [settingsLink, open]));
    fadeStatus(box, 8000);
  } else {
    box.replaceChildren(statusMark(state), makeElement("span", { className: "search-status-text", text: usesSavedData() ? `${label} could not be loaded: ${detail}.` : `Yahoo couldn't load ${label}: ${detail}. Try again in a minute.` }));
    fadeStatus(box, 12000);
  }
  showStatus(box);
}

// The tracker an added fund is measured against: its peer group's yardstick when that is one of
// the project's own trackers, otherwise VWRP, the cheapest way to own the whole world.
// The tracker of the market an active fund invests in, read from its name: a US fund is judged against the S&P 500,
// not the whole world. First match wins, so "Global Technology" goes to the Nasdaq 100.
const MARKET_TRACKERS = [[/nasdaq|technology/i, "CNX1"], [/emerging|china|india/i, "VFEM"], [/s&p ?500|americ|\bu\.?s\.?\b|north america/i, "VUSA"]];

function defaultBenchmark(symbol) {
  const name = `${analysis.watch?.get(symbol)?.name || ""} ${analysis.screens?.[symbol]?.basic?.name || ""} ${analysis.screens?.[symbol]?.basic?.category || ""}`;
  const byMarket = MARKET_TRACKERS.find(([pattern, tracker]) => pattern.test(name) && analysis.prices[tracker])?.[1];
  if (byMarket) return byMarket;
  const group = typeof peerGroupFor === "function" ? PEER_GROUPS[peerGroupFor(symbol)] : null;
  const own = group && Object.keys(OWN_SYMBOLS).find((key) => OWN_SYMBOLS[key] === group.benchmark);
  return own && BENCHMARK_TRACKER_FEES[own] && analysis.prices[own] ? own : "VWRP";
}

// Take the reader to one of the two search bars and mark it, so it is obvious where to type.
function goToSearch(barName) {
  const report = document.getElementById("report");   // a search button inside the report closes it first
  if (report && !report.hidden && typeof closeReport === "function") closeReport();
  const bar = SEARCH_BARS.shares;   // one bar now searches every kind of investment
  const input = document.getElementById(bar.input);
  if (!input) return;
  if (typeof openPhoneSearch === "function") openPhoneSearch();   // on a phone the top bar search starts folded away
  input.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
  input.focus({ preventScroll: true });
  const wrap = input.closest(".search-wrap");
  wrap?.classList.add("is-nudged");
  setTimeout(() => wrap?.classList.remove("is-nudged"), 2400);
}

// The search button for any empty list or the overview nudge.
function searchButtons() {
  return makeElement("div", { className: "search-nudge-actions" }, [
    Object.assign(makeElement("button", { type: "button", className: "btn", text: "Search an investment" }), { onclick: () => goToSearch("shares") }),
  ]);
}

document.addEventListener("click", (event) => {
  const go = event.target.closest("[data-go-search]");
  if (!go) return;
  goToSearch(go.dataset.goSearch);
});

// On the overview, if nothing has been searched after a few seconds, show a short nudge to start.
(function nudgeFirstSearch() {
  const nudge = document.getElementById("search-nudge");
  if (!nudge) return;
  let typed = false;
  const searchedSomething = () => typed || (analysis.watch && analysis.watch.size > 0);
  for (const bar of Object.values(SEARCH_BARS)) {
    document.getElementById(bar.input)?.addEventListener("input", () => { typed = true; nudge.hidden = true; });
  }
  setTimeout(() => {
    const onOverview = !document.getElementById("view-overview")?.hidden;
    if (!searchedSomething() && onOverview && !document.getElementById("security-search")?.disabled) nudge.hidden = false;
  }, 8000);
})();

// One short nudge per page, worded for what that page does, while nothing has been searched.
const PAGE_NUDGES = {
  markets: "Your list holds only the starting trackers. Search for a fund, ETF, investment trust or company you own to see its price history, returns and holdings here.",
  compare: "You can compare the starting trackers now. Search for a fund, ETF, investment trust or company you own to put it head to head with them.",
};
function updateSearchNudges() {
  const empty = !(analysis.watch && analysis.watch.size);
  for (const [view, text] of Object.entries(PAGE_NUDGES)) {
    const slot = document.getElementById(`nudge-${view}`);
    if (!slot) continue;
    if (!empty) { slot.hidden = true; continue; }
    if (!slot.childElementCount) slot.replaceChildren(makeElement("p", { text }), searchButtons());
    slot.hidden = false;
  }
  const nudge = document.getElementById("search-nudge");
  if (nudge && !empty) nudge.hidden = true;
}
document.addEventListener("DOMContentLoaded", updateSearchNudges);
if (document.readyState !== "loading") setTimeout(updateSearchNudges, 0);

async function chooseResult(result) {
  closeResults();
  const nudge = document.getElementById("search-nudge");
  if (nudge) nudge.hidden = true;
  for (const bar of Object.values(SEARCH_BARS)) { const input = document.getElementById(bar.input); if (input) input.value = ""; }
  const have = alreadyHave(result);
  if (have?.kind === "own") {
    if (have.on) { searchNotice(`${result.name || have.key} is already in your list`, "It is one of the funds this site starts with, so there is nothing new to add."); return; }
    if (includedFunds().length >= MAX_ANALYSED) { searchNotice(`${result.name || have.key} is one of the site's funds`, `The analysis already has ${MAX_ANALYSED} investments. Untick one in Settings, then tick ${have.key}.`); return; }
    analysis.excluded.delete(have.key);
    analysis.removed.delete(have.key);   // searching for a removed investment brings it back
    if (typeof renderSettings === "function") renderSettings();
    refresh();
    searchNotice(`Loaded: ${result.name || have.key} is in every chart`, "It is one of the funds this site already loads, so it was switched on straight away. Untick it in Settings to leave it out.");
    return;
  }
  if (have?.kind === "watch") {
    const loaded = analysis.watch.get(have.key)?.quote;
    if (loaded) searchNotice(`${analysis.watch.get(have.key).name} is already in your list`, "You added it earlier, so it is not added twice.");
    else searchStatus("loading", analysis.watch.get(have.key));   // still on its way
    return;
  }
  if (analysis.watch.size >= MAX_ADDED) {
    searchNotice(`You have added ${MAX_ADDED}, the most at once`, "Remove one with the × beside its name under the search bars, then add this one. The limit keeps every chart and heatmap readable.");
    return null;
  }
  const key = readableName(result);
  analysis.watch.set(key, { ...result, key, quote: null, monthly: null, result });
  updateSearchNudges();
  renderWatchlist();
  searchStatus("loading", { ...result, name: key });
  try {
    const [data] = await Promise.all([
      getJson(`/api/security?symbol=${encodeURIComponent(result.symbol)}`),
      loadScreener(result.symbol, key),
    ]);
    if (!analysis.watch.has(key)) return;   // removed while it was loading
    analysis.watch.get(key).quote = data;
    if (analysis.source === "example") {
      startFresh();
      analysis.source = "live";
      analysis.live = { fetchedAt: timeLabel() };
    }
    applyLiveData(key, data, result.name);
    const isCompany = data.holdings && data.holdings.kind === "company";
    // Any fund you add is checked against a low cost tracker of its market, like Fundsmith and SMT, so it appears in the
    // fund ratings straight away. An index fund is marked as one: the comparison then shows what its fee and tracking cost.
    const addedSettings = analysis.fundSettings[key];
    const isTracker = /\bindex\b|tracker/i.test(result.name || "");
    if (!isCompany && addedSettings && !addedSettings.benchmark && /fund|trust/i.test(result.type || "")) addedSettings.benchmark = defaultBenchmark(key);
    analysis.watch.get(key).tracker = isTracker;
    // A Company joins the analysis like a fund (overlap, correlation, your Portfolio); it is simply not rated.
    const full = includedFunds().filter((fund) => fund !== key).length >= MAX_ANALYSED;
    if (full) analysis.excluded.add(key);
    analysis.watch.get(key).full = full;
    analysis.watch.get(key).company = isCompany;
    applyLivePrices();
    ensureSettings();
    renderSettings();
    runAnalysis();
    saveChoices();
    searchStatus("ready", { ...result, name: key });
  } catch (error) {
    if (analysis.watch.has(key)) analysis.watch.get(key).error = error.message;
    searchStatus("error", result, error.message);
  }
  renderWatchlist();
  return key;
}

function removeSecurity(key) {
  const symbol = key;
  analysis.watch.delete(key);
  updateSearchNudges();
  for (const store of [analysis.prices, analysis.fundSettings, analysis.series, analysis.holdings, analysis.sectorWeights]) delete store[symbol];
  analysis.yahooHoldings.delete(symbol);
  delete analysis.screens[symbol];
  for (const name of PORTFOLIO_NAMES) delete analysis.portfolios[name][symbol];
  if (analysis.portfolio) delete analysis.portfolio[symbol];
  renderWatchlist();
  renderSettings();
  runAnalysis();
  saveChoices();
}

function formatPrice(value, currency) {
  if (!Number.isFinite(value)) return "–";
  if (currency === "GBp" || currency === "GBX") return formatPrice(value / 100, "GBP");   // pence shown as pounds, like the charts
  const symbols = { GBP: "£", USD: "$", EUR: "€", JPY: "¥" };
  const digits = value >= 1000 ? 0 : 2;
  const number = value.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return symbols[currency] ? `${symbols[currency]}${number}` : `${number} ${currency}`;
}

function sparkline(points, previousClose) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", "0 0 200 44");
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("role", "img");
  const values = points.map((point) => point[1]);
  if (Number.isFinite(previousClose)) values.push(previousClose);
  const low = Math.min(...values), high = Math.max(...values), span = high - low || 1;
  const x = (i) => (i / Math.max(points.length - 1, 1)) * 200;
  const y = (value) => 40 - ((value - low) / span) * 36;
  if (Number.isFinite(previousClose)) {
    const base = document.createElementNS(svgNamespace, "line");
    for (const [attribute, attributeValue] of Object.entries({ x1: 0, x2: 200, y1: y(previousClose), y2: y(previousClose), class: "spark-base" })) base.setAttribute(attribute, attributeValue);
    svg.append(base);
  }
  const line = document.createElementNS(svgNamespace, "polyline");
  line.setAttribute("points", points.map((point, i) => `${x(i)},${y(point[1])}`).join(" "));
  line.setAttribute("class", "spark");
  line.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(line);
  const title = document.createElementNS(svgNamespace, "title");
  title.textContent = points.length ? `${points[0][0]} to ${points.at(-1)[0]} (dashed line: previous close)` : "No recent prices";
  svg.append(title);
  return svg;
}

// The row under the search bars, on every page: everything in the analysis, each with a remove button, then
// anything added that is in Watchlist only (companies), and the reset button. Always shown, so removing is always one click.
const MIN_ANALYSED = 2;   // overlap and correlation need at least two to compare
// Remove (the ×) takes an investment off the site: out of every chart and out of Settings, remembered next visit.
// Switch off (unticking in Settings) is the gentler one: it stays listed, ready to tick back.
// A removal can be undone for a few seconds; after that, search for it again (or Reset, for the starting trackers).
analysis.removed = analysis.removed || new Set();
function removeFromAnalysis(fund) {
  if (includedFunds().length <= MIN_ANALYSED) {
    pageStatus("error", `Keep at least ${MIN_ANALYSED} in the analysis, so there is something to compare. Add another first, then remove ${fund}.`, 6000);
    return;
  }
  if (analysis.watch.has(fund)) {
    const result = analysis.watch.get(fund).result;
    removeSecurity(fund);
    undoStatus(`${fund} removed.`, () => { if (result) chooseResult(result); });
    return;
  }
  analysis.excluded.add(fund);
  analysis.removed.add(fund);
  shownInSettings.delete(fund);
  if (typeof renderSettings === "function") renderSettings();
  refresh();
  undoStatus(`${fund} removed. Search for it to add it back later.`, () => {
    analysis.removed.delete(fund); analysis.excluded.delete(fund);
    if (typeof renderSettings === "function") renderSettings();
    refresh();
  });
}
function analysisChip(fund) {
  const entry = analysis.watch.get(fund);
  const fullName = entry?.name || (TRACKED_INDEX[fund] ? `${fund}, a ${TRACKED_INDEX[fund]} tracker` : fund);
  const state = entry?.error ? " (could not load)" : entry && !entry.quote ? " (loading)" : "";
  const remove = makeElement("button", { className: "added-remove", type: "button", "aria-label": `Remove ${fund}`, title: `Remove ${fund} from the analysis`, text: "×" });
  remove.addEventListener("click", () => removeFromAnalysis(fund));
  return makeElement("li", { className: "added-chip" + (entry && !entry.quote ? " is-loading" : "") }, [
    makeElement("span", { className: "swatch", style: `background:${fundColour(fund)}` }),
    makeElement("span", { text: fund + state, title: fullName }), remove]);
}
function watchOnlyChip(entry) {
  const remove = makeElement("button", { className: "added-remove", type: "button", "aria-label": `Remove ${entry.key}`, title: `Remove ${entry.key}`, text: "×" });
  remove.addEventListener("click", () => { removeSecurity(entry.key); pageStatus("ready", `${entry.key} removed.`, 4000); });
  return makeElement("li", { className: "added-chip watch-only" }, [
    makeElement("span", { className: "swatch", style: `background:${fundColour(entry.key)}` }),
    makeElement("span", { text: `${entry.key} (left out of the analysis)`, title: `${entry.name}. Tick it in Settings to put it back in every chart, or press × to remove it completely.` }),
    remove]);
}
function renderWatchlist() {
  const box = document.getElementById("watchlist");
  box.hidden = false;
  const included = includedFunds();
  const watchOnly = [...analysis.watch.values()].filter((entry) => !included.includes(entry.key));
  // A circular arrow before the words, so the button reads as "start again" at a glance.
  const resetIcon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  resetIcon.setAttribute("viewBox", "0 0 24 24"); resetIcon.setAttribute("aria-hidden", "true"); resetIcon.setAttribute("class", "reset-icon");
  resetIcon.innerHTML = '<path d="M3 12a9 9 0 1 0 3-6.7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M3 4v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';
  const changed = changedFromStart();
  const reset = makeElement("button", { type: "button", className: "reset-funds",
    title: changed ? "Remove everything you added and go back to VWRP, CNX1, VUSA, BOND and VFEM" : "Already on the starting five" },
    [resetIcon, makeElement("span", { text: "Reset" })]);
  reset.disabled = !changed;
  reset.addEventListener("click", resetChoices);
  box.replaceChildren(
    makeElement("span", { className: "added-label", text: `In your analysis, ${included.length} of ${MAX_ANALYSED}` }),
    makeElement("ul", { className: "added-list" }, [...included.map(analysisChip), ...watchOnly.map(watchOnlyChip)]), reset);
  if (typeof updateExampleLines === "function") updateExampleLines();
}

async function refreshQuotes() {
  if (usesSavedData() || document.hidden || !analysis.watch.size) return;   // saved prices only change each morning
  await Promise.all([...analysis.watch.values()].filter((entry) => entry.quote).map(async (entry) => {
    try { entry.quote = { ...entry.quote, ...(await getJson(`/api/quote?symbol=${encodeURIComponent(entry.symbol)}`, { quiet: true })) }; }
    catch { /* keep the last good quote; the next refresh tries again */ }
  }));
  renderWatchlist();
}
setInterval(refreshQuotes, QUOTE_REFRESH_MS);
document.addEventListener("visibilitychange", () => { if (!document.hidden) refreshQuotes(); });

document.getElementById("read-legal")?.addEventListener("click", () => {
  document.querySelector(".foot-legal")?.scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "start" });
});

// The examples line stays under each search bar. Examples you have already added drop out of it, and once all of
// them are in, it says what else you can search for instead.
const exampleLines = new Map();   // line -> { lead, buttons }, read once from the page
function exampleAdded(query) {
  const wanted = query.toLowerCase();
  const inWatch = [...analysis.watch.values()].some((entry) => [entry.name, entry.key, entry.result?.name].some((name) => (name || "").toLowerCase().includes(wanted)));
  const ownKey = wanted.split(" ")[0].toUpperCase();   // e.g. "fundsmith equity" -> FUNDSMITH, one of the site's own funds
  return inWatch || (fundNames().includes(ownKey) && !analysis.excluded.has(ownKey));
}
function updateExampleLines() {
  for (const [barName, bar] of Object.entries(SEARCH_BARS)) {
    const line = document.getElementById(bar.input)?.closest(".search-field")?.querySelector(".field-examples");
    if (!line || line.dataset.offline) continue;
    // The whole sentence before "such as", even if parts of it have been wrapped (defined terms), not just the first text piece.
    if (!exampleLines.has(line)) exampleLines.set(line, { lead: line.dataset.lead || line.textContent.split("such as")[0].trim(), buttons: [...line.querySelectorAll("button[data-query]")] });
    const { lead, buttons } = exampleLines.get(line);
    const left = buttons.filter((button) => !exampleAdded(button.dataset.query));
    line.hidden = false;
    if (!left.length) {
      line.replaceChildren(barName === "funds" ? "Type any other UK fund's name and press Enter to add it." : "All four examples are in. Type any other fund, ETF, trust or company and press Enter to add it.");
      continue;
    }
    if (line.dataset.lead) {   // the main search: the lead sentence, then a row of labelled examples
      line.replaceChildren(makeElement("span", { className: "ex-lead", text: lead }),
        makeElement("span", { className: "ex-row" }, [makeElement("span", { className: "ex-try", text: "Examples" }), ...left]));
      continue;
    }
    const parts = [`${lead} such as `];
    left.forEach((button, n) => { if (n) parts.push(n === left.length - 1 ? " or " : ", "); parts.push(button); });
    line.replaceChildren(...parts);
  }
}
for (const bar of Object.values(SEARCH_BARS)) document.getElementById(bar.input)?.addEventListener("input", updateExampleLines);


/* What you have added and ticked is kept in this browser, so a refresh puts it back. */
const CHOICES_KEY = "fund-overlap-choices";
function changedFromStart() {
  const starting = new Set(STARTING_OFF);
  return analysis.watch.size > 0 || analysis.removed.size > 0 || analysis.excluded.size !== starting.size || [...starting].some((fund) => !analysis.excluded.has(fund));
}
function saveChoices() {
  if (restoringChoices) return;
  try {
    const added = [...analysis.watch.values()].filter((entry) => entry.result && !entry.error).map((entry) => entry.result);
    localStorage.setItem(CHOICES_KEY, JSON.stringify({ added, excluded: [...analysis.excluded], removed: [...analysis.removed] }));
  } catch { /* remembering is only a convenience */ }
}
async function restoreChoices(snapshot = null) {
  let saved = snapshot;
  renderWatchlist();   // the analysis row is there from the start, even before anything is added
  if (!saved) try { saved = JSON.parse(localStorage.getItem(CHOICES_KEY)); } catch { return; }
  if (!saved || !Array.isArray(saved.added)) return;
  const toAdd = saved.added.filter((result) => result?.symbol && !watchBySymbol(result.symbol)).slice(0, MAX_ADDED);
  if (toAdd.length) pageStatus("loading", `Putting back the ${toAdd.length === 1 ? "fund, stock or ETF" : `${toAdd.length} investments`} you added.`);
  restoringChoices = true;
  try {
    for (const result of toAdd) await chooseResult(result);
    analysis.excluded.clear();
    for (const fund of saved.excluded || []) if (fundNames().includes(fund)) analysis.excluded.add(fund);
    analysis.removed.clear();
    for (const fund of saved.removed || []) if (fundNames().includes(fund)) { analysis.removed.add(fund); analysis.excluded.add(fund); }
    renderSettings();
    renderWatchlist();
    runAnalysis();
  } finally { restoringChoices = false; }
  if (toAdd.length && !snapshot) pageStatus("ready", "Your investments from last time are back.", 4000);
  saveChoices();
}
function resetChoices() {
  const before = { added: [...analysis.watch.values()].filter((entry) => entry.result && !entry.error).map((entry) => entry.result),
    excluded: [...analysis.excluded], removed: [...analysis.removed] };
  restoringChoices = true;
  try { for (const key of [...analysis.watch.keys()]) removeSecurity(key); } finally { restoringChoices = false; }
  startingExclusions();
  analysis.removed.clear();
  shownInSettings.clear();
  renderSettings();
  renderWatchlist();
  runAnalysis();
  saveChoices();
  undoStatus("Back to the starting five trackers.", () => restoreChoices(before).then(() => pageStatus("ready", "Your list is back as it was.", 4000)));
}
