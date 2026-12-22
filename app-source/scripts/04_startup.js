/* Start-up: the fund settings panel, the overview figures and the first run of the analysis. */

analysis.excluded = new Set();
// The analysis starts with the five trackers. The two active funds, and anything searched, can be ticked in Settings.
const STARTING_OFF = ["FUNDSMITH", "SMT"];
const MAX_ANALYSED = 10;   // 10 funds make 45 pairs, the most the heatmaps and tables stay readable with
function analysedCount() { return includedFunds().length; }
function startingExclusions() { analysis.excluded.clear(); for (const fund of STARTING_OFF) analysis.excluded.add(fund); }
startingExclusions();
analysis.kpi = {};

function includedFunds() { return fundNames().filter((fund) => !analysis.excluded.has(fund)); }
// A Company joins overlap, correlation and the Portfolio, but has no fee or manager, so it is not rated.
function isCompany(key) { return analysis.watch?.get(key)?.company === true || analysis.holdings[key]?.kind === "company" || analysis.screens?.[key]?.kind === "company"; }
function includedHoldingFunds() { return Object.keys(analysis.holdings).filter((fund) => !analysis.excluded.has(fund)); }

// Called after files load, so it keeps the name the shared code expects.
function renderSettings() {
  ensureSettings();
  renderFundControls();
  renderMixer();
}

// Fundsmith and Scottish Mortgage load with the page but stay out of Settings until you select them (search or switch on).
// Once selected they stay listed for the visit, so unticking one does not make it vanish under your cursor.
const shownInSettings = new Set();
function inSettings(fund) {
  if (!STARTING_OFF.includes(fund)) return true;
  if (!analysis.excluded.has(fund)) shownInSettings.add(fund);
  return shownInSettings.has(fund);
}

function renderFundControls() {
  const box = document.getElementById("fund-controls");
  const priceNames = Object.keys(analysis.prices).sort();
  box.replaceChildren();
  for (const fund of fundNames().filter(inSettings)) {
    const settings = analysis.fundSettings[fund];
    const include = makeElement("input", { type: "checkbox", id: `use-${fund}`, "aria-label": `Include ${fund}` });
    include.checked = !analysis.excluded.has(fund);
    const row = makeElement("div", { className: "fund-row" + (include.checked ? "" : " off") });
    include.addEventListener("change", () => {
      if (include.checked && analysedCount() >= MAX_ANALYSED) {
        include.checked = false;
        const note = document.getElementById("fund-add-note");
        if (note) { note.textContent = `The analysis takes up to ${MAX_ANALYSED} investments. Untick one first.`; note.dataset.state = "error"; }
        return;
      }
      if (include.checked) analysis.excluded.delete(fund); else analysis.excluded.add(fund);
      row.classList.toggle("off", !include.checked);
      renderMixer();
      refresh();
      if (typeof pageStatus === "function") pageStatus("ready", include.checked ? `${fund} added to every chart.` : `${fund} removed from every chart. Tick it again to bring it back.`, 4000);
    });
    const bench = makeElement("select", { id: `bench-${fund}`, "aria-label": `Benchmark for ${fund}` });
    bench.append(new Option("None (tracker)", ""));
    for (const name of priceNames) if (name !== fund) bench.append(new Option(name, name, false, name === settings.benchmark));
    bench.addEventListener("change", () => { settings.benchmark = bench.value; refresh(); });
    row.append(
      makeElement("div", { className: "fund-row-top" }, [include,
        makeElement("label", { className: "fund-name", for: `use-${fund}`, title: fund }, [makeElement("span", { className: "swatch", style: `background:${fundColour(fund)}` }), makeElement("span", { text: fund })]),
        isCompany(fund) ? makeElement("span", { className: "fund-fee-tag", text: "Company, no fee" })
        : makeElement("span", { className: "fund-fee-tag", text: settings.ocf ? `${percent(settings.ocf, 2)} a year fee` : "Fee N/A", title: settings.ocf ? "" : "Yahoo does not publish this fund's fee. Check its factsheet." })]),
      makeElement("label", { className: "fund-line", title: "Expected yearly return used by the Monte Carlo simulation" }, [
        makeElement("span", { text: "Expected return" }),
        makeElement("span", { className: "fund-line-value" }, [
          numberInput(`exp-${fund}`, +(settings.expected * 100).toFixed(2), (value) => { settings.expected = value / 100; refresh(); }, "0.5"),
          makeElement("span", { className: "exp-unit", text: "% a year" })])]),
      makeElement("label", { className: "fund-line" }, [makeElement("span", { text: "Benchmark" }), bench]));
    box.append(row);
  }
}

