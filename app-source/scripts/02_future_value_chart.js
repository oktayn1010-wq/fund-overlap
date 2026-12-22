/* Future value: the projection chart, showing the range of outcomes for each fund over 10 years. */

const PROJECTION_BANDS = [5, 25, 50, 75, 95];

function projectionPercentiles(values, paths, months) {
  const bands = PROJECTION_BANDS.map(() => []);
  const column = new Float64Array(paths);
  for (let month = 0; month <= months; month++) {
    for (let path = 0; path < paths; path++) column[path] = values[path * (months + 1) + month];
    column.sort();
    PROJECTION_BANDS.forEach((projectionBand, i) => bands[i].push(percentileOf(column, projectionBand)));
  }
  return bands;   // [5th, 25th, 50th, 75th, 95th], each a value per month
}

function projectionChart(box, bands, start, colour, top, focus = 2) {
  const width = chartWidth(), height = width < 560 ? 320 : 480;
  const left = 80, right = 132, topPad = 20, bottom = 44;
  const months = bands[0].length - 1;
  const ticks = coverTicks(0, top, 5);
  const high = ticks.at(-1);
  const x = (month) => left + (month / months) * (width - left - right);
  const y = (value) => topPad + (1 - value / high) * (height - topPad - bottom);
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "projection-chart");
  svg.setAttribute("role", "img");
  const add = (tag, attributes, text) => {
    const node = document.createElementNS(svgNamespace, tag);
    for (const [attribute, attributeValue] of Object.entries(attributes)) node.setAttribute(attribute, attributeValue);
    if (text !== undefined) node.textContent = text;
    svg.append(node);
    return node;
  };
  const area = (lowBand, highBand) => lowBand.map((value, month) => `${x(month)},${y(highBand[month])}`).concat(lowBand.map((value, month) => `${x(month)},${y(value)}`).reverse()).join(" ");
  for (const tick of ticks) {
    add("line", { x1: left, x2: width - right, y1: y(tick), y2: y(tick), class: "grid" });
    add("text", { x: left - 12, y: y(tick) + 5, "text-anchor": "end" }, compactPounds(tick));
  }
  for (let year = 0; year <= months / 12; year += 2) add("text", { x: x(year * 12), y: height - 12, "text-anchor": "middle" }, year === 0 ? "Today" : `Year ${year}`);
  add("polygon", { points: area(bands[0], bands[4]), fill: colour, "fill-opacity": "0.14" });
  add("polygon", { points: area(bands[1], bands[3]), fill: colour, "fill-opacity": "0.28" });
  add("line", { x1: left, x2: width - right, y1: y(start), y2: y(start), class: "baseline" });
  if (focus !== 2) add("polyline", { points: bands[2].map((value, month) => `${x(month)},${y(value)}`).join(" "), class: "series guide", stroke: colour });
  add("polyline", { points: bands[focus].map((value, month) => `${x(month)},${y(value)}`).join(" "), class: "series", stroke: colour });
  // Name the end of each band on the right, so the chart reads without a legend.
  const ends = [[4, "95th percentile"], [2, "Median"], [0, "5th percentile"]];
  // Top label first, each at least 44px below the one above, then the stack is moved up if it would leave the chart.
  const placed = [];
  for (const [band] of ends) placed.push(Math.max(y(bands[band][months]) + 4, placed.length ? placed.at(-1) + 44 : topPad + 14));
  const overflow = placed.at(-1) - (height - 14);
  if (overflow > 0) placed.forEach((value, i) => { placed[i] = Math.max(topPad + 14 + i * 44, value - overflow); });
  for (const [i, [band, label]] of ends.entries()) {
    const labelY = placed[i];
    add("text", { x: width - right + 12, y: labelY - 14, class: `end-label${band === focus ? " chosen" : ""}` }, label);
    add("text", { x: width - right + 12, y: labelY + 6, class: `end-value${band === focus ? " chosen" : ""}` }, compactPounds(bands[band][months]));
  }
  svg.setAttribute("aria-label", `After 10 years: middle ${pounds(bands[2][months])}, bad case ${pounds(bands[0][months])}, good case ${pounds(bands[4][months])}`);
  box.replaceChildren(svg);
}

