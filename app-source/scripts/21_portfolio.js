/* My Portfolio: what you actually own, in pounds, kept apart from the investments you are only looking at.
   Holdings are { investment: amount in pounds }. Weights follow from the amounts. Saved in this browser, and
   shareable as a link (the holdings travel in the address, nothing is stored on a server). */

// `var`, not const: Settings draws the Overview summary before this file has run, so these must exist from the start.
var PORTFOLIO_STORE = "fund-overlap-portfolio-v2";   // v2: you build your own; earlier test data is not carried over
// Starting points, as shares of the amount invested. Every investment named here is one the site always loads.
var PORTFOLIO_TEMPLATES = [
  { id: "global", name: "One global tracker", note: "Everything in a world tracker", mix: { VWRP: 1 } },
  { id: "sixty", name: "60/40 shares and gilts", note: "A classic balanced mix", mix: { VWRP: 0.6, BOND: 0.4 } },
  { id: "us-tilt", name: "Global with a US tilt", note: "World tracker, extra US, some emerging markets", mix: { VWRP: 0.6, VUSA: 0.3, VFEM: 0.1 } },
  { id: "active", name: "Tracker plus active funds", note: "A tracker core with two well known active funds", mix: { VWRP: 0.5, FUNDSMITH: 0.25, SMT: 0.25 } },
  { id: "blank", name: "Start blank", note: "Add what you own yourself", mix: {} },
];
var DEFAULT_TEMPLATE = "us-tilt";

analysis.portfolio = {};   // you build your own; the templates are optional shortcuts
var portfolioTemplate = null;
try {
  const saved = JSON.parse(localStorage.getItem(PORTFOLIO_STORE) || "null");
  if (saved?.holdings && typeof saved.holdings === "object") { analysis.portfolio = saved.holdings; portfolioTemplate = saved.template || null; }
} catch { /* a fresh start is fine */ }

function savePortfolio() {
  try { localStorage.setItem(PORTFOLIO_STORE, JSON.stringify({ holdings: analysis.portfolio, template: portfolioTemplate })); } catch { /* remembering is a convenience */ }
}
function templateHoldings(id, amount) {
  const template = PORTFOLIO_TEMPLATES.find((item) => item.id === id) || PORTFOLIO_TEMPLATES[0];
  return Object.fromEntries(Object.entries(template.mix).map(([key, share]) => [key, Math.round(share * amount)]));
}
// The holdings in pounds, including any whose prices have not loaded yet.
function portfolioHoldings() {
  if (!analysis.portfolio) analysis.portfolio = {};
  return analysis.portfolio;
}
// Your Portfolio is a split of the header's "Amount invested": its total always equals that amount. Adding, typing or
// removing a holding rescales the others; typing a new amount in the header scales every holding to it.
function scalePortfolioToAmount() {
  const total = portfolioTotal(), target = currentAmount();
  if (!total || Math.round(total) === Math.round(target)) return;
  for (const key of Object.keys(analysis.portfolio)) analysis.portfolio[key] = Math.round(analysis.portfolio[key] * target / total);
  savePortfolio(); renderMixer();
  if (currentView === "portfolio") renderPortfolioPage();
}
for (const id of ["amount-input", "set-start"]) document.getElementById(id)?.addEventListener("input", () => setTimeout(scalePortfolioToAmount, 0));
// Holdings that can be analysed: those with prices and an amount above nothing.
function portfolioMembers() { return Object.entries(portfolioHoldings()).filter(([key, amount]) => amount > 0 && analysis.prices[key]).map(([key]) => key); }
function portfolioTotal() { return portfolioMembers().reduce((sum, key) => sum + portfolioHoldings()[key], 0); }
// Each holding's share of the money, adding up to 1.
function portfolioWeights() {
  const total = portfolioTotal();
  return Object.fromEntries(portfolioMembers().map((key) => [key, total ? portfolioHoldings()[key] / total : 0]));
}
// A new holding starts at a tenth of the amount invested (the whole of it if it is the first); the others make room.
function newHoldingAmount() { return portfolioTotal() ? Math.round(currentAmount() * 0.1) : currentAmount(); }
function labelOf(key) { return analysis.watch?.get(key)?.name || liveStatus?.fund_names?.[key] || key; }
function setHolding(key, amount) {
  const holdings = portfolioHoldings(), target = currentAmount();
  const chosen = Math.max(0, Math.min(target, Math.round(amount)));
  const others = Object.keys(holdings).filter((other) => other !== key && holdings[other] > 0);
  const othersTotal = others.reduce((sum, other) => sum + holdings[other], 0);
  if (chosen > 0) holdings[key] = others.length ? chosen : target; else delete holdings[key];   // a single holding is the whole amount
  const room = target - (holdings[key] || 0);
  others.forEach((other) => { holdings[other] = othersTotal ? Math.round(holdings[other] / othersTotal * room) : Math.round(room / others.length); });
  portfolioTemplate = null;
  portfolioChanged();
}
// Scale a set of pounds so they add up to the amount invested (imports and shared links).
function scaledToAmount(holdings) {
  const total = Object.values(holdings).reduce((sum, value) => sum + value, 0), target = currentAmount();
  return Object.fromEntries(Object.entries(holdings).map(([key, value]) => [key, total ? Math.round(value / total * target) : 0]));
}
function portfolioChanged() {
  savePortfolio();
  renderMixer();
  if (currentView === "portfolio") renderPortfolioPage();
  refresh();
}

/* The allocation bar: one coloured segment per holding. Drag a divider to move money between its neighbours; the
   divider follows the pointer exactly, amounts update as you drag, and the analysis re-runs once you let go. */
