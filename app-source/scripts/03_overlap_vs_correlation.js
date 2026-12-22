/* Overlap against correlation: do funds that share holdings also rise and fall together? */

const TOGETHER = 0.7;     // correlation at which two funds are treated as moving together
const SIMILAR = 0.15;     // shared holdings at which two funds are treated as similar

function pairVerdict(pair) {
  if (pair.corr >= TOGETHER && pair.overlap >= SIMILAR) return ["high", "Similar holdings, move together"];
  if (pair.corr >= TOGETHER) return ["mid", "Different holdings, still move together"];
  return ["low", "Move less alike, which spreads risk"];
}

function pairScatter(pairs, link) {
  const width = chartWidth(), narrow = width < 560;
  const height = narrow ? 340 : 460;
  const left = 72, right = 24, top = 56, bottom = 72;
  // Axes fitted to the data: overlap in 5% steps just past the largest pair, correlation from just below the lowest pair.
  const xEnd = Math.max(0.1, Math.ceil((Math.max(...pairs.map((pair) => pair.overlap)) + 0.02) / 0.05) * 0.05);
  const xTicks = Array.from({ length: Math.round(xEnd / 0.05) + 1 }, (_, i) => +(i * 0.05).toFixed(2)).filter((tick, i, all) => !narrow || i % 2 === 0 || i === all.length - 1);
  const yStart = Math.max(-1, Math.floor((Math.min(...pairs.map((pair) => pair.corr)) - 0.05) * 10) / 10);
  const yTicks = Array.from({ length: Math.round((1 - yStart) * 10) + 1 }, (_, i) => +(yStart + i * 0.1).toFixed(1));
  const xMax = xTicks.at(-1), yMin = yTicks[0], yMax = yTicks.at(-1);
  const x = (value) => left + (value / xMax) * (width - left - right);
  const y = (value) => top + (1 - (value - yMin) / (yMax - yMin)) * (height - top - bottom);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "chart pair-scatter");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", pairs.map((pair) => `${pair.a} and ${pair.b}: ${percent(pair.overlap, 0)} shared, ${fixed(pair.corr)} move together`).join("; "));
  const add = (tag, attributes, text) => {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [attribute, attributeValue] of Object.entries(attributes)) node.setAttribute(attribute, attributeValue);
    if (text !== undefined) node.textContent = text;
    svg.append(node);
    return node;
  };
  for (const tick of yTicks) {
    add("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), class: "grid" });
    add("text", { x: left - 12, y: y(tick) + 5, "text-anchor": "end" }, fixed(tick, 1));
  }
  for (const tick of xTicks) add("text", { x: x(tick), y: height - 40, "text-anchor": "middle" }, percent(tick, 0));
  add("text", { x: (left + width - right) / 2, y: height - 10, "text-anchor": "middle", class: "axis-title" }, "Overlap");
  add("text", { x: 16, y: (top + height - bottom) / 2, "text-anchor": "middle", class: "axis-title", transform: `rotate(-90 16 ${(top + height - bottom) / 2})` }, "Correlation");
  // Two thresholds split the chart into plain areas, named in their corners.
  add("line", { x1: left, x2: width - right, y1: y(TOGETHER), y2: y(TOGETHER), class: "threshold" });
  add("line", { x1: x(SIMILAR), x2: x(SIMILAR), y1: top, y2: height - bottom, class: "threshold" });
  if (!narrow) {
    add("text", { x: left + 12, y: y(TOGETHER) - 12, "text-anchor": "start", class: "zone-label" }, "Different holdings, move together");
    add("text", { x: width - right - 10, y: y(TOGETHER) - 10, "text-anchor": "end", class: "zone-label" }, "Similar holdings, move together");
    add("text", { x: width - right - 10, y: height - bottom - 12, "text-anchor": "end", class: "zone-label" }, "Move apart");
  }
  // Every pair is named on the chart when there are few enough to read (up to 10, which is five funds).
  // With more, the highest overlap and the highest and lowest correlation are named, and the rest show on pointing.
  const byOverlap = [...pairs].sort((pairA, pairB) => pairB.overlap - pairA.overlap), byCorr = [...pairs].sort((pairA, pairB) => pairB.corr - pairA.corr);
  const named = pairs.length <= 10 ? new Set(pairs) : new Set([byOverlap[0], byCorr[0], byCorr.at(-1)]);
  const dots = new Map();
  const DOT_RADIUS = 7, HIT_RADIUS = 16;
  for (const pair of byOverlap) {
    const dot = add("circle", { cx: x(pair.overlap), cy: y(pair.corr), r: DOT_RADIUS, class: `pair-dot ${pairVerdict(pair)[0]}`, tabindex: "0" });
    dot.append(Object.assign(document.createElementNS(svgNamespace, "title"), { textContent: `${pair.a} and ${pair.b}: overlap ${percent(pair.overlap, 0)}, correlation ${fixed(pair.corr)}` }));
    dots.set(pair, dot);
  }
  // Labels are placed one by one: the first spot beside its dot that clears every other label, every dot and the
  // zone names wins. A label that had to move away from its dot gets a thin line back to it.
  const CHAR_WIDTH = 8.2, LABEL_HEIGHT = 18;
  const taken = [...svg.querySelectorAll(".zone-label")].map((zone) => {
    const width = zone.textContent.length * 7.4, zoneX = Number(zone.getAttribute("x")), zoneY = Number(zone.getAttribute("y"));
    const startX = zone.getAttribute("text-anchor") === "end" ? zoneX - width : zoneX;
    return { x1: startX, x2: startX + width, y1: zoneY - 14, y2: zoneY + 4 };
  });
  for (const dot of dots.values()) {
    const centreX = Number(dot.getAttribute("cx")), centreY = Number(dot.getAttribute("cy"));
    taken.push({ x1: centreX - DOT_RADIUS - 2, x2: centreX + DOT_RADIUS + 2, y1: centreY - DOT_RADIUS - 2, y2: centreY + DOT_RADIUS + 2 });
  }
  const overlaps = (box) => taken.some((other) => box.x1 < other.x2 && box.x2 > other.x1 && box.y1 < other.y2 && box.y2 > other.y1);
  const insidePlot = (box) => box.x1 >= left && box.x2 <= width - right && box.y1 >= top && box.y2 <= height - bottom;
  // Dots that sit almost on top of each other share one label, so it is clear which names go with which dot.
  const groups = [];
  for (const pair of byCorr.filter((pair) => named.has(pair))) {
    const pairX = x(pair.overlap), pairY = y(pair.corr);
    const near = groups.find((group) => Math.hypot(group.cx - pairX, group.cy - pairY) < 10);
    if (near) near.pairs.push(pair); else groups.push({ cx: pairX, cy: pairY, pairs: [pair] });
  }
  const labels = new Map();
  for (const group of groups) {
    const pair = group.pairs[0];
    const centreX = group.cx, centreY = group.cy, label = group.pairs.map((member) => `${member.a} and ${member.b}`).join(", ");
    const labelWidth = label.length * CHAR_WIDTH;
    const candidates = [];
    for (const step of [0, 1, 2, 3, 4, 5]) {
      const shift = step * (LABEL_HEIGHT + 2);
      candidates.push(
        { x1: centreX + 14, y1: centreY - LABEL_HEIGHT / 2 - shift }, { x1: centreX - 14 - labelWidth, y1: centreY - LABEL_HEIGHT / 2 - shift },
        { x1: centreX + 14, y1: centreY - LABEL_HEIGHT / 2 + shift }, { x1: centreX - 14 - labelWidth, y1: centreY - LABEL_HEIGHT / 2 + shift },
        { x1: centreX - labelWidth / 2, y1: centreY - 16 - LABEL_HEIGHT - shift }, { x1: centreX - labelWidth / 2, y1: centreY + 16 + shift });
    }
    const spot = candidates.map((candidate) => ({ ...candidate, x2: candidate.x1 + labelWidth, y2: candidate.y1 + LABEL_HEIGHT }))
      .find((box) => insidePlot(box) && !overlaps(box));
    if (!spot) continue;   // no free space: this pair still shows its name when pointed at
    taken.push(spot);
    const labelX = spot.x1, labelY = spot.y2 - 4;
    const nearestX = Math.max(spot.x1, Math.min(centreX, spot.x2)), nearestY = Math.max(spot.y1, Math.min(centreY, spot.y2));
    if (Math.hypot(nearestX - centreX, nearestY - centreY) > 22) {
      add("line", { x1: centreX, y1: centreY, x2: nearestX, y2: nearestY, class: "dot-leader" });
    }
    labels.set(pair, add("text", { x: labelX, y: labelY, "text-anchor": "start", class: "dot-label" }, label));
  }
  // A larger, invisible circle over each dot makes it easier to point at.
  const hitAreas = new Map();
  dots.forEach((dot, pair) => {
    hitAreas.set(pair, add("circle", { cx: dot.getAttribute("cx"), cy: dot.getAttribute("cy"), r: HIT_RADIUS, class: "pair-hit" }));
  });
  // A readout for whichever pair is pointed at, on the chart or in the list.
  // Sits in its own strip above the plot, so it never covers a dot.
  const tip = add("text", { x: left, y: 26, class: "dot-readout" }, "");
  const hint = add("text", { x: left, y: 26, class: "dot-hint" }, "Point at a dot or a pair below to see its figures");
  // Pointing at a pair draws guide lines to both axes and a small card beside the dot with its figures and what they mean.
  const guideX = add("line", { class: "pair-guide" }), guideY = add("line", { class: "pair-guide" });
  const card = add("g", { class: "pair-card" });
  const cardBox = document.createElementNS(svgNamespace, "rect"); cardBox.setAttribute("rx", "8"); card.append(cardBox);
  const cardLines = [0, 1, 2].map((lineNumber) => { const line = document.createElementNS(svgNamespace, "text"); line.setAttribute("class", lineNumber === 0 ? "pair-card-title" : "pair-card-text"); card.append(line); return line; });
  const show = (pair) => {
    svg.classList.toggle("pointing", Boolean(pair));
    dots.forEach((dot, pairIndex) => dot.classList.toggle("on", pairIndex === pair));
    tip.textContent = "";
    hint.style.display = pair ? "none" : "";
    [guideX, guideY, card].forEach((element) => element.style.display = pair ? "" : "none");
    if (!pair) return;
    const centreX = x(pair.overlap), centreY = y(pair.corr);
    Object.entries({ x1: centreX, x2: centreX, y1: centreY, y2: height - bottom }).forEach(([attribute, attributeValue]) => guideX.setAttribute(attribute, attributeValue));
    Object.entries({ x1: left, x2: centreX, y1: centreY, y2: centreY }).forEach(([attribute, attributeValue]) => guideY.setAttribute(attribute, attributeValue));
    const lines = [`${pair.a} and ${pair.b}`, `Overlap ${percent(pair.overlap, 0)}   Correlation ${fixed(pair.corr)}`, pairVerdict(pair)[1]];
    const cardWidth = Math.max(...lines.map((line, i) => line.length * (i === 0 ? 8.4 : 7.4))) + 28, cardHeight = 82;
    let boxX = centreX + 16, boxY = centreY - cardHeight - 12;
    if (boxX + cardWidth > width - right) boxX = centreX - 16 - cardWidth;
    if (boxY < 4) boxY = centreY + 16;
    cardBox.setAttribute("x", boxX); cardBox.setAttribute("y", boxY); cardBox.setAttribute("width", cardWidth); cardBox.setAttribute("height", cardHeight);
    lines.forEach((text, i) => { cardLines[i].textContent = text; cardLines[i].setAttribute("x", boxX + 14); cardLines[i].setAttribute("y", boxY + 24 + i * 22); });
  };
  show(null);
  dots.forEach((dot, pair) => {
    dot.addEventListener("focus", () => show(pair)); dot.addEventListener("blur", () => show(null));
    const hit = hitAreas.get(pair);
    hit.addEventListener("pointerenter", () => show(pair)); hit.addEventListener("pointerleave", () => show(null));
  });
  svg.showPair = show;
  return svg;
}