/* The Portfolio: every investment in the analysis with a weight. Equal weights until you move a slider. */
analysis.portfolio = null;   // null: equal weights; otherwise { investment: weight } as you set it
function portfolioMembers() { return includedFunds().filter((fund) => analysis.prices[fund]); }
function isEqualPortfolio() { return !analysis.portfolio; }
// Each investment's share of the money, adding up to 1. One added after you set weights starts at 0.
function portfolioWeights() {
  const members = portfolioMembers();
  const raw = members.map((fund) => (analysis.portfolio ? analysis.portfolio[fund] ?? 0 : 1));
  const total = raw.reduce((sum, weight) => sum + weight, 0);
  return Object.fromEntries(members.map((fund, i) => [fund, total > 0 ? raw[i] / total : 1 / members.length]));
}

function renderMixer() {
  const tabs = document.getElementById("portfolio-tabs");
  const equal = makeElement("button", { type: "button", text: "Equal weights", "aria-pressed": String(isEqualPortfolio()) });
  equal.addEventListener("click", () => { analysis.portfolio = null; renderMixer(); refresh(); });
  tabs.replaceChildren(equal);
  const shown = portfolioWeights();
  const mixer = document.getElementById("mixer");
  mixer.replaceChildren();
  const rows = {};
  for (const fund of portfolioMembers()) {
    const output = makeElement("output", { text: percent(shown[fund], 0) });
    const slider = makeElement("input", { type: "range", id: `mix-${fund}`, min: "0", max: "100", step: "1", value: String(Math.round(shown[fund] * 100)) });
    rows[fund] = { output, slider };
    slider.addEventListener("input", () => {
      // The first move turns the equal split into your own weights. The others then shrink or grow in proportion
      // to make room, so the Portfolio always adds up to 100%.
      const current = portfolioWeights();
      const chosen = Number(slider.value) / 100;
      const others = Object.keys(current).filter((key) => key !== fund);
      const othersTotal = others.reduce((sum, key) => sum + current[key], 0);
      analysis.portfolio = { [fund]: chosen };
      for (const key of others) analysis.portfolio[key] = othersTotal > 0 ? current[key] / othersTotal * (1 - chosen) : (1 - chosen) / others.length;
      for (const [key, row] of Object.entries(rows)) {
        row.output.textContent = percent(analysis.portfolio[key], 0);
        if (key !== fund) row.slider.value = String(Math.round(analysis.portfolio[key] * 100));
      }
      equal.setAttribute("aria-pressed", "false");
      renderMixerTotal();
      refresh();
    });
    mixer.append(makeElement("div", { className: "slider-row" }, [makeElement("label", { for: slider.id }, [makeElement("span", { className: "swatch", style: `background:${fundColour(fund)}` }), fund]), output, slider]));
  }
  renderMixerTotal();
}

function renderMixerTotal() {
  const box = document.getElementById("mixer-total");
  const members = portfolioMembers();
  const total = analysis.portfolio ? members.reduce((sum, fund) => sum + (analysis.portfolio[fund] ?? 0), 0) : 1;
  const ok = Math.abs(total - 1) < 0.0005;
  box.classList.toggle("bad", !ok);
  const children = [makeElement("span", { text: ok ? "Your Portfolio adds up to 100%" : `Your Portfolio adds up to ${percent(total, 0)}. The analysis scales it to 100%.` })];
  if (!ok && total > 0) {
    const scale = makeElement("button", { className: "btn", type: "button", text: "Scale to 100%" });
    scale.addEventListener("click", () => {
      for (const fund of members) analysis.portfolio[fund] = (analysis.portfolio[fund] ?? 0) / total;
      renderMixer();
      refresh();
    });
    children.push(scale);
  }
  box.replaceChildren(...children);
}

function showSliderValues() {
  const settings = readSettings();
  document.getElementById("out-gross").textContent = percent(settings.gross, 1);
  document.getElementById("out-years").textContent = `${settings.years} years`;
  document.getElementById("out-window").textContent = `${settings.window} months`;
  document.getElementById("out-start").textContent = pounds(settings.start);
}