function allocationBar(keys, interactive) {
  const holdings = portfolioHoldings();
  const total = keys.reduce((sum, key) => sum + holdings[key], 0) || 1;
  const shares = keys.map((key) => holdings[key] / total);
  const bar = makeElement("div", { className: `alloc-bar${interactive ? " is-interactive" : ""}`, role: interactive ? "group" : "img",
    "aria-label": interactive ? "Your Portfolio's mix. Drag a divider, or focus it and use the arrow keys, to move money between neighbours." : `Your Portfolio's mix: ${keys.map((key, i) => `${key} ${percent(shares[i], 0)}`).join(", ")}` });
  const segments = keys.map((key, i) => makeElement("div", { className: "alloc-seg", style: `width:${shares[i] * 100}%;background:${fundColour(key)}`, title: `${labelOf(key)}: ${pounds(holdings[key])}` },
    [makeElement("span", { className: "alloc-name", text: key }), makeElement("span", { className: "alloc-share", text: percent(shares[i], 0) })]));
  bar.append(...segments);
  if (!interactive || keys.length < 2) return bar;
  const place = () => { let edge = 0; dividers.forEach((divider, i) => { edge += shares[i]; divider.style.left = `${edge * 100}%`; divider.setAttribute("aria-valuenow", String(Math.round(edge * 100))); }); };
  const paint = (i) => [i, i + 1].forEach((j) => {
    segments[j].style.width = `${shares[j] * 100}%`;
    segments[j].querySelector(".alloc-share").textContent = percent(shares[j], 0);
    segments[j].title = `${labelOf(keys[j])}: ${pounds(shares[j] * total)}`;
    document.querySelectorAll(`[data-holding-amount="${CSS.escape(keys[j])}"]`).forEach((input) => { if (document.activeElement !== input) input.value = Math.round(shares[j] * total).toLocaleString("en-GB"); });
    document.querySelectorAll(`[data-holding-share="${CSS.escape(keys[j])}"]`).forEach((cell) => { cell.textContent = percent(shares[j], 1); });
  });
  const move = (i, edge) => {   // edge: where divider i should sit, as a share of the whole bar
    const start = shares.slice(0, i).reduce((sum, share) => sum + share, 0), end = start + shares[i] + shares[i + 1];
    const clamped = Math.min(end, Math.max(start, edge));
    shares[i] = clamped - start; shares[i + 1] = end - clamped;
    paint(i); place();
  };
  const commit = () => {
    portfolioTemplate = null;
    keys.forEach((key, i) => { analysis.portfolio[key] = Math.round(shares[i] * total); });
    savePortfolio(); refresh();
    if (currentView === "portfolio") renderPortfolioAnalysis();
  };
  const dividers = keys.slice(0, -1).map((key, i) => {
    const divider = makeElement("button", { type: "button", className: "alloc-divider", role: "slider", "aria-valuemin": "0", "aria-valuemax": "100",
      "aria-label": `Move money between ${keys[i]} and ${keys[i + 1]}` });
    divider.addEventListener("pointerdown", (event) => {
      event.preventDefault(); divider.setPointerCapture(event.pointerId); bar.classList.add("is-dragging");
      const box = bar.getBoundingClientRect();
      const onMove = (moveEvent) => move(i, (moveEvent.clientX - box.left) / box.width);
      const onUp = () => { divider.removeEventListener("pointermove", onMove); bar.classList.remove("is-dragging"); commit(); };
      divider.addEventListener("pointermove", onMove);
      divider.addEventListener("pointerup", onUp, { once: true });
      divider.addEventListener("pointercancel", onUp, { once: true });
    });
    divider.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 0.05 : 0.01;
      const now = shares.slice(0, i + 1).reduce((sum, share) => sum + share, 0);
      if (event.key === "ArrowLeft" || event.key === "ArrowDown") { move(i, now - step); event.preventDefault(); }
      else if (event.key === "ArrowRight" || event.key === "ArrowUp") { move(i, now + step); event.preventDefault(); }
    });
    divider.addEventListener("keyup", (event) => { if (/^Arrow/.test(event.key)) commit(); });
    return divider;
  });
  bar.append(...dividers);
  place();
  return bar;
}

// Overview: a compact summary of the Portfolio with a link to its own page.
function renderMixer() {
  const box = document.getElementById("mixer");
  if (!box || !PORTFOLIO_TEMPLATES) return;   // not set up yet: the first full run draws it
  const keys = portfolioMembers(), holdings = portfolioHoldings();
  const tabs = document.getElementById("portfolio-tabs");
  if (tabs) tabs.replaceChildren(makeElement("a", { className: keys.length ? "btn" : "btn btn-primary", href: "#portfolio", text: keys.length ? "Edit your Portfolio" : "Build your Portfolio" }));
  box.replaceChildren(keys.length ? allocationBar(keys, false) : makeElement("p", { className: "empty", text: "You haven't built your Portfolio yet. Add what you own, in pounds, and every section here uses it." }),
    makeElement("ul", { className: "portfolio-summary" }, keys.map((key) => makeElement("li", {}, [
      makeElement("span", { className: "swatch", style: `background:${fundColour(key)}` }), makeElement("span", { className: "ps-name", text: labelOf(key) }),
      makeElement("span", { className: "ps-amount", text: pounds(holdings[key]) })]))));
  const total = document.getElementById("mixer-total");
  if (total) total.textContent = keys.length ? `Total ${pounds(portfolioTotal())} across ${keys.length} investment${keys.length === 1 ? "" : "s"}.` : "";
}