// Every pair as a table: group, pair, overlap, correlation and what the pair means. Pointing at a row marks it on the chart.
function pairRows(pairs, chart) {
  const head = makeElement("thead", {}, makeElement("tr", {}, ["Pair", "Overlap", "Correlation", "What it means"].map((heading, i) =>
    makeElement("th", { text: heading, className: i === 1 || i === 2 ? "num" : "" }))));
  const body = makeElement("tbody", {}, [...pairs].sort((pairA, pairB) => pairB.corr - pairA.corr).map((pair) => {
    const [tone, verdict] = pairVerdict(pair);
    const row = makeElement("tr", { tabindex: "0" }, [
      makeElement("td", {}, [makeElement("span", { className: "pair-line-name" }, [makeElement("i", { className: `pair-dot-key ${tone}` }), `${pair.a} and ${pair.b}`])]),
      makeElement("td", { className: "num", text: percent(pair.overlap, 0) }),
      makeElement("td", { className: "num", text: fixed(pair.corr) }),
      makeElement("td", { className: "pair-meaning", text: verdict })]);
    for (const [on, off] of [["pointerenter", "pointerleave"], ["focus", "blur"]]) {
      row.addEventListener(on, () => chart.showPair?.(pair)); row.addEventListener(off, () => chart.showPair?.(null));
    }
    return row;
  }));
  return makeElement("div", { className: "table-wrap pair-table-wrap" }, makeElement("table", { className: "pair-table" }, [head, body]));
}

