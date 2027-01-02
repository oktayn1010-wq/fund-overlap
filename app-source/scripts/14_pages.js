/* Pages: the overview, Compare and About the data, plus the line chart they share. */

const VIEWS = ["overview", "portfolio", "learn", "markets", "compare", "analysis", "about"];
let currentView = "overview";

/* Charts drawn at the width they are shown, so text stays its real size */
function chartWidth() {
  const main = document.getElementById("main");
  const usable = (main?.clientWidth || 1100) - 48 - 66;
  return Math.round(Math.min(1400, Math.max(320, usable)));
}

function compactPounds(value, extraDigits = 0) {
  const size = Math.abs(value);
  if (size >= 1e6) return `£${+(value / 1e6).toFixed((size >= 1e7 ? 0 : 1) + extraDigits)}m`;
  if (size >= 1000) return `£${+(value / 1000).toFixed((size >= 10000 ? 0 : 1) + extraDigits)}k`;
  return `£${Math.round(value)}`;
}

// Axis labels: add decimals until every tick reads differently (a 3 month chart can span £9.8k to £10.2k).
function axisLabels(ticks) {
  for (let extra = 0; extra <= 2; extra += 1) {
    const labels = ticks.map((tick) => compactPounds(tick, extra));
    if (new Set(labels).size === labels.length) return labels;
  }
  return ticks.map((tick) => compactPounds(tick, 2));
}

// Round-number ticks that always reach past the lowest and highest value, so nothing is cut off.
function coverTicks(min, max, count = 5) {
  const ticks = niceTicks(min, max, count);
  const step = ticks.length > 1 ? ticks[1] - ticks[0] : Math.abs(ticks[0] || 1);
  while (ticks[0] > min) ticks.unshift(+(ticks[0] - step).toFixed(10));
  while (ticks.at(-1) < max) ticks.push(+(ticks.at(-1) + step).toFixed(10));
  return ticks;
}