/* The My Portfolio page */
let renderedMembers = "";   // which holdings had prices when the editor was last drawn
function renderPortfolioPage() {
  const page = document.getElementById("portfolio-editor");
  if (!page || !PORTFOLIO_TEMPLATES) return;   // opened before this file ran: drawn at the end of it instead
  renderedMembers = portfolioMembers().join("|");
  const holdings = portfolioHoldings();
  const keys = portfolioMembers();
  const waiting = Object.keys(holdings).filter((key) => !analysis.prices[key] && holdings[key] > 0);

  const templates = makeElement("div", { className: "template-row", role: "group", "aria-label": "Start from a template" }, PORTFOLIO_TEMPLATES.map((template) => {
    // Each card previews its mix: a slim bar in the funds' own colours, then the funds and their shares.
    const mix = Object.entries(template.mix);
    const preview = makeElement("span", { className: "template-bar", "aria-hidden": "true" }, mix.length
      ? mix.map(([key, share]) => makeElement("i", { style: `width:${share * 100}%;background:${fundColour(key)}` }))
      : [makeElement("i", { className: "template-bar-empty" })]);
    const legend = makeElement("span", { className: "template-mix" }, mix.length
      ? mix.map(([key, share]) => makeElement("span", {}, [makeElement("span", { className: "swatch", style: `background:${fundColour(key)}` }), `${key} ${Math.round(share * 100)}%`]))
      : [makeElement("span", { text: "Nothing yet" })]);
    const button = makeElement("button", { type: "button", className: "template-button", "aria-pressed": String(portfolioTemplate === template.id) },
      [preview, makeElement("strong", { text: template.name }), makeElement("span", { className: "template-note", text: template.note }), legend]);
    button.addEventListener("click", () => {
      const before = { holdings: { ...analysis.portfolio }, template: portfolioTemplate };
      analysis.portfolio = templateHoldings(template.id, readSettings().start || 10000);
      portfolioTemplate = template.id; portfolioChanged();
      undoStatus(`${template.name}: ${pounds(readSettings().start || 10000)} set out as the template.`, () => {
        analysis.portfolio = before.holdings; portfolioTemplate = before.template; portfolioChanged();
      });
    });
    return button;
  }));

  const rows = keys.map((key) => {
    const input = makeElement("input", { type: "text", inputmode: "decimal", className: "holding-amount", value: Math.round(holdings[key]).toLocaleString("en-GB"),
      "aria-label": `Amount in ${labelOf(key)}, in pounds`, "data-holding-amount": key });
    input.addEventListener("change", () => { const value = Number(input.value.replace(/[£,\s]/g, "")); if (Number.isFinite(value) && value >= 0) setHolding(key, value); else input.value = Math.round(holdings[key]).toLocaleString("en-GB"); });
    const remove = makeElement("button", { type: "button", className: "added-remove", text: "×", "aria-label": `Remove ${key} from your Portfolio`, title: `Remove ${key}` });
    remove.addEventListener("click", () => {
      const before = { holdings: { ...analysis.portfolio }, template: portfolioTemplate };
      setHolding(key, 0);
      undoStatus(`${labelOf(key)} removed from your Portfolio.`, () => { analysis.portfolio = before.holdings; portfolioTemplate = before.template; portfolioChanged(); });
    });
    return makeElement("tr", {}, [
      makeElement("td", {}, [makeElement("span", { className: "swatch", style: `background:${fundColour(key)}` }), makeElement("span", { className: "holding-name", text: labelOf(key) }),
        labelOf(key) !== key ? makeElement("span", { className: "muted holding-key", text: ` ${key}` }) : null].filter(Boolean)),
      makeElement("td", { className: "holding-input-cell" }, [makeElement("span", { className: "pound", text: "£" }), input]),
      makeElement("td", { className: "num", "data-holding-share": key, text: percent(holdings[key] / (portfolioTotal() || 1), 1) }),
      makeElement("td", {}, [remove])]);
  });
  const table = makeElement("div", { className: "table-wrap" }, makeElement("table", { className: "data-table holdings-table" }, [
    makeElement("tr", {}, ["Investment", "Amount", "Share", ""].map((head) => makeElement("th", { text: head }))), ...rows,
    makeElement("tr", { className: "holdings-total" }, [makeElement("td", { text: "Total" }), makeElement("td", { text: pounds(portfolioTotal()) }), makeElement("td", { text: keys.length ? "100%" : "–" }), makeElement("td")])]));

  // Add: one click for anything already loaded, or a search for anything else.
  const loaded = fundNames().filter((key) => analysis.prices[key] && !keys.includes(key));
  const quick = makeElement("div", { className: "quick-add", role: "group", "aria-label": "Add one of the loaded investments" }, loaded.map((key) => {
    const button = makeElement("button", { type: "button", className: "quick-add-button", title: `Add ${labelOf(key)}` }, [makeElement("span", { className: "plus", text: "+", "aria-hidden": "true" }),
      makeElement("span", { className: "swatch", style: `background:${fundColour(key)}` }), key]);
    button.addEventListener("click", () => setHolding(key, newHoldingAmount()));
    return button;
  }));
  const search = portfolioSearch();

  const share = makeElement("button", { type: "button", className: "btn", text: "Copy a link to this Portfolio" });
  share.addEventListener("click", async () => {
    const link = portfolioLink();
    try { await navigator.clipboard.writeText(link); pageStatus("ready", "Link copied. Anyone who opens it sees this Portfolio and its analysis; nothing is stored on a server.", 6000); }
    catch { window.prompt("Copy this link:", link); }
  });

  page.replaceChildren(
    makeElement("section", { className: "card portfolio-editor-card" }, [
      makeElement("div", { className: "card-head" }, [makeElement("div", {}, [makeElement("h2", { text: keys.length ? `Your Portfolio: ${pounds(portfolioTotal())}` : "Your Portfolio" }),
        makeElement("p", { className: "caption", text: `Split your ${pounds(currentAmount())} across what you own. Type an amount or drag a divider; the others make room, so the total always matches the amount invested.` })]), share]),
      keys.length ? allocationBar(keys, true) : null,
      waiting.length ? makeElement("p", { className: "muted", text: `Loading 10 years of prices from Yahoo Finance for ${waiting.join(", ")}. The analysis below includes ${waiting.length === 1 ? "it" : "them"} once ${waiting.length === 1 ? "it arrives" : "they arrive"}.` }) : null,
      keys.length ? table : null,
      makeElement("div", { className: `editor-group${keys.length ? "" : " start-here"}`, id: "portfolio-add" }, [makeElement("h3", {}, [
        "Add a holding", keys.length ? null : makeElement("span", { className: "pick-badge", text: "Start here" })]),
        makeElement("div", { className: "add-row" }, [search, quick])]),
      (() => {   // templates: open while the Portfolio is empty, tucked away once you have built one
        const group = makeElement("details", { className: "editor-group template-group" }, [makeElement("summary", { text: "Or start from a template" }), templates]);
        group.open = !keys.length;
        return group;
      })(),
      makeElement("div", { className: "editor-group" }, [portfolioImport()]),
    ].filter(Boolean)));
  renderPortfolioAnalysis();
}