// Each mix's spread of outcomes after 10 years, on one shared line, so the three compare at a glance.
function spreadChart(rows, colours, key = "p50") {
  const top = Math.max(...rows.map((row) => row.p95));
  return makeElement("div", { className: "spread" }, rows.map((row) => makeElement("div", { className: "spread-row" }, [
    makeElement("span", { className: "spread-name", text: row.portfolio }),
    makeElement("span", { className: "spread-track" }, [
      makeElement("span", { className: "spread-range", style: `left:${(row.p5 / top) * 100}%;width:${((row.p95 - row.p5) / top) * 100}%;background:${colours[row.portfolio]}` }),
      makeElement("span", { className: "spread-mid", style: `left:${(row[key] / top) * 100}%;background:${colours[row.portfolio]}` }),
    ]),
    makeElement("span", { className: "spread-values" }, [makeElement("strong", { text: pounds(row[key]) }), makeElement("span", { text: `${pounds(row.p5)} to ${pounds(row.p95)}` })]),
  ])));
}

// The main chart projects your whole Portfolio at its weights; the ranked bars show each investment on its own.
// Which outcome to look at: the bad case (5th percentile), the median or the good case (95th percentile).
let projectionScenario = "p50";
const SCENARIOS = { p5: { name: "Bad case", band: 0, note: "5th percentile: 1 in 20 paths end lower" },
  p50: { name: "Median", band: 2, note: "half of the paths end higher, half lower" },
  p95: { name: "Good case", band: 4, note: "95th percentile: 1 in 20 paths end higher" } };
const PORTFOLIO_KEY = "Your Portfolio";

function projectionLabel(key) {
  const entry = analysis.watch?.get(key);
  return entry ? `${entry.name} (${key})` : key;
}

// 10 years of simulated monthly values for a mix of investments, from their shared history and expected returns.
function simulateMix(weights, settings) {
  const names = Object.keys(weights);
  const { months, returns } = monthlyReturns(names);
  if (months.length < 13) return null;
  const covarianceDiagonal = names.map((name) => covariance(returns[name], returns[name]));
  const expected = names.map((name) => analysis.fundSettings[name]?.expected ?? 0.055);
  const means = monthlyMeanReturns(expected, covarianceDiagonal);
  const horizon = 120;
  const [values] = simulatePortfolios(names.map((name) => returns[name]), means, [names.map((name) => weights[name])], horizon, settings.sims, settings.start, settings.seed);
  const bands = projectionPercentiles(values, settings.sims, horizon);
  return { bands, months, p5: bands[0].at(-1), p50: bands[2].at(-1), p95: bands[4].at(-1),
    expected: names.reduce((sum, name, i) => sum + weights[name] * expected[i], 0) };
}

// One investment on its own.
function simulateFund(fund, settings) {
  const result = simulateMix({ [fund]: 1 }, settings);
  return result && { fund, ...result };
}