// Several lines on one scale. Each line is named at its end; pointing at a name or a chip brings that line forward.
function growthChart(box, months, lines, { baseline = null, format = pounds } = {}) {
  const width = Math.max(320, box.clientWidth || 800);
  const narrow = width < 560;
  const height = narrow ? 300 : 440;
  const left = 76, right = narrow ? 16 : 168, top = 16, bottom = 40;
  const shown = lines.filter((line) => line.values.some(Number.isFinite));
  if (!shown.length || months.length < 2) { box.replaceChildren(makeElement("p", { className: "hint", text: "Not enough shared price history for this period." })); return; }
  const all = shown.flatMap((line) => line.values).filter(Number.isFinite).concat(baseline === null ? [] : [baseline]);
  const ticks = coverTicks(Math.min(...all), Math.max(...all), narrow ? 4 : 6);
  const low = ticks[0], high = ticks.at(-1);
  const x = (i) => left + (i / (months.length - 1)) * (width - left - right);
  const y = (value) => top + (1 - (value - low) / (high - low || 1)) * (height - top - bottom);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "growth-chart");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", shown.map((line) => `${line.name}: ${format(line.values.at(-1))}`).join(", "));
  const add = (tag, attributes, text, parent = svg) => {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [attribute, attributeValue] of Object.entries(attributes)) node.setAttribute(attribute, attributeValue);
    if (text !== undefined) node.textContent = text;
    parent.append(node);
    return node;
  };
  const tickText = axisLabels(ticks);
  ticks.forEach((tick, tickIndex) => {
    add("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), class: "grid" });
    add("text", { x: left - 12, y: y(tick) + 5, "text-anchor": "end" }, tickText[tickIndex]);
  });
  if (baseline !== null) add("line", { x1: left, x2: width - right, y1: y(baseline), y2: y(baseline), class: "baseline" });
  const picks = evenLabelPicks(months.length, narrow ? 3 : 6, x, (monthIndex) => monthLabel(months[monthIndex]));
  for (const monthIndex of picks) {
    const anchor = monthIndex === 0 ? "start" : monthIndex === months.length - 1 ? "end" : "middle";
    add("text", { x: x(monthIndex), y: height - 10, "text-anchor": anchor }, monthLabel(months[monthIndex]));
  }
  // A soft fill under each line, fading to nothing at the bottom. Shown for the line you point at, or for both lines when two are compared.
  const defs = add("defs", {});
  const uniqueId = `g${Math.random().toString(36).slice(2, 8)}`;
  const areas = shown.map((line, lineIndex) => {
    const grad = add("linearGradient", { id: `${uniqueId}-${lineIndex}`, x1: 0, y1: 0, x2: 0, y2: 1 }, undefined, defs);
    add("stop", { offset: "0%", "stop-color": line.colour, "stop-opacity": "0.15" }, undefined, grad);
    add("stop", { offset: "100%", "stop-color": line.colour, "stop-opacity": "0" }, undefined, grad);
    const points = line.values.map((value, i) => (Number.isFinite(value) ? [x(i), y(value)] : null)).filter(Boolean);
    const floor = height - bottom;
    return add("polygon", { points: [`${points[0][0]},${floor}`, ...points.map((point) => point.join(",")), `${points.at(-1)[0]},${floor}`].join(" "),
                            class: "area", fill: `url(#${uniqueId}-${lineIndex})`, "data-name": line.name });
  });
  if (shown.length <= 2) svg.classList.add("few-lines");
  const paths = shown.map((line) => {
    const points = line.values.map((value, i) => (Number.isFinite(value) ? `${x(i)},${y(value)}` : null)).filter(Boolean).join(" ");
    return add("polyline", { points, class: "series draw", stroke: line.colour, pathLength: "1", "data-name": line.name });
  });

  // Names at the end of each line, nudged apart so they never sit on top of each other.
  const ends = shown.map((line, lineIndex) => {
    const last = line.values.findLastIndex(Number.isFinite);
    return { line, n: lineIndex, value: line.values[last], at: y(line.values[last]), lastIndex: last };
  }).sort((endA, endB) => endA.at - endB.at);
  const gap = narrow ? 18 : 22;
  for (let endIndex = 1; endIndex < ends.length; endIndex++) ends[endIndex].at = Math.max(ends[endIndex].at, ends[endIndex - 1].at + gap);
  const overflow = ends.length ? ends.at(-1).at - (height - bottom) : 0;
  if (overflow > 0) ends.forEach((labelEnd) => { labelEnd.at -= overflow; });
  for (let endIndex = ends.length - 2; endIndex >= 0; endIndex--) ends[endIndex].at = Math.min(ends[endIndex].at, ends[endIndex + 1].at - gap);
  const labels = ends.map((labelEnd) => {
    const group = add("g", { class: "end-tag", "data-name": labelEnd.line.name });
    add("circle", { cx: x(labelEnd.lastIndex), cy: y(labelEnd.value), r: 5, fill: labelEnd.line.colour, class: "end-dot" }, undefined, group);
    if (!narrow) {   // on phones the chips above the chart name the lines instead
      const text = add("text", { x: width - right + 10, y: labelEnd.at + 5, class: "end-name" }, undefined, group);
      add("tspan", { fill: labelEnd.line.colour, "font-weight": "600" }, labelEnd.line.short || labelEnd.line.name, text);
      add("tspan", { dx: "8", class: "end-value" }, compactPounds(labelEnd.value), text);
    }
    return group;
  });
  const focus = (name) => {
    svg.classList.toggle("focused", Boolean(name));
    paths.forEach((path) => path.classList.toggle("focus", path.dataset.name === name));
    areas.forEach((area) => area.classList.toggle("focus", area.dataset.name === name));
    labels.forEach((label) => label.classList.toggle("focus", label.dataset.name === name));
  };
  [...labels, ...paths].forEach((item) => {
    item.addEventListener("pointerenter", () => focus(item.dataset.name));
    item.addEventListener("pointerleave", () => focus(null));
  });
  box.focusLine = focus;

  const cursor = add("line", { x1: 0, x2: 0, y1: top, y2: height - bottom, class: "cursor", visibility: "hidden" });
  const dots = shown.map((line) => add("circle", { r: 5, fill: line.colour, class: "cursor-dot", visibility: "hidden" }));
  const readout = makeElement("div", { className: "chart-tip", hidden: true });
  svg.addEventListener("pointermove", (event) => {
    const rect = svg.getBoundingClientRect();
    const pointerX = ((event.clientX - rect.left) / rect.width) * width;
    if (pointerX < left || pointerX > width - right) return;
    const monthIndex = Math.max(0, Math.min(months.length - 1, Math.round(((pointerX - left) / (width - left - right)) * (months.length - 1))));
    cursor.setAttribute("x1", x(monthIndex)); cursor.setAttribute("x2", x(monthIndex)); cursor.setAttribute("visibility", "visible");
    shown.forEach((line, lineIndex) => {
      const value = line.values[monthIndex];
      dots[lineIndex].setAttribute("visibility", Number.isFinite(value) ? "visible" : "hidden");
      if (Number.isFinite(value)) { dots[lineIndex].setAttribute("cx", x(monthIndex)); dots[lineIndex].setAttribute("cy", y(value)); }
    });
    readout.hidden = false;
    readout.replaceChildren(makeElement("strong", { text: monthLabel(months[monthIndex]) }), ...shown
      .map((line) => [line, line.values[monthIndex]]).filter(([, value]) => Number.isFinite(value)).sort((entryA, entryB) => entryB[1] - entryA[1])
      .map(([line, value]) => makeElement("span", {}, [makeElement("i", { style: `background:${line.colour}` }), `${line.short || line.name} `, makeElement("b", { text: format(value) })])));
    const share = x(monthIndex) / width;   // flip the readout to the left once past the middle
    readout.style.left = share > 0.55 ? "auto" : `calc(${share * 100}% + 16px)`;
    readout.style.right = share > 0.55 ? `calc(${(1 - share) * 100}% + 16px)` : "auto";
  });
  svg.addEventListener("pointerleave", () => {
    readout.hidden = true; cursor.setAttribute("visibility", "hidden"); dots.forEach((dot) => dot.setAttribute("visibility", "hidden"));
  });
  box.replaceChildren(svg, readout);
}

// Your amount placed in each item at the start of the period, over the months they all share.
function rebased(keys, months) {
  const shared = [...new Set(keys.flatMap((key) => priceSeries(key).map(([month]) => month)))].sort()
    .filter((month) => keys.every((key) => analysis.prices[key]?.has(month)));
  const window = Number.isFinite(months) ? shared.slice(-(months + 1)) : shared;
  return { months: window, values: Object.fromEntries(keys.map((key) => [key, window.map((month) => currentAmount() * analysis.prices[key].get(month) / analysis.prices[key].get(window[0]))])) };
}

function rangePills(box, current, onPick) {
  box.replaceChildren(...RANGES.map(([label]) => {
    const pill = makeElement("button", { type: "button", text: rangeName(label), "aria-pressed": String(label === current) });
    pill.addEventListener("click", () => onPick(label));
    return pill;
  }));
}
const monthsFor = (range) => RANGES.find(([label]) => label === range)[1];

/* The search, and the row of what is in your analysis under it, sit in the hero on Overview and in the top bar
   everywhere else, so removing or resetting is always one click away. */