// Search for any fund, ETF, trust or company and add it to the Portfolio (it joins the analysis list too).
function portfolioSearch() {
  const wrap = makeElement("div", { className: "portfolio-search" });
  const input = makeElement("input", { type: "search", placeholder: "Search for something you own", "aria-label": "Search for an investment to add to your Portfolio", autocomplete: "off" });
  const list = makeElement("ul", { className: "compare-results", role: "listbox", hidden: "" });
  let timer = 0;
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < 2) { list.hidden = true; return; }
    timer = setTimeout(async () => {
      try {
        const found = await getJson(`/api/search?q=${encodeURIComponent(query)}`, { quiet: true });
        if (input.value.trim() !== query) return;
        const results = (found.results || []).filter((result) => SEARCH_BARS.shares.keep(result)).slice(0, 8);
        list.replaceChildren(...(results.length ? results.map((result) => {
          const item = makeElement("li", { role: "option" }, [makeElement("strong", { text: result.name }), makeElement("span", { text: ` ${result.symbol}, ${result.type}` })]);
          item.addEventListener("mousedown", async (event) => {
            event.preventDefault(); list.hidden = true; input.value = "";
            const key = (watchBySymbol(result.symbol)?.key) || await chooseResult(result);
            if (key) setHolding(key, newHoldingAmount());
          });
          return item;
        }) : [makeElement("li", { className: "compare-empty", text: "No funds, ETFs, trusts or companies match." })]));
        list.hidden = false;
      } catch (error) {
        list.replaceChildren(makeElement("li", { className: "compare-empty" }, [`Search failed. ${plainError(error)} `, retryButton(() => input.dispatchEvent(new Event("input")))]));
        list.hidden = false;
      }
    }, 250);
  });
  input.addEventListener("blur", () => setTimeout(() => { list.hidden = true; }, 150));
  wrap.append(input, list);
  return wrap;
}