reportMonteCarlo = function (settings) {
  settings = { ...settings, start: portfolioTotal() || settings.start };   // the Portfolio's own amount in pounds
  const meta = { id: "monte-carlo", section: "Monte Carlo simulation", title: `What could ${pounds(settings.start)} in your Portfolio become in 10 years?` };
  const weights = Object.fromEntries(Object.entries(portfolioWeights()).filter(([, weight]) => weight > 0));
  const results = Object.keys(portfolioWeights()).map((fund) => simulateFund(fund, settings)).filter(Boolean);
  const mix = Object.keys(weights).length ? simulateMix(weights, settings) : null;
  if (!Object.keys(weights).length) return notEnough(meta.id, meta.section, meta.title, "Build your Portfolio on the My Portfolio page and this projects it.");
  if (!mix || !results.length) return notEnough(meta.id, meta.section, meta.title, "Needs at least 13 months of prices that every investment in your Portfolio shares.");
  const chosen = { fund: PORTFOLIO_KEY, ...mix };
  const ranked = [...results].sort((resultA, resultB) => resultB.p5 - resultA.p5);
  analysis.kpi.mc = { best: ranked[0], lowest: ranked.at(-1), portfolio: chosen };
  const weightText = Object.entries(weights).sort((entryA, entryB) => entryB[1] - entryA[1]).map(([fund, weight]) => `${fund} ${percent(weight, 0)}`).join(", ");
  const colour = "var(--ink)";

  const scenario = SCENARIOS[projectionScenario] ? projectionScenario : "p50";
  const outcomes = makeElement("div", { className: "mix-buttons", role: "group", "aria-label": "Outcome to show" }, Object.entries(SCENARIOS).map(([key, info]) => {
    const button = makeElement("button", { type: "button", className: "mix-button outcome", "aria-pressed": String(key === scenario), style: `--tint:${colour}` }, [
      makeElement("span", { className: "mix-name", text: info.name }), makeElement("strong", { text: pounds(chosen[key]) }), makeElement("span", { className: "mix-weights", text: info.note })]);
    button.addEventListener("click", () => { projectionScenario = key; runAnalysis(); });
    return button;
  }));
  const plot = makeElement("div", { className: "projection-plot" });
  projectionChart(plot, chosen.bands, settings.start, colour, Math.max(...chosen.bands[4]), SCENARIOS[scenario].band);

  // The Portfolio and every investment in it, in the chosen scenario, highest first.
  const rowsFor = [chosen, ...results];
  const byScenario = [...rowsFor].sort((resultA, resultB) => resultB[scenario] - resultA[scenario]);
  const spreadRows = byScenario.map((result) => ({ portfolio: result.fund === PORTFOLIO_KEY ? PORTFOLIO_KEY : projectionLabel(result.fund), p5: result.p5, p50: result.p50, p95: result.p95 }));
  const spreadColours = Object.fromEntries(byScenario.map((result) => [result.fund === PORTFOLIO_KEY ? PORTFOLIO_KEY : projectionLabel(result.fund), result.fund === PORTFOLIO_KEY ? colour : fundColour(result.fund)]));
  const spread = spreadChart(spreadRows, spreadColours, scenario);
  spread.querySelectorAll(".spread-row").forEach((row, i) => row.classList.toggle("is-chosen", byScenario[i].fund === PORTFOLIO_KEY));

  return finding({
    ...meta,
    headline: [`Your Portfolio (${weightText}) after 10 years: ${SCENARIOS[scenario].name.toLowerCase()} `, [pounds(chosen[scenario])],
      `, with a range of ${pounds(chosen.p5)} to ${pounds(chosen.p95)}.`],
    figure: [
      outcomes,
      makeElement("div", { className: "projection-key" }, [
        makeElement("span", {}, [makeElement("i", { className: "k-line" }), "Median"]),
        makeElement("span", {}, [makeElement("i", { className: "k-inner" }), "25th to 75th percentile"]),
        makeElement("span", {}, [makeElement("i", { className: "k-outer" }), "5th to 95th percentile"]),
        makeElement("span", {}, [makeElement("i", { className: "k-start" }), `Starting ${pounds(settings.start)}`]),
      ]),
      plot,
      makeElement("p", { className: "caption", text: `Change the weights under Settings, Your Portfolio. The mix uses the ${Math.round(chosen.months.length / 12)} years of monthly prices that every investment in it shares.` }),
      makeElement("h3", { text: `Your Portfolio and each investment on its own after 10 years, ranked by ${SCENARIOS[scenario].name.toLowerCase()}` }),
      spread,
      scenario === "p50" ? makeElement("p", { className: "caption", text: "Medians sit close together because investments of the same type share one expected return. Switch to the bad or good case to see the real difference, and how mixing them narrows the range." }) : null,
      noteBox("How the simulation works", [
        `${settings.sims.toLocaleString("en-GB")} simulated paths for your Portfolio, and for each investment on its own.`,
        "Each simulated month is a real past month picked at random, the same month for every investment, so real crashes are included and investments that fell together still fall together.",
        "Months are shifted so the average matches an expected return: 5.5% a year for shares and 5.2% for UK government bonds, unless changed in Settings.",
        "The Portfolio is rebalanced to its weights every month. Bars run from the 5th to the 95th percentile; the mark is the median.",
      ], "Expected returns: Vanguard's 10 year outlook for UK investors."),
    ].filter(Boolean),
    details: [
      dataTable([{ key: "portfolio", label: "Investment" }, { key: "expected", label: "Expected return", format: (value) => percent(value, 1) },
        { key: "p5", label: "Bad case (5th pct)", format: pounds }, { key: "p50", label: "Middle (median)", format: pounds }, { key: "p95", label: "Good case (95th pct)", format: pounds }],
        [chosen, ...ranked].map((result) => ({ portfolio: result.fund === PORTFOLIO_KEY ? PORTFOLIO_KEY : projectionLabel(result.fund), expected: result.expected, p5: result.p5, p50: result.p50, p95: result.p95 }))),
    ],
  });
};