function placeSearch(name) {
  const search = document.querySelector(".search-hero");
  const row = document.getElementById("watchlist");
  const slot = document.getElementById(name === "overview" ? "hero-search-slot" : "topnav-search-slot");
  if (search && slot && search.parentElement !== slot) slot.append(search);
  if (row && slot && row.parentElement !== slot) slot.append(row);
  document.getElementById("topnav-search-slot").hidden = name === "overview";
}

/* Pages */
function setView(name, { keepScroll = false } = {}) {
  if (!VIEWS.includes(name)) name = "overview";
  currentView = name;
  for (const view of document.querySelectorAll(".view")) view.hidden = view.dataset.view !== name;
  placeSearch(name);
  document.querySelectorAll(".page-tabs a").forEach((link) => link.setAttribute("aria-current", String(link.dataset.view === name)));
  const titles = { overview: "Overview", portfolio: "My Portfolio", learn: "Learn", markets: "Watchlist", compare: "Compare", analysis: "Analysis", about: "About the data" };
  document.title = `${titles[name]} | Fund Overlap`;
  if (location.hash.slice(1) !== name && !(name === "analysis" && /^#(finding-|analysis\/)/.test(location.hash)) && !(name === "about" && location.hash === "#faq")) {
    history.replaceState(null, "", `#${name}`);
  }
  if (name === "overview") renderOverview();
  if (name === "compare") renderCompare();
  if (name === "about") renderAbout();
  if (name === "portfolio") renderPortfolioPage();
  if (name === "analysis" && Math.abs(chartWidth() - (analysis.chartWidthUsed || 0)) > 40) runAnalysis();
  if (!keepScroll) window.scrollTo({ top: 0, behavior: "auto" });
}

function route() {
  const hash = decodeURIComponent(location.hash.slice(1));
  if (hash === "analysis") { setView("analysis"); setAnalysisMode("list"); showQuestion("recommendations"); }
  else if (VIEWS.includes(hash)) setView(hash);
  else if (hash.startsWith("analysis/") || hash.startsWith("finding-")) {
    if (currentView !== "analysis") setView("analysis", { keepScroll: true });
    setAnalysisMode("section");
    showQuestion(hash.replace(/^(analysis\/|finding-)/, ""));
    // Phones scroll to the "Back to all sections" button above the section; laptops, which hide it, to the section.
    const back = document.getElementById("back-to-sections");
    (back.offsetParent ? back : document.getElementById("results")).scrollIntoView({ block: "start" });
  }
  else if (hash === "faq") { setView("about"); requestAnimationFrame(() => document.getElementById("faq").scrollIntoView({ behavior: "auto" })); }
  else setView("overview");
}
window.addEventListener("hashchange", route);

/* Overview */
let heroRange = "3Y";
const hiddenLines = new Set();

function renderOverview() {
  const items = marketItems().filter((item) => analysis.prices[item.key]);
  rangePills(document.getElementById("hero-ranges"), heroRange, (range) => { heroRange = range; renderOverview(); });
  document.getElementById("hero-toggles").replaceChildren(...items.map((item) => {
    const toggle = makeElement("button", { type: "button", className: "series-toggle", "aria-pressed": String(!hiddenLines.has(item.key)) }, [
      makeElement("i", { style: `background:${fundColour(item.key)}`, "aria-hidden": "true" }), item.name]);
    toggle.addEventListener("click", () => { if (hiddenLines.has(item.key)) hiddenLines.delete(item.key); else hiddenLines.add(item.key); renderOverview(); });
    toggle.addEventListener("pointerenter", () => document.getElementById("hero-plot").focusLine?.(item.name));
    toggle.addEventListener("pointerleave", () => document.getElementById("hero-plot").focusLine?.(null));
    return toggle;
  }));
  const keys = items.map((item) => item.key).filter((key) => !hiddenLines.has(key));
  const series = rebased(keys, monthsFor(heroRange));
  document.getElementById("hero-chart-note").textContent = series.months.length
    ? `${monthLabel(series.months[0])} to ${monthLabel(series.months.at(-1))}, month end prices in pounds with dividends reinvested`
    : "";
  growthChart(document.getElementById("hero-plot"), series.months,
    keys.map((key) => ({ name: items.find((item) => item.key === key).name, short: key.replace(/\.L$/, ""), colour: fundColour(key), values: series.values[key] })), { baseline: currentAmount() });
  document.getElementById("hero-chart-title").textContent = `Growth of ${pounds(currentAmount())}`;
  // One big number above the chart, as on a banking dashboard: what the first line is worth now.
  let big = document.getElementById("hero-chart-value");
  if (!big) { big = makeElement("p", { className: "hero-value", id: "hero-chart-value" }); document.getElementById("hero-chart-title").after(big); }
  const firstKey = keys[0], firstValues = firstKey ? (series.values[firstKey] || []).filter(Number.isFinite) : [];
  if (firstValues.length) {
    const now = firstValues.at(-1), change = now / currentAmount() - 1;
    big.hidden = false;
    big.replaceChildren(makeElement("strong", { text: pounds(now) }), makeElement("span", { className: "hero-value-name", text: firstKey.replace(/\.L$/, "") }),
      makeElement("span", { className: change >= 0 ? "up" : "down", text: `${change >= 0 ? "↑ +" : "↓ "}${percent(change, 1)}` }));
  } else big.hidden = true;

  document.getElementById("hero-rows").replaceChildren(...(marketItems().length ? marketItems().slice(0, 8).map((item) => {
    const quote = item.entry?.quote;
    const series = priceSeries(item.key);
    const row = makeElement("a", { className: "hero-row", href: "#markets" }, [
      avatar(item),
      makeElement("span", { className: "market-name" }, [makeElement("strong", { text: item.name }), makeElement("span", { text: item.sub })]),
      sparkline(series.slice(-13).map((point) => point[1]), quote ? quote.change_pct : monthChange(item.key)),
      makeElement("span", { className: "market-price" }, [
        makeElement("strong", { text: quote ? formatPrice(quote.last_price, quote.currency) : series.length ? unitPrice(series.at(-1)[1]) : "–" }),
        quote ? changeText(quote.change_pct, "today") : changeText(monthChange(item.key), "")]),
    ]);
    row.addEventListener("click", () => { selectedMarket = item.key; renderMarkets(); });
    return row;
  }) : [emptyMarkets()]));

  renderFindings();
}

// The short version: written sentences with their key number, only for sections that have something to say.
function averageCorrelation() {
  const funds = fundNames().filter((fund) => analysis.prices[fund] && !isCompany(fund));
  const values = [];
  funds.forEach((fundA, i) => funds.slice(i + 1).forEach((fundB) => { const result = pairCorrelation(fundA, fundB); if (result) values.push(result.value); }));
  return values.length ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

function renderFindings() {
  const lead = document.getElementById("found-lead");
  const top = analysis.overlapPairs?.[0];
  if (top) {
    lead.hidden = false;
    lead.replaceChildren(
      makeElement("strong", { className: "found-number", text: percent(top.overlap, 0) }),
      makeElement("span", { className: "found-sentence", text: `of the money in ${top.a} and ${top.b} sits in the same companies. Owning both is closer to owning one fund twice than to spreading your money.` }),
      makeElement("span", { className: "found-arrow", "aria-hidden": "true" }),
    );
  } else lead.hidden = true;

  const points = [];
  const active = (analysis.kpi.ratings || []).filter((rating) => rating.kind === "Active fund");
  if (active.length) points.push(["finding-recommendations", `${active.filter((rating) => rating.reliablyBeat).length} of ${active.length}`, `active funds reliably beat their own benchmark${active.some((rating) => rating.reliablyBeat) ? "." : `, so ${active.length === 2 ? "neither" : "none"} has shown the manager adds value.`}`]);
  const concentration = analysis.kpi.concentration;
  if (concentration) points.push(["finding-exposure", percent(concentration.portfolioTop, 0), `of your Portfolio sits in just 10 companies, ${concentration.portfolioTop > concentration.marketTop ? "more" : "less"} than the ${percent(concentration.marketTop, 0)} in ${concentration.marketFund} alone.`]);
  const avg = analysis.kpi.avgCorrelation;
  if (Number.isFinite(avg)) points.push(["finding-risk", ratio(avg), `average correlation between your share investments. ${avg >= 0.7 ? "In a bad month, most of them fall together." : "They do not all fall together, which spreads risk."}`]);
  const monteCarlo = analysis.kpi.mc;
  if (monteCarlo?.portfolio) points.push(["finding-monte-carlo", `${compactPounds(monteCarlo.portfolio.p5)} to ${compactPounds(monteCarlo.portfolio.p95)}`, `is where ${pounds(currentAmount())} in your Portfolio could end up after 10 years (5th to 95th percentile).`]);
  document.getElementById("found-points").replaceChildren(...points.map(([target, number, sentence]) => makeElement("li", {},
    makeElement("a", { href: `#${target}`, className: "found-point" }, [
      makeElement("strong", { className: "found-number", text: number }),
      makeElement("span", { className: "found-sentence", text: sentence }),
    ]))));
}

/* Compare */
let compareA = null, compareB = null, compareRange = "3Y", pendingCompareB = null;

function keyFigures(item) {
  const factors = analysis.screens[item.key];
  const fee = analysis.fundSettings[item.key]?.ocf || factors?.fund?.fee || null;
  if (factors?.kind === "company") return [["Revenue", money(factors.basic.revenue_gbp_m)], ["Market cap", money(factors.basic.market_cap_gbp_m)]];
  const feeRow = ["Yearly fee", fee ? percent(fee, 2) : "N/A, not published by Yahoo"];
  if (factors?.kind === "fund") return [["Fund size", money(factors.fund.assets_gbp_m)], ["6 month return", signedPercent(horizonReturn(item.key, 6))], ["3 year return", signedPercent(horizonReturn(item.key, 36))], feeRow];
  return [["6 month return", signedPercent(horizonReturn(item.key, 6))], ["1 year return", signedPercent(horizonReturn(item.key, 12))], ["3 year return", signedPercent(horizonReturn(item.key, 36))], feeRow];
}

function chipRow(box, items, chosen, other, onPick) {
  box.replaceChildren(...items.map((item) => {
    const chip = makeElement("button", { type: "button", className: "pick-chip", role: "radio", "aria-checked": String(item.key === chosen), disabled: item.key === other ? "" : null }, [
      makeElement("i", { style: `background:${fundColour(item.key)}`, "aria-hidden": "true" }), item.name]);
    if (item.key === other) chip.disabled = true; else chip.removeAttribute("disabled");
    chip.addEventListener("click", () => onPick(item.key));
    return chip;
  }));
}

function pairCorrelation(fundA, fundB) {
  if (!analysis.prices[fundA] || !analysis.prices[fundB]) return null;
  const { months, returns } = monthlyReturns([fundA, fundB]);
  return months.length < 12 ? null : { value: correlation(returns[fundA], returns[fundB]), months: months.length };
}

function renderCompare() {
  const items = marketItems().filter((item) => analysis.prices[item.key]);
  if (items.length < 2) {
    document.getElementById("compare-cards").replaceChildren(makeElement("div", { className: "card market-empty" }, [
      makeElement("strong", { text: "Add something to compare" }), makeElement("p", { text: "Search a fund, or a stock or ETF, at the top of the page. You need two things in your list." }), searchButtons()]));
    return;
  }
  const keys = items.map((item) => item.key);
  if (!keys.includes(compareA)) compareA = (items.find((item) => item.kind === "watch") || items[0]).key;
  if (pendingCompareB && keys.includes(pendingCompareB)) {
    compareB = pendingCompareB; pendingCompareB = null;
    if (compareA === compareB) compareA = keys.find((key) => key !== compareB);
  }
  if (!keys.includes(compareB) || compareB === compareA) compareB = keys.find((key) => key !== compareA);
  chipRow(document.getElementById("compare-a"), items, compareA, compareB, (key) => { compareA = key; renderCompare(); });
  chipRow(document.getElementById("compare-b"), items, compareB, compareA, (key) => { compareB = key; renderCompare(); });
  const itemA = items.find((item) => item.key === compareA), itemB = items.find((item) => item.key === compareB);

  document.getElementById("compare-cards").replaceChildren(...[itemA, itemB].map((item) => {
    const quote = item.entry?.quote;
    const series = priceSeries(item.key);
    return makeElement("article", { className: "card compare-card", style: `--tint:${fundColour(item.key)}` }, [
      makeElement("div", { className: "compare-id" }, [avatar(item), makeElement("span", { className: "market-name" }, [makeElement("strong", { text: item.name }), makeElement("span", { text: item.sub })])]),
      makeElement("div", { className: "compare-price" }, [
        makeElement("strong", { text: quote ? formatPrice(quote.last_price, quote.currency) : series.length ? unitPrice(series.at(-1)[1]) : "–" }),
        quote ? changeText(quote.change_pct, "today") : changeText(monthChange(item.key), "last month")]),
      makeElement("dl", { className: "compare-figures" }, keyFigures(item).filter(([, value]) => value && value !== "–").flatMap(([label, value]) => [makeElement("dt", { text: label }), makeElement("dd", { text: value })])),
    ]);
  }));

  rangePills(document.getElementById("compare-ranges"), compareRange, (range) => { compareRange = range; renderCompare(); });
  const series = rebased([itemA.key, itemB.key], monthsFor(compareRange));
  document.getElementById("compare-note").textContent = series.months.length ? `${monthLabel(series.months[0])} to ${monthLabel(series.months.at(-1))}, in pounds` : "";
  growthChart(document.getElementById("compare-plot"), series.months,
    [itemA, itemB].map((item) => ({ name: item.name, short: item.key.replace(/\.L$/, ""), colour: fundColour(item.key), values: series.values[item.key] })), { baseline: currentAmount() });
  document.getElementById("compare-chart-title").textContent = `Growth of ${pounds(currentAmount())}`;

  const rate = (item) => analysis.kpi.ratings?.find((rating) => rating.symbol === item.key)?.rating || trackerLabel(item.key) || (item.kind === "fund" && !analysis.fundSettings[item.key]?.benchmark ? "Tracker" : "Not rated");
  const riskA = riskFigures(itemA.key, 36), riskB = riskFigures(itemB.key, 36);
  // Higher is better for returns and return per risk; lower for swings; a smaller fall is better.
  const rows = [
    ["3 month return", horizonReturn(itemA.key, 3), horizonReturn(itemB.key, 3), signedPercent, 1],
    ["6 month return", horizonReturn(itemA.key, 6), horizonReturn(itemB.key, 6), signedPercent, 1],
    ["1 year return", horizonReturn(itemA.key, 12), horizonReturn(itemB.key, 12), signedPercent, 1],
    ["3 year return", horizonReturn(itemA.key, 36), horizonReturn(itemB.key, 36), signedPercent, 1],
    ["5 year return", horizonReturn(itemA.key, 60), horizonReturn(itemB.key, 60), signedPercent, 1],
    ["Volatility, 3 yr", riskA.volatility, riskB.volatility, signedPercent, -1],
    ["Worst fall, 3 yr", riskA.drawdown, riskB.drawdown, signedPercent, 1],
    ["Return to volatility, 3 yr", riskA.returnPerRisk, riskB.returnPerRisk, ratio, 1],
  ];
  const better = (x, y, direction) => (Number.isFinite(x) && Number.isFinite(y) && x !== y ? ((x - y) * direction > 0 ? "a" : "b") : null);
  const table = makeElement("table", { className: "h2h" }, [
    makeElement("tr", {}, [makeElement("th", { text: "" }),
      makeElement("th", {}, [makeElement("i", { style: `background:${fundColour(itemA.key)}` }), itemA.name]),
      makeElement("th", {}, [makeElement("i", { style: `background:${fundColour(itemB.key)}` }), itemB.name])]),
    ...rows.filter(([, x, y]) => Number.isFinite(x) || Number.isFinite(y)).map(([label, x, y, format, direction]) => {
      const win = better(x, y, direction);
      return makeElement("tr", {}, [makeElement("td", { text: label }),
        makeElement("td", { className: win === "a" ? "win" : "", text: format(x) }),
        makeElement("td", { className: win === "b" ? "win" : "", text: format(y) })]);
    }),
    ...keyFigures(itemA).map(([label, value], i) => [label, value, keyFigures(itemB)[i]?.[0] === label ? keyFigures(itemB)[i][1] : ""])
      .filter(([label]) => !rows.some(([shown]) => shown.toLowerCase() === String(label).toLowerCase()))
      .filter(([, x, y]) => (x && x !== "–") || (y && y !== "–"))
      .map(([label, x, y]) => makeElement("tr", {}, [makeElement("td", { text: label }), makeElement("td", { text: x === "–" ? "" : x }), makeElement("td", { text: y === "–" ? "" : y })])),
    makeElement("tr", {}, [makeElement("td", { text: "Verdict" }), makeElement("td", { text: rate(itemA) }), makeElement("td", { text: rate(itemB) })]),
  ]);
  const together = pairCorrelation(itemA.key, itemB.key);
  const shared = analysis.holdings[itemA.key] && analysis.holdings[itemB.key] ? calculateOverlap(analysis.holdings[itemA.key], analysis.holdings[itemB.key]) : null;
  const verdict = !together ? "Needs a year of shared price history."
    : together.value >= 0.7 ? "High: little diversification between them."
    : together.value >= 0.3 ? "Moderate." : "Low: they diversify each other.";
  document.getElementById("compare-table").replaceChildren(
    makeElement("div", { className: "pair-facts" }, [
      makeElement("p", {}, [makeElement("strong", { text: together ? ratio(together.value) : "–" }), makeElement("span", { text: `Correlation of monthly returns. ${verdict}` })]),
      makeElement("p", {}, [makeElement("strong", { text: shared === null ? "–" : percent(shared, 0) }), makeElement("span", { text: shared === null ? "Overlap: needs holdings for both." : "Overlap, from each fund's holdings (top 10 unless a full file is loaded)." })]),
    ]),
    makeElement("p", { className: "table-intro", text: "Marked in each row: the higher return, the lower volatility and the smaller fall. Total returns in pounds, dividends reinvested." }),
    makeElement("div", { className: "table-wrap" }, table));
}

/* About the data */
const DATA_SOURCES = [
  ["Prices", "Month end closing prices for 10 years from Yahoo Finance, converted to pounds with Yahoo's exchange rates. Prices quoted in pence are divided by 100, and all are adjusted so dividends count as reinvested."],
  ["Latest prices", "The latest price and today's move for anything you add. Run on your own computer, the site refreshes them every minute; this online copy uses prices saved each morning."],
  ["Holdings", "Each fund's 10 largest holdings and its sector split, as Yahoo lists them. Yahoo has none for Scottish Mortgage or the gilt fund, so theirs come from the managers' own websites, as at 31 October 2026: scottishmortgage.com and vanguardinvestor.co.uk."],
  ["Company figures", "Revenue and market value for each company you search, from Yahoo's latest figures."],
  ["Expected returns", "The Monte Carlo simulation uses the midpoints of Vanguard's 10 year return outlook for UK investors in pounds (Vanguard Capital Markets Model, data as at 30 June 2026): 5.5% a year for global and US equity funds, and 5.2% for the UK government bond fund, using UK aggregate bonds as the closest published figure. You can change any of them under Settings, Funds."],
  ["Fees", "Each fund's ongoing charge, the yearly fee taken out of the fund, from its latest documents: Vanguard for VWRP, VUSA and the gilt fund (2026) and VFEM (November 2025), iShares for CNX1, Fundsmith's June 2026 factsheet and Scottish Mortgage's annual report to 31 March 2026. Each source is listed next to its fee under Data coverage."],
  ["Benchmarks", "Each active fund is measured against the index its own factsheet names. Fundsmith uses the MSCI World index, priced through the iShares Core MSCI World tracker (SWDA). Scottish Mortgage uses the FTSE All World index, which VWRP tracks."],
];
// Each term: what it means in plain words, then the technical definition used in the calculations.
const GLOSSARY = [
  ["Return", "How much your money grew over the period.", "Total return in pounds, with every dividend reinvested."],
  ["Volatility", "How bumpy the ride is. Higher means bigger rises and falls.", "Standard deviation of monthly returns, multiplied by √12 to give a yearly figure."],
  ["Maximum drawdown", "The worst fall from a high point before the value recovered.", "(Lowest value after a peak − peak) ÷ peak, over the whole period."],
  ["Return to volatility", "How much return you got for each unit of bumpiness. Higher is better.", "Annualised return ÷ annualised volatility. Above 0.5 is reasonable."],
  ["Correlation", "How closely two investments rise and fall together.", "Pearson correlation of monthly returns, from −1 to 1. 0.7 or more is high."],
  ["Overlap", "How much of two investments is the same companies.", "Σ min(weight in fund A, weight in fund B) across every company both hold."],
  ["Concentration", "How much of your money sits in just a few companies.", "Sum of the 10 largest company weights, with your money split across your Portfolio at its weights."],
  ["Ongoing charge", "The yearly fee a fund takes for running your money. You never pay it directly: it comes out of the fund's value.", "The ongoing charges figure (OCF): yearly running costs ÷ average fund size. 0.94% means £94 a year on every £10,000."],
  ["Benchmark", "The yardstick an active fund is measured against.", "The index named in the fund's own factsheet, priced through a tracker fund of that index."],
  ["Excess return", "How far ahead of, or behind, the benchmark a fund was each year.", "Average of (fund return − benchmark return), annualised."],
  ["Tracking error", "How far a fund strays from its benchmark from year to year.", "Standard deviation of the excess returns, annualised."],
  ["t statistic", "Whether a fund's lead is steady enough to trust rather than luck.", "Excess return ÷ tracking error × √years. 2 or more is significant."],
  ["Information ratio", "Extra return for each 1% a manager strays from the benchmark.", "Excess return ÷ tracking error, both annualised. Above 0.5 is uncommon and above 1 is rare."],
  ["Beta", "How strongly a fund follows its benchmark's moves.", "Covariance of fund and benchmark monthly returns ÷ variance of the benchmark's monthly returns."],
  ["Up and down capture", "How much of the benchmark's good months a fund kept, and how much of its bad months it took.", "Average fund return ÷ average benchmark return, over months when the benchmark rose (up) or fell (down)."],
  ["Fee hurdle", "The extra return an active fund needs just to match a low cost tracker of the same market.", "Active fund's ongoing charge − ongoing charge of the cheapest tracker of its benchmark."],
  ["Discount to NAV", "How far an investment trust's share price is below the value of what it owns.", "(Share price − net asset value per share) ÷ net asset value per share. Negative is a discount."],
  ["Gearing", "Borrowing to invest. It makes rises bigger and falls bigger.", "AIC net gearing: (total assets − cash − shareholders' funds) ÷ shareholders' funds."],
  ["Monte Carlo simulation", "Thousands of possible futures, played out to show a range rather than one guess.", "10,000 paths, each built from real past months picked at random (a bootstrap), shifted so their average matches the expected return."],
  ["Median", "The middle outcome: half end higher, half end lower.", "The 50th percentile of the simulated end values."],
  ["5th and 95th percentile", "The bad case and the good case.", "1 in 20 simulated paths end below the 5th percentile, and 1 in 20 end above the 95th."],
];

// One glossary entry as a term and its meaning, with the technical version underneath.
function glossaryEntry([term, plain, technical]) {
  return [makeElement("dt", { text: term }), makeElement("dd", {}, [makeElement("span", { className: "term-plain", text: plain }),
    makeElement("span", { className: "term-technical" }, [makeElement("b", { text: "Technical: " }), technical])])];
}
const glossaryTerm = (name) => GLOSSARY.find(([term]) => term === name);
const LIMITS = [
  ["Past figures", "Past returns, volatility and correlation describe history. They do not predict the future."],
  ["Holdings", "Overlap uses each fund's 10 largest holdings unless you load full files, so the true overlap is higher."],
  ["Scottish Mortgage sectors", "If you switch it on in Settings: it publishes no sector split this page can read, so its sectors come from its 10 largest holdings, about half the trust. Four of those are private companies with no share price."],
  ["Expected returns", "Every share fund is given the same 5.5% a year, so the simulation tells them apart only by how much they rise and fall."],
  ["Benchmarks", "An index is priced through a tracker fund, whose small fee makes the index look very slightly worse than it is."],
  ["Monthly prices", "Prices are month end closes, so moves within a month are not counted in the risk figures."],
  ["Costs", "Fees are the ongoing charge only. Platform fees, dealing charges and spreads depend on where you buy, so they are left out."],
  ["Peer group", "Investment trusts are compared with the nine trusts in the AIC Global sector on 4 December 2026. Trusts that closed or merged earlier are missing, so that group looks slightly better than it was. Trackers are compared with the main UK listed trackers of the same index."],
  ["Currency", "Most of these investments own dollar assets but are priced in pounds, so part of their correlation is the pound's own moves. The Volatility and correlation section measures how much."],
  ["News", "Everything is worked out from numbers. News and events only show once they move prices or figures."],
  ["Your situation", "The results do not account for your goals, timeline, tax or attitude to risk. They are not financial advice or a recommendation to buy, hold or sell anything."],
];

function holdingsSource(key) {
  const held = analysis.holdings[key];
  if (!held?.length) return "";
  if (held.length === 1 && held[0].weight > 0.99) return "Single company";
  if (analysis.yahooHoldings.has(key)) return `Yahoo, top ${held.length}`;
  return PUBLISHED_HOLDINGS[key]?.source || `Your file, ${held.length}`;
}
function feeSource(key) {
  if (analysis.screens[key]?.kind === "company") return null;
  if (PUBLISHED_FEES[key]) return [percent(PUBLISHED_FEES[key][0], 2), PUBLISHED_FEES[key][1]];
  const fee = analysis.fundSettings[key]?.ocf;
  return fee ? [percent(fee, 2), FEE_NOTE[key] || "Yahoo"] : ["N/A", "Not published by Yahoo; see the fund's factsheet"];
}

function renderAbout() {
  document.getElementById("data-now-note").textContent = document.getElementById("data-status").textContent;
  const items = marketItems();
  const table = makeElement("table", { className: "status-table" }, [
    makeElement("tr", {}, ["Fund", "Price history", "Holdings", "Ongoing charge", "Benchmark or verdict"].map((heading) => makeElement("th", { text: heading }))),
    ...items.map((item) => {
      const series = priceSeries(item.key);
      const rating = analysis.kpi.ratings?.find((rating) => rating.symbol === item.key)?.rating;
      return makeElement("tr", {}, [
        makeElement("td", {}, [makeElement("span", { className: "data-name" }, [avatar(item), makeElement("strong", { text: item.name })])]),
        makeElement("td", {}, [makeElement("strong", { text: series.length ? `${(series.length / 12).toFixed(1)} years` : "None" }),
          makeElement("span", { text: series.length ? `${monthLabel(series[0][0])} to ${monthLabel(series.at(-1)[0])}` : "" })]),
        makeElement("td", { text: holdingsSource(item.key) }),
        makeElement("td", {}, feeSource(item.key) ? [makeElement("strong", { text: feeSource(item.key)[0] }), makeElement("span", { text: feeSource(item.key)[1] })] : []),
        makeElement("td", {}, rating ? [makeElement("strong", { className: `verdict-text ${/^Reliably beat/.test(rating) ? "up" : /trailed/i.test(rating) ? "down" : ""}`, text: rating })]
          : [makeElement("span", { className: "cell-text", text: trackerLabel(item.key) || (item.kind === "company" ? "Company, not rated" : "Tracker") })]),
      ]);
    }),
  ]);
  const warnings = analysis.warnings.length ? makeElement("ul", { className: "data-warnings" }, analysis.warnings.map((warning) => makeElement("li", { text: warning }))) : null;
  document.getElementById("data-now").replaceChildren(makeElement("div", { className: "table-wrap" }, table), ...(warnings ? [warnings] : []));
  document.getElementById("data-sources").replaceChildren(infoRows(DATA_SOURCES));
  // Glossary as a table: the term, what it means, and how it is worked out.
  document.getElementById("glossary").replaceChildren(makeElement("div", { className: "table-wrap" }, makeElement("table", { className: "glossary-table" }, [
    makeElement("tr", {}, ["Term", "Meaning", "How it is worked out"].map((heading) => makeElement("th", { text: heading }))),
    ...GLOSSARY.map(([term, plain, technical]) => makeElement("tr", {}, [makeElement("td", { className: "glossary-term", text: term }), makeElement("td", { text: plain }), makeElement("td", { className: "glossary-technical", text: technical })])),
  ])));
  document.getElementById("limits").replaceChildren(infoRows(LIMITS));
}

/* Keep pages in step */
function refreshPages() {
  analysis.chartWidthUsed = chartWidth();
  if (currentView === "overview") renderOverview();
  if (currentView === "compare") renderCompare();
  if (currentView === "about") renderAbout();
}
const runAnalysisBeforePages = runAnalysis;
runAnalysis = function () { runAnalysisBeforePages(); refreshPages(); };
const renderMarketsBeforePages = renderMarkets;
renderMarkets = function () { renderMarketsBeforePages(); if (currentView === "overview") renderOverview(); if (currentView === "compare") renderCompare(); };

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (currentView === "analysis" && Math.abs(chartWidth() - (analysis.chartWidthUsed || 0)) > 40) runAnalysis();
    else refreshPages();
  }, 250);
});