/* Import: paste or upload a holdings list, one "name or ticker, value" per line, as most platforms can export. */
function portfolioImport() {
  const panel = makeElement("details", { className: "portfolio-import" });
  const area = makeElement("textarea", { rows: "6", spellcheck: "false", placeholder: "VWRP, 6000\nFundsmith Equity, 2500\nApple, 800", "aria-label": "Holdings to import, one per line: name or ticker, value in pounds" });
  const file = makeElement("input", { type: "file", accept: ".csv,.txt", "aria-label": "Upload a holdings file" });
  const go = makeElement("button", { type: "button", className: "btn btn-primary", text: "Replace my Portfolio with these" });
  const note = makeElement("p", { className: "muted" });
  file.addEventListener("change", async () => { if (file.files[0]) area.value = await file.files[0].text(); });
  go.addEventListener("click", async () => {
    // "name, value": the name runs up to the first separator that is followed only by a number, so "£5,000" stays whole.
    const wanted = area.value.split(/\r?\n/).map((line) => line.replace(/"/g, "").match(/^\s*(.+?)\s*[,;\t]\s*£?\s*([\d][\d,]*(?:\.\d+)?)\s*$/))
      .filter(Boolean).map(([, name, value]) => ({ name, amount: Number(value.replace(/,/g, "")) }))
      .filter((line) => Number.isFinite(line.amount) && line.amount > 0);
    if (!wanted.length) { note.textContent = "No lines read. Each line needs a name or ticker, then a value in pounds."; return; }
    go.disabled = true; note.textContent = `Matching ${wanted.length} holdings…`;
    const holdings = {}, missed = [];
    for (const line of wanted) {
      const key = await matchInvestment(line.name);
      if (key) holdings[key] = (holdings[key] || 0) + line.amount; else missed.push(line.name);
    }
    go.disabled = false;
    analysis.portfolio = scaledToAmount(holdings); portfolioTemplate = null; portfolioChanged();
    note.textContent = missed.length ? `Imported ${Object.keys(holdings).length}, in the same proportions across your ${pounds(currentAmount())}. Not found: ${missed.join(", ")}. Search for them above.` : `Imported ${Object.keys(holdings).length} holdings, in the same proportions across your ${pounds(currentAmount())}.`;
  });
  panel.append(makeElement("summary", { text: "Import a holdings list" }),
    makeElement("p", { className: "caption", text: "Paste from your platform's holdings export, or upload it as a CSV: one holding per line, a name or ticker and its value in pounds. Nothing leaves this browser except the searches to find each one." }),
    area, makeElement("div", { className: "import-actions" }, [file, go]), note);
  return panel;
}

// The investment a name or ticker means: one already loaded, else the best search result (which then loads).
async function matchInvestment(text) {
  const wanted = text.toLowerCase();
  const words = wanted.split(/\s+/).filter(Boolean);
  const known = fundNames().find((key) => key.toLowerCase() === wanted || labelOf(key).toLowerCase() === wanted
    || (analysis.watch?.get(key)?.symbol || "").toLowerCase().split(".")[0] === wanted)
    || fundNames().find((key) => words.every((word) => `${key} ${labelOf(key)}`.toLowerCase().includes(word)));   // "Fundsmith Equity" finds Fundsmith Equity I Acc
  if (known) return known;
  try {
    const found = await getJson(`/api/search?q=${encodeURIComponent(text)}`, { quiet: true });
    const result = (found.results || []).find((item) => SEARCH_BARS.shares.keep(item));
    if (!result) return null;
    return watchBySymbol(result.symbol)?.key || await chooseResult(result);
  } catch { return null; }
}

/* Shareable link: the holdings in the address (?p=KEY~amount|$SYMBOL~amount). Searched investments travel by Yahoo symbol. */
function portfolioLink() {
  const holdings = portfolioHoldings();
  const parts = Object.entries(holdings).filter(([, amount]) => amount > 0).map(([key, amount]) => {
    const symbol = analysis.watch?.get(key)?.symbol;
    return `${symbol ? "$" + symbol : key}~${Math.round(amount)}`;
  });
  const link = new URL(location.href);
  link.search = `?p=${encodeURIComponent(parts.join("|"))}`; link.hash = "portfolio";
  return link.href;
}
async function applySharedPortfolio() {
  const shared = new URLSearchParams(location.search).get("p");
  if (!shared) return;
  const holdings = {};
  for (const part of shared.split("|")) {
    const [id, amount] = part.split("~");
    const value = Number(amount);
    if (!id || !Number.isFinite(value) || value <= 0) continue;
    let key = id;
    if (id.startsWith("$")) {
      const symbol = id.slice(1);
      key = watchBySymbol(symbol)?.key || await chooseResult({ symbol, name: symbol, type: "Equity", exchange: "" });
    }
    if (key) holdings[key] = value;
  }
  const clean = new URL(location.href); clean.search = "";
  history.replaceState(null, "", clean.href);   // applied once: a reload keeps any changes made since
  if (Object.keys(holdings).length) {
    analysis.portfolio = scaledToAmount(holdings); portfolioTemplate = null; portfolioChanged();
    pageStatus("ready", "Showing the Portfolio from the link you opened. Change it freely; your own saved Portfolio is replaced only in this browser.", 7000);
  }
}
const restoreChoicesBeforePortfolio = restoreChoices;
restoreChoices = async function (snapshot = null) { await restoreChoicesBeforePortfolio(snapshot); if (!snapshot) await applySharedPortfolio(); renderMixer(); };   // a snapshot is an Undo, not a page load

/* The page's analysis */
// The biggest fall from a high point, from monthly returns.
function worstFall(returns) {
  let value = 1, peak = 1, worst = 0;
  for (const monthReturn of returns) { value *= 1 + monthReturn; peak = Math.max(peak, value); worst = Math.min(worst, value / peak - 1); }
  return worst;
}
function portfolioReturns(weights) {
  const names = Object.keys(weights);
  if (!names.length) return null;
  const { months, returns } = monthlyReturns(names);
  if (months.length < 13) return null;
  return { months, mix: months.map((_, i) => names.reduce((sum, name) => sum + weights[name] * returns[name][i], 0)) };   // rebalanced monthly
}
function portfolioStats(weights) {
  const result = portfolioReturns(weights);
  if (!result) return null;
  const fees = Object.entries(weights).reduce((sum, [key, weight]) => sum + weight * (isCompany(key) ? 0 : analysis.fundSettings[key]?.ocf || 0), 0);
  const through = lookThrough(weights);
  return { ...result, yearly: annualisedReturn(result.mix), volatility: standardDeviation(result.mix) * Math.sqrt(12), fall: worstFall(result.mix), fees,
    topTen: [...through].sort((a, b) => b.weight - a.weight).slice(0, 10).reduce((sum, holding) => sum + holding.weight, 0) };
}

function portfolioReplay() {
  const meta = { id: "portfolio-replay", section: "My Portfolio · Looking back", title: "How has this mix behaved in the past?" };
  const weights = portfolioWeights();
  const mine = portfolioReturns(weights);
  if (!mine) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months of prices that every holding shares.");
  const total = portfolioTotal();
  const world = analysis.prices.VWRP ? portfolioReturns({ VWRP: 1 }) : null;
  const months = world ? mine.months.filter((month) => world.months.includes(month)) : mine.months;
  const pick = (series) => months.map((month) => series.mix[series.months.indexOf(month)]);
  const myReturns = pick(mine), worldReturns = world ? pick(world) : null;
  const grow = (returns) => returns.reduce((path, monthReturn) => { path.push(path.at(-1) * (1 + monthReturn)); return path; }, [total]);
  const myPath = grow(myReturns), worldPath = worldReturns ? grow(worldReturns) : null;
  const myYearly = annualisedReturn(myReturns), worldYearly = worldReturns ? annualisedReturn(worldReturns) : NaN;
  analysis.kpi.replay = { years: months.length / 12, yearly: myYearly, worst: -worstFall(myReturns) };
  return finding({
    ...meta,
    intro: "A backtest: your current mix applied to real past prices, as if you had held it all along. It shows the ups and downs this mix has been through, which a single average hides. It says nothing about what happens next.",
    stats: [{ label: `Your mix after ${Math.round(months.length / 12)} years`, value: pounds(myPath.at(-1)) }, { label: "A year", value: percent(myYearly, 1) },
      { label: "Worst fall", value: signedPercent(worstFall(myReturns), 0) }, worldPath ? { label: "VWRP alone", value: pounds(worldPath.at(-1)) } : null],
    headline: [`Over the last ${fixed(months.length / 12, 1)} years, ${pounds(total)} held in this mix would have grown to `, [pounds(myPath.at(-1))],
      `, an average of ${percent(myYearly, 1)} a year. On the way it fell as much as ${percent(-worstFall(myReturns), 0)} from a high point.`,
      worldPath ? ` For comparison, the same money in a single world tracker (VWRP) would have reached ${pounds(worldPath.at(-1))} (${percent(worldYearly, 1)} a year, worst fall ${percent(-worstFall(worldReturns), 0)}).` : ""],
    figure: [
      makeElement("h3", { text: `Value of ${pounds(total)} in your mix${worldPath ? " and in VWRP alone" : ""}` }),
      legend([{ name: "Your Portfolio", colour: "var(--accent)" }, ...(worldPath ? [{ name: "VWRP alone", colour: "var(--muted)" }] : [])]),
      lineChart({ series: [{ name: "Your Portfolio", values: myPath, colour: "var(--accent)", width: 2 }, ...(worldPath ? [{ name: "VWRP alone", values: worldPath, colour: "var(--muted)", width: 1.5, dashed: true }] : [])],
        tipLabel: (i) => (i ? monthLabel(months[i - 1]) : "Start"), tipFormat: pounds,
        xLabels: ["Start", ...months].map((month, i) => (i && /-01$/.test(month) && Number(month.slice(0, 4)) % 2 === 0 ? month.slice(0, 4) : undefined)),
        yFormat: (value) => compactPounds(value) }),
      noteBox("How to read this", [
        "A backtest takes today's mix and runs it through history: real monthly prices in pounds, dividends included, with the mix reset to your weights every month (rebalancing).",
        "The worst fall is the biggest drop from a high point to a later low. It shows how bumpy the ride was, which the average return alone does not.",
        "It only covers the months every holding has prices for, so a holding with a short history shortens it.",
        "Past returns are not a forecast. Markets in the next 10 years will not repeat the last 10; the projection below shows a range of possible futures instead.",
      ]),
    ],
  });
}

function portfolioXray() {
  const meta = { id: "portfolio-xray", section: "My Portfolio · X-ray", title: "What do you really own, underneath your funds?" };
  const weights = portfolioWeights();
  const keys = Object.keys(weights).filter((key) => analysis.holdings[key]?.length);
  if (!keys.length) return notEnough(meta.id, meta.section, meta.title, "Needs holdings for at least one investment in your Portfolio.");
  const through = lookThrough(Object.fromEntries(keys.map((key) => [key, weights[key]])));
  const rows = through.slice(0, 12).map((holding) => {
    const via = keys.filter((key) => (analysis.holdings[key] || []).some((item) => item.isin === holding.isin));
    return { name: holding.name, weight: holding.weight, pounds: holding.weight * portfolioTotal(), via: via.join(", "), count: via.length };
  });
  const hotspot = rows.find((row) => row.count > 1);
  const sectors = [...sectorTotals(keys, through, weights).entries()].filter(([sector]) => sector !== "Unknown").sort((a, b) => b[1] - a[1]).slice(0, 8);
  return finding({
    ...meta,
    intro: "Looks through every fund to the companies underneath, to show what you really own and where the same company turns up more than once.",
    stats: [{ label: "In your 10 largest companies", value: percent(through.slice(0, 10).reduce((sum, holding) => sum + holding.weight, 0), 0) },
      { label: "Largest company", value: percent(rows[0].weight, 1) }, { label: "Companies held more than once", value: String(rows.filter((row) => row.count > 1).length) }],
    headline: hotspot ? [`Your biggest hidden overlap is ${hotspot.name}: `, [percent(hotspot.weight, 1)], ` of your money (${pounds(hotspot.pounds)}), held through ${hotspot.count} of your investments (${hotspot.via}).`]
      : [`Your largest company holding is ${rows[0].name} at `, [percent(rows[0].weight, 1)], ` of your money (${pounds(rows[0].pounds)}). No company appears through more than one of your largest holdings.`],
    figure: [
      makeElement("h3", { text: "Your largest companies, looking through every fund" }),
      dataTable([{ key: "name", label: "Company" }, { key: "weight", label: "Share of your money", format: (value) => percent(value, 1) }, { key: "pounds", label: "In pounds", format: pounds },
        { key: "via", label: "Held through" }], rows),
      sectors.length ? makeElement("h3", { text: "Your sectors" }) : null,
      sectors.length ? barList(sectors.map(([sector, weight]) => [sector, weight]), sectors[0][1]) : null,
      typeof holdingsNote === "function" ? holdingsNote() : null,
    ].filter(Boolean),
  });
}

function portfolioCosts() {
  const meta = { id: "portfolio-costs", section: "My Portfolio · Fees", title: "What do your funds' fees cost you a year?" };
  const weights = portfolioWeights(), total = portfolioTotal();
  const rows = Object.keys(weights).map((key) => {
    const fee = isCompany(key) ? 0 : analysis.fundSettings[key]?.ocf;
    return { key, amount: weights[key] * total, fee, cost: Number.isFinite(fee) ? weights[key] * total * fee : NaN, known: isCompany(key) || Boolean(fee) };
  }).sort((a, b) => (b.cost || 0) - (a.cost || 0));
  if (!rows.length) return notEnough(meta.id, meta.section, meta.title, "Add holdings to your Portfolio.");
  const yearly = rows.reduce((sum, row) => sum + (row.cost || 0), 0);
  return finding({
    ...meta,
    intro: "Adds up what each fund's ongoing charge takes from your Portfolio every year, in pounds.",
    stats: [{ label: "Fund fees a year", value: pounds(yearly) }, { label: "Share of your money", value: percent(yearly / (total || 1), 2) }],
    headline: [`Your funds' ongoing charges take about `, [pounds(yearly)], ` a year (${percent(yearly / (total || 1), 2)} of your money)${rows[0].cost > 0 ? `, most of it from ${rows[0].key}` : ""}.`,
      rows.some((row) => !row.known) ? ` No fee is published for ${rows.filter((row) => !row.known).map((row) => row.key).join(", ")}, so the true figure is higher.` : ""],
    figure: [
      dataTable([{ key: "key", label: "Investment" }, { key: "amount", label: "Amount", format: pounds }, { key: "fee", label: "Ongoing charge", format: (value) => (Number.isFinite(value) && value ? percent(value, 2) : "–") },
        { key: "cost", label: "Cost a year", format: (value) => (Number.isFinite(value) ? pounds(value) : "–") }], rows),
      makeElement("p", { className: "muted" }, ["Platform, dealing and spread costs come on top: see ", makeElement("a", { href: "#finding-true-cost", text: "All-in yearly cost" }), " in the Analysis."]),
    ],
  });
}

// A range of futures with a monthly top-up: each month is a real past month picked at random, shifted to the expected return.
let portfolioMonthly = 0, portfolioYears = 10;
function portfolioProjection() {
  const meta = { id: "portfolio-projection", section: "My Portfolio · Projection", title: "What could your Portfolio become?" };
  const weights = portfolioWeights(), names = Object.keys(weights);
  const settings = readSettings(), start = portfolioTotal();
  const { months, returns } = names.length ? monthlyReturns(names) : { months: [] };
  if (months.length < 13) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months of prices that every holding shares.");
  const means = monthlyMeanReturns(names.map((name) => analysis.fundSettings[name]?.expected ?? 0.055), names.map((name) => covariance(returns[name], returns[name])));
  const shifted = names.map((name, i) => { const shift = means[i] - mean(returns[name]); return returns[name].map((value) => value + shift); });
  const horizon = portfolioYears * 12, sims = Math.min(settings.sims, 5000), random = seededRandom(settings.seed);
  const values = new Float64Array(sims * (horizon + 1));
  for (let path = 0; path < sims; path++) {
    let value = start; values[path * (horizon + 1)] = value;
    for (let month = 1; month <= horizon; month++) {
      const picked = Math.floor(random() * months.length);
      let monthReturn = 0;
      for (let i = 0; i < names.length; i++) monthReturn += weights[names[i]] * shifted[i][picked];
      value = value * (1 + monthReturn) + portfolioMonthly;
      values[path * (horizon + 1) + month] = value;
    }
  }
  const bands = projectionPercentiles(values, sims, horizon);
  const paidIn = start + portfolioMonthly * horizon;
  const plot = makeElement("div", { className: "projection-plot" });
  projectionChart(plot, bands, paidIn, "var(--accent)", Math.max(...bands[4]), 2);
  const field = (label, value, step, onChange, unit) => {
    const input = makeElement("input", { type: "number", min: "0", step, value: String(value) });
    input.addEventListener("change", () => { const number = Number(input.value); if (Number.isFinite(number) && number >= 0) { onChange(number); renderPortfolioAnalysis(); } });
    return makeElement("label", { className: "cost-field" }, [makeElement("span", { text: label }), makeElement("span", { className: "cost-input" }, [input, makeElement("span", { text: unit })])]);
  };
  return finding({
    ...meta,
    intro: "Plays out thousands of possible futures for your Portfolio, with an optional top-up each month, to show a range rather than one guess.",
    stats: [{ label: "Middle outcome", value: pounds(bands[2].at(-1)) }, { label: "Bad case (1 in 20)", value: pounds(bands[0].at(-1)) }, { label: "Good case (1 in 20)", value: pounds(bands[4].at(-1)) }],
    headline: [`With ${pounds(start)} today${portfolioMonthly ? ` and ${pounds(portfolioMonthly)} a month` : ""}, the middle outcome after ${portfolioYears} years is `, [pounds(bands[2].at(-1))],
      `, with a range of ${pounds(bands[0].at(-1))} to ${pounds(bands[4].at(-1))} (5th to 95th percentile). You would have paid in ${pounds(paidIn)}.`],
    figure: [
      makeElement("div", { className: "cost-fields" }, [field("Add each month", portfolioMonthly, "50", (value) => { portfolioMonthly = value; }, "£"),
        field("Years", portfolioYears, "1", (value) => { portfolioYears = Math.min(40, Math.max(1, Math.round(value))); }, "years")]),
      plot,
      makeElement("p", { className: "caption", text: `The dashed line is what you would have paid in. ${sims.toLocaleString("en-GB")} simulated paths, each month a real past month picked at random and shifted to the expected returns in Settings.` }),
    ],
  });
}

/* What if: swap one holding for another and see the before and after side by side. */
let swapFrom = null, swapTo = null;
function portfolioWhatIf() {
  const meta = { id: "portfolio-whatif", section: "My Portfolio · What if", title: "What if you swapped one holding for another?" };
  const weights = portfolioWeights(), keys = Object.keys(weights);
  const candidates = fundNames().filter((key) => analysis.prices[key]);
  if (!keys.length || candidates.length < 2) return notEnough(meta.id, meta.section, meta.title, "Add a holding to your Portfolio first.");
  if (!keys.includes(swapFrom)) swapFrom = keys.reduce((a, b) => (weights[b] > weights[a] ? b : a));
  if (!candidates.includes(swapTo) || swapTo === swapFrom) swapTo = null;   // nothing is picked for you
  const select = (value, options, onChange, label, prompt = null) => {
    const element = makeElement("select", { "aria-label": label }, [...(prompt ? [makeElement("option", { value: "", text: prompt })] : []),
      ...options.map((key) => makeElement("option", { value: key, text: labelOf(key) === key ? key : `${key}, ${labelOf(key)}` }))]);
    element.value = value || "";
    element.addEventListener("change", () => { onChange(element.value); renderPortfolioAnalysis(); });
    return element;
  };
  const after = { ...weights };
  if (swapTo) { after[swapTo] = (after[swapTo] || 0) + after[swapFrom]; delete after[swapFrom]; }
  const before = portfolioStats(weights), next = swapTo ? portfolioStats(after) : null;
  const total = portfolioTotal();
  const rows = before && next ? [
    { label: "Return a year (replayed)", before: percent(before.yearly, 1), after: percent(next.yearly, 1), change: signedPercent(next.yearly - before.yearly, 1) },
    { label: "Volatility", before: percent(before.volatility, 1), after: percent(next.volatility, 1), change: signedPercent(next.volatility - before.volatility, 1) },
    { label: "Worst fall", before: signedPercent(before.fall, 0), after: signedPercent(next.fall, 0), change: signedPercent(next.fall - before.fall, 0) },
    { label: "In your 10 largest companies", before: percent(before.topTen, 0), after: percent(next.topTen, 0), change: signedPercent(next.topTen - before.topTen, 0) },
    { label: "Fund fees a year", before: pounds(before.fees * total), after: pounds(next.fees * total), change: `${next.fees >= before.fees ? "+" : "−"}${pounds(Math.abs(next.fees - before.fees) * total)}` },
  ] : [];
  const apply = makeElement("button", { type: "button", className: "btn btn-primary", text: `Make this swap in my Portfolio` });
  apply.addEventListener("click", () => {
    const holdings = portfolioHoldings();
    holdings[swapTo] = (holdings[swapTo] || 0) + holdings[swapFrom]; delete holdings[swapFrom];
    portfolioTemplate = null; swapFrom = swapTo; portfolioChanged();
  });
  return finding({
    ...meta,
    intro: "Pick one holding to swap for another and compare return, risk, concentration and fees before and after, over the same past months.",
    stats: rows.length ? [{ label: "Return a year", value: `${rows[0].before} to ${rows[0].after}` }, { label: "Worst fall", value: `${rows[2].before} to ${rows[2].after}` }, { label: "Fund fees a year", value: rows[4].change }] : null,
    headline: !swapTo ? [`Choose an investment to swap ${swapFrom} for, and the numbers before and after appear here.`] : rows.length ? [`Moving ${pounds(weights[swapFrom] * total)} from ${swapFrom} into ${swapTo} would change your replayed return from ${rows[0].before} to `, [rows[0].after],
      ` a year, and your fund fees by ${rows[4].change} a year.`] : ["Pick two investments with enough shared price history to compare."],
    figure: [
      pickPrompt("Choose the holding to swap out, then the investment to swap in."),
      makeElement("div", { className: "swap-controls" }, [makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "Swap" }), select(swapFrom, keys, (value) => { swapFrom = value; }, "Holding to swap out")]),
        makeElement("label", { className: "xc-pick" }, [makeElement("span", { text: "for" }), select(swapTo, candidates.filter((key) => key !== swapFrom), (value) => { swapTo = value || null; }, "Investment to swap in", "Choose an investment")])]),
      rows.length ? dataTable([{ key: "label", label: "" }, { key: "before", label: "Now" }, { key: "after", label: "After the swap" }, { key: "change", label: "Change" }], rows) : null,
      rows.length ? apply : null,
      makeElement("p", { className: "caption", text: "Both sides are replayed over the same past months. This compares the numbers; it is not a recommendation to buy or sell anything." }),
    ].filter(Boolean),
  });
}

