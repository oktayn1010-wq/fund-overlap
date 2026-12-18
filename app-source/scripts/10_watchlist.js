/* Watchlist: a list of your funds and searches, and a detail view with a price chart for the one you pick. */

const RANGES = [["3M", 3], ["6M", 6], ["1Y", 12], ["3Y", 36], ["5Y", 60], ["Max", Infinity]];
const rangeName = (label) => (label === "Max" ? "All" : label.replace("Y", " yr").replace("M", " mo"));
let selectedMarket = null;
let selectedRange = "3Y";

const unitPrice = (value) => (Number.isFinite(value) ? "£" + value.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "–");

// The online copy's prices were saved this morning, so its daily move is the last trading day's, not today's.
const dayLabel = () => (usesSavedData() ? "on the day" : "today");

function initials(name) {
  const words = String(name).replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

// One short line under each ticker: the index a tracker follows, or the active fund's own name.
const FUND_LABELS = { VWRP: "FTSE All World", CNX1: "Nasdaq 100", VUSA: "S&P 500", BOND: "UK gilts", VFEM: "Emerging markets",
  FUNDSMITH: "Fundsmith Equity", SMT: "Scottish Mortgage" };

// One row per fund you own (monthly prices) and per security you searched (live quote).
function marketItems() {
  const watched = [...analysis.watch.values()].map((entry) => ({
    key: entry.key, name: entry.key, sub: entry.name === entry.key ? `${entry.symbol}, ${entry.exchange}` : entry.name, entry, kind: "watch" }));
  const own = fundNames().filter((fund) => analysis.prices[fund] && !analysis.excluded.has(fund) && !analysis.watch.has(fund) && !isCompany(fund)).map((fund) => ({
    key: fund, name: fund, sub: FUND_LABELS[fund] || fund, kind: "fund" }));
  return [...watched, ...own];
}

function monthChange(key) {
  const series = priceSeries(key);
  return series.length > 1 ? series.at(-1)[1] / series.at(-2)[1] - 1 : null;
}

function changeText(value, suffix) {
  if (!Number.isFinite(value)) return makeElement("span", { className: "change", text: "–" });
  const up = value >= 0;
  return makeElement("span", { className: `change ${up ? "up" : "down"}`, text: `${up ? "+" : "−"}${Math.abs(value * 100).toFixed(2)}%${suffix ? ` ${suffix}` : ""}` });
}

function avatar(item) {
  return makeElement("span", { className: "avatar", style: `--tint:${fundColour(item.key)}`, "aria-hidden": "true", text: initials(item.name) });
}

function marketRow(item) {
  const quote = item.entry?.quote;
  const loading = item.kind === "watch" && !quote && !item.entry.error;
  const series = priceSeries(item.key);
  const price = quote ? formatPrice(quote.last_price, quote.currency) : series.length ? unitPrice(series.at(-1)[1]) : "–";
  const change = changeText(monthChange(item.key), "");   // every row shows the same 1 month change, as the heading says
  const row = makeElement("button", { type: "button", className: "market-row" + (loading ? " loading" : ""), role: "listitem",
    "aria-current": String(item.key === selectedMarket), "aria-label": `${item.name}, ${price}` }, [
    avatar(item),
    makeElement("span", { className: "market-name" }, [makeElement("strong", { text: item.name }), makeElement("span", { text: item.sub })]),
    loading ? makeElement("span", { className: "market-spark" }) : sparkline(series.slice(-13).map((point) => point[1]), quote ? quote.change_pct : monthChange(item.key)),
    loading ? makeElement("span", { className: "market-price skeleton-lines", "aria-hidden": "true" }, [makeElement("i"), makeElement("i")])
      : makeElement("span", { className: "market-price" }, [makeElement("strong", { text: price }), change]),
  ]);
  row.addEventListener("click", () => {
    const changed = selectedMarket !== item.key;
    selectedMarket = item.key; renderMarkets();
    // Answer the click: the detail panel settles in, so it is clear it now shows the fund you picked.
    if (changed && motionOK) document.getElementById("market-detail")?.animate([{ opacity: 0.35 }, { opacity: 1 }], { duration: 200, easing: "ease-out" });
  });
  return row;
}

function emptyMarkets() {
  return makeElement("div", { className: "market-empty" }, [
    makeElement("strong", { text: "Your list is empty" }),
    makeElement("p", { text: "Search a fund, or a stock or ETF, at the top of the page. It appears here with its live price, and every section of the analysis includes it." }),
    searchButtons(),
  ]);
}

// A small 12 month trend line for each row in the list.
function sparkline(values, change) {
  const box = makeElement("span", { className: "market-spark", "aria-hidden": "true" });
  if (values.length < 2) return box;
  const sparkWidth = 72, sparkHeight = 28, low = Math.min(...values), high = Math.max(...values);
  const points = values.map((value, i) => `${(i / (values.length - 1)) * sparkWidth},${2 + (1 - (value - low) / (high - low || 1)) * (sparkHeight - 4)}`).join(" ");
  const svgNamespace = "http://www.w3.org/2000/svg", svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${sparkWidth} ${sparkHeight}`); svg.setAttribute("preserveAspectRatio", "none");
  const line = document.createElementNS(svgNamespace, "polyline");
  line.setAttribute("points", points); line.setAttribute("class", (Number.isFinite(change) ? change >= 0 : values.at(-1) >= values[0]) ? "up" : "down"); line.setAttribute("vector-effect", "non-scaling-stroke");
  svg.append(line); box.append(svg);
  return box;
}

// Price history in pounds: a line with a fading fill, labelled gridlines, a marker on the latest price,
// a crosshair readout, a strip showing how far below its peak the price was, and a summary of the period.
function priceChart(key, months) {
  const series = priceSeries(key);
  const points = Number.isFinite(months) ? series.slice(-(months + 1)) : series;
  const box = makeElement("div", { className: "price-chart" });
  if (points.length < 2) { box.append(makeElement("p", { className: "hint", text: "Not enough price history for this range yet." })); return box; }
  const values = points.map((point) => point[1]);
  const ticks = coverTicks(Math.min(...values), Math.max(...values), 4);
  const low = ticks[0], high = ticks.at(-1);
  const width = 640, height = 260, ddHeight = 64;
  const x = (i) => (i / (points.length - 1)) * width;
  const y = (value) => (1 - (value - low) / (high - low || 1)) * height;
  const rising = values.at(-1) >= values[0], tone = rising ? "up" : "down";
  const svgNamespace = "http://www.w3.org/2000/svg";
  const make = (tag, attrs, parent) => { const node = document.createElementNS(svgNamespace, tag); Object.entries(attrs).forEach(([attribute, attributeValue]) => node.setAttribute(attribute, attributeValue)); parent?.append(node); return node; };

  const plot = makeElement("div", { className: "pc-plot" });
  const svg = make("svg", { viewBox: `0 0 ${width} ${height}`, preserveAspectRatio: "none", role: "img",
    "aria-label": `Monthly price in pounds, ${monthLabel(points[0][0])} to ${monthLabel(points.at(-1)[0])}` });
  const gradientId = `pc${Math.random().toString(36).slice(2, 8)}`;
  const defs = make("defs", {}, svg), grad = make("linearGradient", { id: gradientId, x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  make("stop", { offset: "0%", class: `pc-stop-top ${tone}` }, grad); make("stop", { offset: "100%", class: `pc-stop-bottom ${tone}` }, grad);
  for (const tick of ticks) make("line", { x1: 0, x2: width, y1: y(tick), y2: y(tick), class: "pc-grid", "vector-effect": "non-scaling-stroke" }, svg);
  make("line", { x1: 0, x2: width, y1: y(values[0]), y2: y(values[0]), class: "pc-start", "vector-effect": "non-scaling-stroke" }, svg);
  const linePts = points.map((point, i) => `${x(i)},${y(point[1])}`);
  // The previous high as a faint dashed line, with the gap below it shaded: how far the price sat below its peak.
  let runPeak = -Infinity;
  const peaks = values.map((value) => (runPeak = Math.max(runPeak, value)));
  const peakPts = peaks.map((peak, i) => `${x(i)},${y(peak)}`);
  make("polygon", { points: [...peakPts, ...linePts.slice().reverse()].join(" "), class: "pc-under" }, svg);
  make("polyline", { points: peakPts.join(" "), class: "pc-peak", "vector-effect": "non-scaling-stroke" }, svg);
  make("polygon", { points: [`0,${height}`, ...linePts, `${width},${height}`].join(" "), fill: `url(#${gradientId})` }, svg);
  make("polyline", { points: linePts.join(" "), class: `chart-line ${tone} draw`, pathLength: "1", "vector-effect": "non-scaling-stroke" }, svg);
  const cross = make("line", { x1: 0, x2: 0, y1: 0, y2: height, class: "pc-cross", "vector-effect": "non-scaling-stroke", visibility: "hidden" }, svg);
  plot.append(svg);
  // Labels and markers in HTML, so they keep their shape when the chart stretches.
  const tickText = axisLabels(ticks);
  plot.append(...ticks.map((tick, i) => makeElement("span", { className: "pc-tick", style: `top:${(y(tick) / height) * 100}%`, text: tickText[i] })));
  const marker = makeElement("i", { className: `pc-dot ${tone}` });
  const tag = makeElement("span", { className: `pc-tag ${tone}` });
  plot.append(marker, tag);
  const place = (i, hover) => {
    const left = (x(i) / width) * 100, top = (y(values[i]) / height) * 100;
    marker.style.left = `${left}%`; marker.style.top = `${top}%`;
    tag.style.top = `${top}%`; tag.textContent = unitPrice(values[i]);
    tag.classList.toggle("hover", hover); tag.style.left = hover ? `${left}%` : "100%";
    readout.textContent = `${monthLabel(points[i][0])}: ${unitPrice(values[i])}, ${signedPercent(values[i] / values[0] - 1)} since ${monthLabel(points[0][0])}`;
    cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", hover ? "visible" : "hidden");
  };
  const readout = makeElement("div", { className: "chart-readout", "aria-hidden": "true" });

  // How far below its previous peak the price was each month.
  let peak = -Infinity;
  const falls = values.map((value) => { peak = Math.max(peak, value); return value / peak - 1; });
  const worst = Math.min(...falls);
  const track = (event) => {
    const rect = svg.getBoundingClientRect();
    place(Math.max(0, Math.min(points.length - 1, Math.round(((event.clientX - rect.left) / rect.width) * (points.length - 1)))), true);
  };
  plot.addEventListener("pointermove", track);
  plot.addEventListener("pointerleave", () => place(points.length - 1, false));
  place(points.length - 1, false);

  const summary = makeElement("div", { className: "pc-summary" }, [
    ["Change", signedPercent(values.at(-1) / values[0] - 1), tone],
    ["High", unitPrice(Math.max(...values)), ""],
    ["Low", unitPrice(Math.min(...values)), ""],
    ["Worst fall", signedPercent(worst), worst < 0 ? "down" : ""],
  ].map(([label, value, tone]) => makeElement("div", {}, [makeElement("span", { text: label }), makeElement("strong", { className: tone, text: value })])));

  box.append(readout, plot,
    makeElement("div", { className: "chart-axis" }, [makeElement("span", { text: monthLabel(points[0][0]) }), makeElement("span", { text: monthLabel(points.at(-1)[0]) })]),
    makeElement("div", { className: "pc-legend" }, [
      makeElement("span", {}, [makeElement("i", { className: "pc-key-peak" }), "Previous high"]),
      makeElement("span", {}, [makeElement("i", { className: "pc-key-under" }), `Below its high, worst ${signedPercent(worst)}`])]),
    summary);
  return box;
}

function statItem(label, value, tone = "") {
  return makeElement("div", { className: "stat" }, [makeElement("span", { text: label }), makeElement("strong", { className: tone, text: value })]);
}

function toneOf(value) { return Number.isFinite(value) ? (value >= 0 ? "up" : "down") : ""; }

function marketDetail(item) {
  const box = document.getElementById("market-detail");
  if (!item) {
    box.replaceChildren(makeElement("div", { className: "market-empty" }, [
      makeElement("strong", { text: "Pick something from your list" }),
      makeElement("p", { text: "Its price history, returns and risk show here." })]));
    return;
  }
  const quote = item.entry?.quote;
  const series = priceSeries(item.key);
  const months = RANGES.find(([label]) => label === selectedRange)[1];
  const rangeReturn = horizonReturn(item.key, Number.isFinite(months) ? months : Math.max(1, series.length - 1));
  const risk = riskFigures(item.key, 36);
  const rating = analysis.kpi.ratings?.find((rating) => rating.symbol === item.key);
  const fee = analysis.fundSettings[item.key]?.ocf;

  const head = makeElement("div", { className: "detail-head" }, [
    avatar(item),
    makeElement("div", {}, [makeElement("h3", { text: item.name }), makeElement("span", { className: "caption", text: item.sub })]),
  ]);
  if (item.kind === "watch") {
    const remove = makeElement("button", { className: "btn btn-quiet", type: "button", text: "Remove" });
    remove.addEventListener("click", () => { selectedMarket = null; removeSecurity(item.key); });
    head.append(remove);
  }
  // Still on its way from Yahoo: say so, rather than showing a dash and "not enough history".
  if (item.kind === "watch" && !quote && !item.entry?.error) {
    box.replaceChildren(head, makeElement("div", { className: "detail-loading", role: "status" }, [
      makeElement("p", { text: `Loading ${item.name} from Yahoo. Its price, chart and figures appear here in a few seconds.` }),
      makeElement("span", { className: "search-status-bar", "aria-hidden": "true" })]));
    return;
  }
  const price = quote ? formatPrice(quote.last_price, quote.currency) : series.length ? unitPrice(series.at(-1)[1]) : "–";
  const priceRow = makeElement("div", { className: "detail-price" }, [
    makeElement("strong", { text: price }),
    quote ? changeText(quote.change_pct, dayLabel()) : changeText(monthChange(item.key), "last month"),
    !quote && series.length ? makeElement("span", { className: "caption", text: `Month end close, ${monthLabel(series.at(-1)[0])}` }) : null,
  ].filter(Boolean));
  const tabs = makeElement("div", { className: "range-tabs", role: "group", "aria-label": "Chart range" }, RANGES.map(([label]) => {
    const tab = makeElement("button", { type: "button", text: rangeName(label), "aria-pressed": String(label === selectedRange) });
    tab.addEventListener("click", () => { selectedRange = label; marketDetail(item); });
    return tab;
  }));
  const stats = makeElement("div", { className: "stats" }, [
    statItem(`Return, ${selectedRange === "Max" ? "all history" : selectedRange.replace("Y", " yr")}`, signedPercent(rangeReturn), toneOf(rangeReturn)),
    statItem("1 year return", signedPercent(horizonReturn(item.key, 12)), toneOf(horizonReturn(item.key, 12))),
    statItem("Volatility, 3 yr", signedPercent(risk.volatility)),
    statItem("Maximum drawdown, 3 yr", signedPercent(risk.drawdown)),
    statItem("Return to volatility, 3 yr", ratio(risk.returnPerRisk)),
    statItem("Price history", series.length ? `${series.length} months` : "–"),
  ]);
  [...stats.children].forEach((cell) => { if (/^[–-]?$/.test(cell.querySelector("strong")?.textContent.trim() || "")) cell.remove(); });
  // Only active funds get a verdict: trackers are the benchmark, and companies are not rated.
  const verdict = rating ? makeElement("div", { className: "detail-rating" }, [
    ratingChip(rating.rating),
    makeElement("p", { text: `Against ${rating.benchmark} over ${rating.years.toFixed(1)} years. A description of the past, not a recommendation to buy, hold or sell.` }),
  ]) : null;
  // One panel at a time, like a broker's instrument page.
  const panels = {
    Chart: () => [tabs, priceChart(item.key, months),
      makeElement("p", { className: "caption chart-note", text: "Monthly closing prices in pounds, dividends reinvested. Point at the chart to read a month." })],
    "Key figures": () => [stats],
    ...((analysis.holdings[item.key] || []).length > 1 ? { Holdings: () => [holdingsPanel(item)] } : {}),
    ...(verdict ? { Verdict: () => [verdict] } : {}),
  };
  if (!panels[detailTab]) detailTab = "Chart";
  const tabBar = makeElement("div", { className: "detail-tabs", role: "tablist", "aria-label": `${item.name} details` }, Object.keys(panels).map((name) => {
    const tab = makeElement("button", { type: "button", role: "tab", text: name, "aria-selected": String(name === detailTab) });
    tab.addEventListener("click", () => { detailTab = name; marketDetail(item); box.querySelector('[aria-selected="true"]')?.focus(); });
    return tab;
  }));
  box.replaceChildren(head, priceRow, tabBar, makeElement("div", { className: "detail-panel", role: "tabpanel" }, panels[detailTab]()));
}

// Largest holdings as Yahoo lists them (or your own file), with a bar for each weight.
function holdingsPanel(item) {
  const held = [...(analysis.holdings[item.key] || [])].sort((holdingA, holdingB) => holdingB.weight - holdingA.weight);
  if (!held.length) return makeElement("p", { className: "caption", text: "Yahoo lists no holdings for this one. Add a holdings file under Controls, Data to see them." });
  if (held.length === 1 && held[0].weight > 0.99) return makeElement("p", { className: "caption", text: "A single company: it holds only itself. See how it scores under Rating, and which of your funds own it in the Screener." });
  const top = held.slice(0, 10);
  const largest = top[0].weight;
  return makeElement("div", { className: "holdings" }, [
    ...top.map((holding) => makeElement("div", { className: "holding" }, [
      makeElement("span", { className: "holding-name", text: holding.name, title: holding.name }),
      makeElement("span", { className: "holding-bar", "aria-hidden": "true" }, [makeElement("i", { style: `width:${(holding.weight / largest) * 100}%` })]),
      makeElement("span", { className: "holding-weight", text: percent(holding.weight, 1) }),
    ])),
    makeElement("p", { className: "caption", text: `Top ${top.length} holdings make up ${percent(top.reduce((total, holding) => total + holding.weight, 0), 0)} of the fund.` }),
  ]);
}

let detailTab = "Chart";
let marketFilter = "all";

function renderMarkets() {
  const items = marketItems();
  if (!items.some((item) => item.key === selectedMarket)) selectedMarket = items[0]?.key ?? null;
  const shown = items.filter((item) => marketFilter === "all" || item.kind === marketFilter);
  document.getElementById("market-count").textContent = items.length ? `${items.length} ${items.length === 1 ? "item" : "items"}, change over 1 month` : "";
  const empty = marketFilter === "watch" && !shown.length
    ? makeElement("div", { className: "market-empty" }, [makeElement("strong", { text: "Nothing searched yet" }), makeElement("p", { text: "Funds, stocks and ETFs you search show up here, next to your own funds." }), searchButtons()])
    : emptyMarkets();
  document.getElementById("market-rows").replaceChildren(...(shown.length ? shown.map(marketRow) : [empty]));
  marketDetail(items.find((item) => item.key === selectedMarket));
}

for (const button of document.querySelectorAll("[data-filter]")) {
  button.addEventListener("click", () => {
    marketFilter = button.dataset.filter;
    document.querySelectorAll("[data-filter]").forEach((filterButton) => filterButton.setAttribute("aria-pressed", String(filterButton === button)));
    renderMarkets();
  });
}

// On narrow screens the detail sits under the list, so picking a row brings it into view.
document.getElementById("market-rows").addEventListener("click", (event) => {
  if (event.target.closest(".market-row") && window.matchMedia("(max-width: 960px)").matches) {
    document.getElementById("market-detail").scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "start" });
  }
});

// Keep the list in step with searches and with each new run of the analysis; jump to anything just added.
const renderWatchlistBefore = renderWatchlist;
let watchCount = analysis.watch.size;
renderWatchlist = function () {
  renderWatchlistBefore();
  if (analysis.watch.size > watchCount) selectedMarket = [...analysis.watch.keys()].at(-1);
  watchCount = analysis.watch.size;
  renderMarkets();
};
const runAnalysisBefore = runAnalysis;
runAnalysis = function () { runAnalysisBefore(); renderMarkets(); };
renderMarkets();