reportOverlapVsCorrelation = function () {
  const meta = { id: "co-movement", section: "Overlap and price moves", title: "Do investments that own the same companies move together?" };
  const funds = includedFunds().filter((fund) => analysis.prices[fund] && analysis.holdings[fund]);
  if (funds.length < 3 || !analysis.overlapPairs) return notEnough(meta.id, meta.section, meta.title, "Needs holdings and prices for at least three of your investments.");
  const { months, returns } = monthlyReturns(funds);
  if (months.length < 13) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months of prices that every investment shares.");
  const overlapByPair = new Map(analysis.overlapPairs.map((overlapPair) => [[overlapPair.a, overlapPair.b].sort().join("|"), overlapPair.overlap]));
  const pairs = [];
  funds.forEach((fundA, i) => funds.slice(i + 1).forEach((fundB) => {
    const overlap = overlapByPair.get([fundA, fundB].sort().join("|"));
    if (Number.isFinite(overlap)) pairs.push({ a: fundA, b: fundB, overlap, corr: correlation(returns[fundA], returns[fundB]) });
  }));
  if (pairs.length < 3) return notEnough(meta.id, meta.section, meta.title, "Needs at least three pairs of investments with holdings and prices.");
  const link = correlation(pairs.map((pair) => pair.overlap), pairs.map((pair) => pair.corr));
  const strength = Math.abs(link) >= 0.5 ? "clearly" : Math.abs(link) >= 0.3 ? "somewhat" : "barely";
  const together = pairs.filter((pair) => pair.corr >= TOGETHER);
  const differentButTogether = together.filter((pair) => pair.overlap < SIMILAR);
  const mostAlike = [...pairs].sort((pairA, pairB) => pairB.overlap - pairA.overlap)[0];
  const bestSpread = [...pairs].sort((pairA, pairB) => pairA.corr - pairB.corr)[0];
  const chart = pairScatter(pairs, link);

  const facts = makeElement("div", { className: "pair-facts three" }, [
    makeElement("p", {}, [makeElement("span", { className: "caption", text: "Highest overlap" }), makeElement("strong", { text: `${mostAlike.a} and ${mostAlike.b}` }),
      makeElement("span", { text: `Overlap ${percent(mostAlike.overlap, 0)}, correlation ${fixed(mostAlike.corr)}.` })]),
    makeElement("p", {}, [makeElement("span", { className: "caption", text: "Lowest correlation" }), makeElement("strong", { text: `${bestSpread.a} and ${bestSpread.b}` }),
      makeElement("span", { text: `Correlation ${fixed(bestSpread.corr)}, overlap ${percent(bestSpread.overlap, 0)}.` })]),
    makeElement("p", {}, [makeElement("span", { className: "caption", text: "Correlation 0.7 or more" }), makeElement("strong", { text: `${together.length} of ${pairs.length} pairs` }),
      makeElement("span", { text: differentButTogether.length ? `${differentButTogether.length} of them have under ${percent(SIMILAR, 0)} overlap.` : "All of them have high overlap." })]),
  ]);

  return finding({
    ...meta,
    headline: [`Investments that share more holdings tend to move more alike (r = ${fixed(link)}). `,
      together.length === pairs.length ? `All ${pairs.length} pairs move closely` : `${together.length} of ${pairs.length} pairs move closely`,
      differentButTogether.length ? `, including ${differentButTogether.length} that share under ${percent(SIMILAR, 0)}, because they all follow the same market.` : ".",
      pairs.length < 10 ? ` With only ${pairs.length} pairs, treat this as a hint rather than proof.` : ""],
    figure: [
      facts,
      makeElement("h3", { text: "Overlap against correlation" }),
      chart,
      makeElement("div", { className: "legend" }, [
        makeElement("span", {}, [makeElement("i", { className: "pair-dot-key high" }), "Similar holdings, move together (15% overlap or more, correlation 0.7 or more)"]),
        makeElement("span", {}, [makeElement("i", { className: "pair-dot-key mid" }), "Different holdings, still move together"]),
        makeElement("span", {}, [makeElement("i", { className: "pair-dot-key low" }), "Move less alike (correlation under 0.7)"]),
        makeElement("span", {}, [makeElement("i", { className: "threshold-key" }), "Thresholds: 0.7 correlation, 15% overlap"]),
      ]),
      makeElement("h3", { text: `All ${pairs.length} pairs, by correlation` }),
      pairRows(pairs, chart),
    ],
    // No numbers table here: the chart labels every pair.
  });
};