// What the page will show, listed while the Portfolio is still empty, so it reads as a starting point, not as errors.
const PORTFOLIO_SECTIONS = [
  ["Looking back", "How your mix behaved over the last 10 years of real prices, against a world tracker"],
  ["X-ray", "The companies you really own underneath your funds, and where they repeat"],
  ["What if", "Swap one holding for another and compare the numbers before and after"],
  ["Projection", "A range of possible futures, with an optional monthly top-up"],
  ["Fees", "What your funds' ongoing charges take each year, in pounds"],
];
function portfolioEmptyState() {
  const go = makeElement("button", { type: "button", className: "btn btn-primary", text: "Add a holding" });
  go.addEventListener("click", () => {
    const box = document.getElementById("portfolio-add");
    box?.scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "center" });
    box?.querySelector('input[type="search"]')?.focus({ preventScroll: true });
  });
  return makeElement("section", { className: "portfolio-empty" }, [
    makeElement("h2", { text: "Your analysis appears here" }),
    makeElement("div", { className: "waiting-panel portfolio-waiting" }, [
      makeElement("p", { className: "waiting-title" }, [makeElement("strong", { text: "Your Portfolio is empty." }), " Add at least one holding and these five sections fill in with your own numbers."]),
      makeElement("div", { className: "waiting-actions" }, [go]),
    ]),
    makeElement("ol", { className: "empty-sections" }, PORTFOLIO_SECTIONS.map(([name, note]) =>
      makeElement("li", {}, [makeElement("strong", { text: name }), makeElement("span", { text: note })]))),
  ]);
}