function tile(label, value, note, target, alert = false) {
  const button = makeElement("button", { className: "tile" + (alert ? " alert" : ""), type: "button", "data-target": target }, [
    makeElement("span", { className: "tile-label", text: label }),
    makeElement("span", { className: "tile-value", text: value }),
    makeElement("span", { className: "tile-note", text: note }),
  ]);
  button.addEventListener("click", () => document.getElementById(target)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  return button;
}

function renderTiles() {
  const figures = analysis.kpi;
  const top = analysis.overlapPairs?.[0];
  const tiles = [
    top ? tile("Highest overlap", percent(top.overlap, 0), `${top.a} and ${top.b}`, "finding-overlap")
        : tile("Highest overlap", "–", "Needs two holdings files", "finding-overlap"),
    figures.concentration ? tile("Top 10 concentration", percent(figures.concentration.portfolioTop, 0),
        `vs ${percent(figures.concentration.marketTop, 0)} in ${figures.concentration.marketFund} alone`, "finding-exposure", figures.concentration.portfolioTop > figures.concentration.marketTop)
      : tile("Top 10 concentration", "–", "Needs holdings files", "finding-exposure"),
    figures.mc ? tile("Strongest 10 yr bad case", pounds(figures.mc.best.p5), `${figures.mc.best.fund}; median ${pounds(figures.mc.best.p50)}`, "finding-monte-carlo")
      : tile("Strongest 10 yr bad case", "–", "Needs prices", "finding-monte-carlo"),
  ];
  const activeFunds = (figures.ratings || []).filter((rating) => rating.kind === "Active fund");
  if (activeFunds.length) {
    const reliable = activeFunds.filter((rating) => rating.reliablyBeat).map((rating) => rating.name);
    tiles.unshift(tile("Active funds that reliably beat VWRP", `${reliable.length} of ${activeFunds.length}`, reliable.join(", ") || "None so far", "finding-recommendations"));
  }
  const tileOrder = ["Active funds that reliably beat", "Strongest 10 yr bad case", "Highest overlap", "Top 10 concentration"];
  const rank = (tile) => tileOrder.findIndex((label) => tile.querySelector(".tile-label").textContent.startsWith(label));
  tiles.sort((tileA, tileB) => rank(tileA) - rank(tileB));
  document.getElementById("tiles").replaceChildren(...tiles);
}

// Each finding gets a plain header row: its number, its report section, and its title.
function numberSections(findings) {
  findings.filter((finding) => finding.classList.contains("finding")).forEach((section, index) => {
    const label = section.querySelector(".eyebrow");
    if (!label) return;
    const reportSection = label.textContent.replace(/^Sections?\s*/, "").split(" · ")[0];
    label.replaceChildren(
      makeElement("span", { className: "section-number", text: String(index + 1).padStart(2, "0") }),
      makeElement("span", { className: "section-name", text: label.textContent.split(" · ")[1] || "" }),
      makeElement("span", { className: "section-ref", text: /^Sections?\s/.test(label.textContent) ? `Report section ${reportSection}` : "Yahoo Finance" }),
    );
  });
}

function runAnalysis() {
  const settings = readSettings();
  showSliderValues();
  const status = document.getElementById("data-status");
  status.textContent = analysis.source === "example" ? "Example data (made up)"
    : analysis.source === "live" ? (analysis.live.saved ? `Yahoo data saved ${analysis.live.fetchedAt}` : `Live from Yahoo, ${analysis.live.fetchedAt}`) : "Your files";
  status.classList.toggle("mine", analysis.source !== "example");
  status.classList.toggle("live", analysis.source === "live");
  document.getElementById("data-detail").textContent = "";
  const warning = document.getElementById("data-warning");
  warning.hidden = analysis.warnings.length === 0;
  warning.replaceChildren(makeElement("strong", { text: "Check these files:" }), makeElement("ul", {}, analysis.warnings.map((warning) => makeElement("li", { text: warning }))));

  analysis.overlapPairs = null;
  analysis.kpi = {};
  const findings = [];
  // Investment questions first; the overlap study follows (co-movement needs overlap's results, so it comes after).
  const builders = [() => reportRecommendations(settings), () => reportMonteCarlo(settings), () => withCurrency(reportRisk()),
    () => withCostNote(reportFees(settings)), () => reportSkill(settings), () => reportCompanies(settings), () => reportPeers(settings), reportOverlap, reportExposure, reportOverlapVsCorrelation];
  for (const build of builders) {
    try { const built = build(); if (built) findings.push(built); }
    catch (error) { findings.push(makeElement("p", { className: "data-warning", text: `Part of the analysis failed: ${error.message}` })); }
  }
  document.getElementById("results").replaceChildren(...findings);
  renderTiles();
  numberSections(findings);
  document.body.classList.remove("busy");
}

// Sliders fire many times a second; wait for a pause before re-running the simulation.
function refresh() {
  showSliderValues();
  document.body.classList.add("busy");
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(runAnalysis, 220);
  if (typeof saveChoices === "function") saveChoices();
  if (typeof renderWatchlist === "function") renderWatchlist();
}

// The Fidelity fund was dropped from the project, so the example data leaves it out too.
const buildExampleDataWithFidelity = buildExampleData;
buildExampleData = function () {
  buildExampleDataWithFidelity();
  for (const key of ["FIDELITY", "FIDELITY_BENCHMARK"]) {
    delete analysis.holdings[key]; delete analysis.prices[key]; delete analysis.fundSettings[key];
  }
  for (const weights of Object.values(analysis.portfolios)) {
    delete weights.FIDELITY;
    const total = Object.values(weights).reduce((sum, weight) => sum + weight, 0);
    for (const fund of Object.keys(weights)) weights[fund] /= total || 1;
  }
};

/* Start */
buildExampleData();
renderSettings();
runAnalysis();

document.getElementById("holdings-files").addEventListener("change", (event) => readFiles(event.target.files, readHoldings));
document.getElementById("price-files").addEventListener("change", (event) => readFiles(event.target.files, readPrices));
document.getElementById("load-example").addEventListener("click", () => {
  startingExclusions();
  buildExampleData(); renderSettings(); runAnalysis();
});
document.getElementById("clear-data").addEventListener("click", () => {
  analysis.holdings = {}; analysis.prices = {}; analysis.fundSettings = {}; analysis.warnings = [];
  analysis.portfolios = { Cautious: {}, Balanced: {}, Growth: {} };
  analysis.portfolio = null;
  analysis.excluded.clear();
  analysis.source = "files";
  document.getElementById("holdings-files").value = "";
  document.getElementById("price-files").value = "";
  renderSettings(); runAnalysis();
});
for (const id of ["set-gross", "set-years", "set-window", "set-start"]) document.getElementById(id).addEventListener("input", refresh);
for (const id of ["set-sims", "set-seed"]) document.getElementById(id).addEventListener("change", refresh);
document.getElementById("toggle-controls").addEventListener("click", (event) => {
  const layout = document.querySelector(".explorer");
  const hidden = layout.classList.toggle("controls-hidden");
  event.currentTarget.textContent = hidden ? "Show controls" : "Hide controls";
  event.currentTarget.setAttribute("aria-expanded", String(!hidden));
});


/* Settings: search a fund or ETF and add it to the analysis */
(function setUpFundAdd() {
  const input = document.getElementById("fund-add-search"), list = document.getElementById("fund-add-results"), note = document.getElementById("fund-add-note");
  if (!input) return;
  let results = [], timer = 0, active = -1;
  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; };
  const paint = () => list.querySelectorAll("li").forEach((item, i) => item.setAttribute("aria-selected", String(i === active)));
  const say = (text, state) => { note.textContent = text; note.dataset.state = state; };
  async function pick(result) {
    close(); input.value = "";
    const existing = watchBySymbol(result.symbol)?.key;
    if (existing && includedFunds().includes(existing)) { say(`${existing} is already in the analysis.`, "ready"); return; }
    if (analysedCount() >= MAX_ANALYSED) { say(`The analysis takes up to ${MAX_ANALYSED} investments. Untick one below first.`, "error"); return; }
    if (!existing && analysis.watch.size >= MAX_ADDED) { say(`You have added ${MAX_ADDED}, the most at once. Remove one under the search bars first.`, "error"); return; }
    say(`Loading ${result.name}…`, "loading");
    const key = existing || (await chooseResult(result));
    const entry = key && analysis.watch.get(key);
    if (!entry || entry.error) { say(usesSavedData() ? `${result.name} could not be loaded.` : `Yahoo couldn't load ${result.name}. Try again in a minute.`, "error"); return; }
    analysis.excluded.delete(key); renderSettings(); refresh();
    say(`${key} added and analysed. It is ticked below.`, "ready");
  }
  function render() {
    list.replaceChildren(...(results.length ? results.map((result, i) => {
      const option = makeElement("li", { role: "option", "aria-selected": "false" }, [makeElement("strong", { text: result.name }), makeElement("span", { text: `${result.symbol}, ${result.exchange}, ${result.type}` })]);
      option.addEventListener("mousedown", (event) => { event.preventDefault(); pick(result); });
      return option;
    }) : [makeElement("li", { className: "compare-empty", text: "No funds or ETFs match. Try the full name or the ticker." })]));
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
        results = (found.results || []).filter((result) => /etf|fund|trust/i.test(result.type || ""));
        active = results.length ? 0 : -1; render(); paint();
      } catch (error) { say(`Search failed: ${error.message}`, "error"); }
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
  // Listed private equity trusts: Yahoo files them as company shares, so they are added as investment trusts directly.
  // They are measured against the FTSE All World (VWRP), like Scottish Mortgage. Yahoo lists no fees or holdings for them.
  document.querySelectorAll("[data-pe-symbol]").forEach((button) => button.addEventListener("click", () => {
    pick({ symbol: button.dataset.peSymbol, name: button.dataset.peName, exchange: "London", type: "Investment trust" });
  }));
})();