/* Heatmaps: pointing at a square names the pair, says what the number means and marks its row and column. */
(function heatmapReadout() {
  const meaning = (section, value) => {
    const number = parseFloat(String(value).replace("−", "-"));
    if (section === "finding-overlap") return `${value} of their 10 largest holdings are the same companies. ${number >= 30 ? "High overlap (30% or more)." : number >= 10 ? "Moderate overlap (10% to 30%)." : "Low overlap (under 10%)."}`;
    return `their monthly returns have a correlation of ${value}. ${number >= 0.9 ? "Very high (0.9 or more): they rose and fell almost in step." : number >= 0.7 ? "High (0.7 to 0.9): they usually moved the same way." : number >= 0.4 ? "Moderate (0.4 to 0.7): they partly moved together." : "Low (under 0.4): they often moved differently."}`;
  };
  const readoutFor = (wrap) => {
    let box = wrap.previousElementSibling;
    if (!box || !box.classList.contains("heat-readout")) {
      box = makeElement("p", { className: "heat-readout", "aria-live": "polite", text: "Point at a square to read it." });
      wrap.before(box);
    }
    return box;
  };
  const clear = (table) => table.querySelectorAll(".heat-on").forEach((element) => element.classList.remove("heat-on"));
  document.addEventListener("pointerover", (event) => {
    const cell = event.target.closest?.("table.heat td");
    if (!cell) return;
    const table = cell.closest("table"), row = cell.parentElement, column = [...row.children].indexOf(cell);
    const rowName = row.firstElementChild.textContent, colName = table.rows[0].children[column]?.textContent;
    clear(table);
    row.firstElementChild.classList.add("heat-on"); table.rows[0].children[column]?.classList.add("heat-on"); cell.classList.add("heat-on");
    const wrap = table.closest(".table-wrap") || table;
    const section = table.closest(".finding")?.id || "";
    readoutFor(wrap).textContent = rowName === colName ? `${rowName} with itself, always 1.00, so it is left plain.`
      : `${withKind(rowName)} and ${withKind(colName)}: ${meaning(section, cell.textContent.trim())}`;
  });
  document.addEventListener("pointerout", (event) => {
    const table = event.target.closest?.("table.heat");
    if (table && !table.contains(event.relatedTarget)) {
      clear(table);
      const wrap = table.closest(".table-wrap") || table, box = wrap.previousElementSibling;
      if (box?.classList.contains("heat-readout")) box.textContent = "Point at a square to read it.";
    }
  });
})();