function renderPortfolioAnalysis() {
  const box = document.getElementById("portfolio-results");
  if (!box || !PORTFOLIO_TEMPLATES) return;
  if (!portfolioMembers().length) { box.replaceChildren(portfolioEmptyState()); return; }
  const parts = [];
  for (const build of [portfolioReplay, portfolioXray, portfolioWhatIf, portfolioProjection, portfolioCosts]) {
    try { parts.push(build()); } catch (error) { parts.push(brokenSection(error)); }
  }
  box.replaceChildren(...parts);
}

// Keep the page current when prices load or settings change.
const runAnalysisBeforePortfolio = runAnalysis;
runAnalysis = function () {
  runAnalysisBeforePortfolio(); renderMixer();
  if (currentView !== "portfolio") return;
  // Redraw the editor only when prices for a holding have arrived, so typing or searching there is not interrupted.
  if (portfolioMembers().join("|") !== renderedMembers) renderPortfolioPage(); else renderPortfolioAnalysis();
};
if (typeof currentView !== "undefined" && currentView === "portfolio") renderPortfolioPage();

// The pinned header keeps only its top row once the page has scrolled, so it never covers a fifth of the screen.
(function compactHeaderOnScroll() {
  let compact = false;
  const update = () => {
    const next = window.scrollY > 160;
    if (next !== compact) { compact = next; document.body.classList.toggle("nav-compact", compact); }
  };
  window.addEventListener("scroll", update, { passive: true });
  update();
})();