route();


/* ---------- Compare: search an ETF or fund to set against the first choice ---------- */
(function setUpCompareSearch() {
  const input = document.getElementById("compare-search"), list = document.getElementById("compare-results"), note = document.getElementById("compare-search-note");
  if (!input) return;
  let results = [], timer = 0, active = -1;
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; };
  const paint = () => list.querySelectorAll("li").forEach((item, position) => item.setAttribute("aria-selected", String(position === active)));
  async function pick(result) {
    close(); input.value = "";
    note.textContent = `Loading ${result.name}…`;
    const key = (await chooseResult(result)) || watchBySymbol(result.symbol)?.key;
    pendingCompareB = key;
    const entry = key && analysis.watch.get(key);
    note.textContent = entry && entry.error ? `${result.name} could not be loaded: ${entry.error}` : `${result.name} is now the second choice.`;
    renderCompare();
  }
  function render() {
    if (!results.length) { list.replaceChildren(makeElement("li", { className: "compare-empty", text: "Nothing matches. Try the full name or the ticker." })); }
    else list.replaceChildren(...results.map((result, i) => {
      const option = makeElement("li", { role: "option", id: `compare-opt-${i}`, "aria-selected": "false" }, [
        makeElement("strong", { text: result.name }), makeElement("span", { text: `${result.symbol}, ${result.exchange}, ${result.type}` })]);
      option.addEventListener("mousedown", (event) => { event.preventDefault(); pick(result); });
      return option;
    }));
    list.hidden = false; input.setAttribute("aria-expanded", "true");
  }
  input.addEventListener("input", () => {
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length < 2) { close(); return; }
    timer = setTimeout(async () => {
      try {
        const found = await getJson(`/api/search?q=${encodeURIComponent(query)}`, { quiet: true });
        if (input.value.trim() !== query) return;
        results = (found.results || []).filter((result) => /etf|fund|equity/i.test(result.type || ""));   // anything that can go head to head
        active = results.length ? 0 : -1; render(); paint();
      } catch (error) {
        list.replaceChildren(makeElement("li", { className: "compare-empty" }, [`Search failed. ${plainError(error)} `, retryButton(() => input.dispatchEvent(new Event("input")))]));
        list.hidden = false;
      }
    }, 250);
  });
  input.addEventListener("keydown", (event) => {
    if (list.hidden || !results.length) return;
    if (event.key === "ArrowDown") { active = (active + 1) % results.length; paint(); event.preventDefault(); }
    else if (event.key === "ArrowUp") { active = (active - 1 + results.length) % results.length; paint(); event.preventDefault(); }
    else if (event.key === "Enter" && active >= 0) { pick(results[active]); event.preventDefault(); }
    else if (event.key === "Escape") close();
  });
  input.addEventListener("blur", () => setTimeout(close, 120));
})();

/* About: each reference part folds away behind its heading, so on a phone the page is a short list to open as
   needed. Phones start folded and laptops open. The FAQ and the important information are left as they are. */
(function foldAboutParts() {
  const folded = matchMedia("(max-width: 760px)").matches;
  document.querySelectorAll("#view-about > article.card").forEach((card, i) => {
    const heading = card.querySelector(".card-head h2");
    const body = makeElement("div", { id: `about-part-${i}`, className: "about-part-body" },
      [...card.children].filter((child) => !child.classList.contains("card-head")));
    card.append(body);
    const toggle = makeElement("button", { type: "button", className: "about-toggle", "aria-expanded": String(!folded), "aria-controls": body.id }, [heading.textContent]);
    heading.replaceChildren(toggle);
    body.hidden = folded;
    toggle.addEventListener("click", () => {
      body.hidden = !body.hidden;
      toggle.setAttribute("aria-expanded", String(!body.hidden));
    });
  });
})();