/* Until you build a Portfolio, the sections that read it use the investments you are comparing, split evenly, and
   say so at the top. Adding a fund therefore always fills them in; building a Portfolio swaps in your own amounts. */
function sectionWeights() {
  const own = portfolioWeights();
  if (Object.keys(own).length) return own;
  const compared = includedFunds().filter((key) => analysis.prices[key]);
  return Object.fromEntries(compared.map((key) => [key, 1 / compared.length]));
}
function usingStandIn() { return !Object.keys(portfolioWeights()).length && Object.keys(sectionWeights()).length > 0; }
function withStandInNote(section) {
  if (!section || !usingStandIn() || section.querySelector(".needs-portfolio")) return section;
  const count = Object.keys(sectionWeights()).length;
  const note = makeElement("div", { className: "stand-in-note" }, [
    makeElement("p", {}, [makeElement("span", { className: "pick-badge", text: "Stand-in" }),
      makeElement("span", {}, [`You have not built a Portfolio, so this uses the ${count} investments you are comparing, split evenly. "Your Portfolio" below means that mix. Build your own to use the amounts you actually hold.`])]),
    makeElement("a", { className: "btn", href: "#portfolio", text: "Build your Portfolio" }),
  ]);
  const heading = section.querySelector("h2");
  if (heading?.nextSibling) heading.parentNode.insertBefore(note, heading.nextSibling); else section.prepend(note);
  return section;
}
for (const name of ["reportExposure", "reportMonteCarlo", "reportTrueCost"]) {
  const original = window[name];
  if (typeof original === "function") window[name] = function (...args) { return withStandInNote(original.apply(this, args)); };
}
