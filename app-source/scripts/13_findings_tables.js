/* Findings: plain titles and notes for each chart, sortable tables and heatmaps coloured by meaning. */

const HEAT_BANDS = {
  "finding-risk": {
    parse: (text) => Number(text), low: 0.3, high: 0.7, self: "1.00",
    labels: ["Below 0.3: low correlation", "0.3 to 0.7: moderate correlation", "0.7 or more: high correlation"],
  },
  "finding-overlap": {
    parse: (text) => Number(text.replace("%", "")) / 100, low: 0.1, high: 0.3, self: "100%",
    labels: ["Under 10% overlap", "10% to 30% overlap", "30% or more overlap"],
  },
};

// Plain column names, so nobody needs to know the jargon.
const COLUMN_NAMES = {
  "Return / yr": "Annualised return", "Volatility / yr": "Annualised volatility",
  "Fund / yr": "Fund return, annualised", "Benchmark / yr": "Benchmark return, annualised", "Extra / yr": "Excess return, annualised",
  "Tracking error": "Tracking error", "Info ratio": "Information ratio",
  "t stat": "t statistic", "Windows beaten": "Rolling periods beaten", "Years": "Years",
  "OCF": "OCF", "Bad case (5th pct)": "5th percentile", "Middle (median)": "Median",
  "Good case (95th pct)": "95th percentile", "Counts as overlap": "Overlap weight", "Pair": "Pair",
  "Correlation": "Correlation", "Overlap": "Overlap", "Portfolio": "Portfolio", "Fund": "Fund", "Company": "Company",
};
// Section titles: the standard name for each analysis.
const FINDING_TITLES = {
  "finding-recommendations": "Active funds vs trackers", "finding-monte-carlo": "Monte Carlo simulation: 10 year outcomes",
  "finding-risk": "Volatility and correlation", "finding-skill": "Benchmark performance", "finding-peers": "Peer group", "finding-fees": "Fees", "finding-overlap": "Overlap",
  "finding-exposure": "Sector and country exposure", "finding-co-movement": "Overlap vs correlation",
};
// One line above each table saying what it shows.
const TABLE_INTROS = {
  "finding-overlap": "Overlap for every pair of investments. Click a heading to sort.",
  "finding-risk": "Annualised return and volatility for each investment. Click a heading to sort.",
  "finding-skill": "Each active fund against its benchmark. A t statistic of 2 or more is significant.",
  "finding-peers": "Every trust in the AIC Global sector against the FTSE All World, after fees, with AIC's figures for size, fee, discount and gearing.",
  "finding-monte-carlo": "Value after 10 years for your Portfolio and each investment on its own.",
  "finding-fees": "What each fund's yearly fee adds up to over the years you set.",
  "finding-co-movement": "Overlap and correlation for each pair.",
  "finding-exposure": "Portfolio weight in each sector and country, next to the market's.",
  "finding-recommendations": "The figures behind each verdict.",
};
const SIGNED_COLUMN = /return|gain|over benchmark|change/i;


// One plain line under each chart's heading: how to read it.
const READ_HINTS = {
  "finding-recommendations": "Each active fund is measured against the index it names, which a low cost tracker of that index could have given you instead.",
  "finding-monte-carlo": "Your Portfolio's range. The line is the middle outcome, the dark band holds the middle half of outcomes and the light band all but the best and worst 5%. The dashed line is what you started with.",
  "finding-risk": "Each square shows how closely two investments moved together each month. Green is low, red is high.",
  "finding-fees": "Every fund earns the same before fees, so the gap between the lines is what the fees cost. The dashed line is the cheapest tracker.",
  "finding-skill": "Each line shows how far a fund was ahead of its benchmark over the previous 3 years, as a yearly figure. Above 0% means ahead.",
  "finding-peers": "Bars to the right beat the FTSE All World on average each year; bars to the left trailed it. A t statistic of 2 or more means the gap was steady.",
  "finding-overlap": "Each square shows how much two investments hold in common. Green is under 10%, amber 10% to 30%, red 30% or more.",
  "finding-exposure": "The dark bar is your money's weight in each sector or country. The light bar is the market's.",
  "finding-co-movement": "Each dot is a pair of investments: how much they hold in common (across) against how closely they move (up).",
  "finding-active-share": "Higher active share means more of the fund's money is in different companies from its index. Below 60% is close to the index.",
  "finding-style": "Each row adds up to 100%: the mix of style trackers whose returns came closest to the fund's. The gap to mix is the fund's return minus that mix's.",
  "finding-patterns": "Lowest, middle and highest are the yearly returns across every period of that length. Ended below 0% is the share of those periods that finished lower than they started.",
  "finding-crises": "Each column is one shock, from the month end before it to the month end at its low. World shares are the first row, for comparison.",
};

// For anyone new to investing: what each section means for your money.
const WHY_IT_MATTERS = {
  "finding-recommendations": "Active funds cost more than trackers. This checks whether the higher fee came with a higher return, and whether the gap is statistically reliable.",
  "finding-monte-carlo": "Future returns are uncertain, so the simulation shows a range of outcomes rather than one number. The 5th percentile shows a weak outcome.",
  "finding-risk": "Investments that fall together protect you less in a bad year, whatever their names.",
  "finding-fees": "Fees are taken every year, good or bad, so small differences grow large over decades.",
  "finding-skill": "A lead over the benchmark is only statistically reliable when it is large and steady from year to year.",
  "finding-peers": "One fund's record can be luck. Setting it against every similar fund shows how often beating the index happens at all.",
  "finding-overlap": "Two funds that own the same companies are close to one fund held twice.",
  "finding-exposure": "A few very large companies can become a big share of your money without you choosing them.",
  "finding-co-movement": "Investments that own different companies can still fall together when the whole market drops.",
  "finding-active-share": "An active fund charges more than a tracker. If most of its money sits in the same companies as the index, most of that fee buys index returns.",
  "finding-style": "A fund's name describes what it aims to hold; its returns show how it behaved. When the matching mix changes over time, the fund's behaviour has changed with it.",
  "finding-patterns": "A single average return hides how much results varied with the start date. These figures show the full range of what holding each investment produced.",
  "finding-crises": "Yearly averages include the bad months but do not show them. These figures show how far each investment moved in specific shocks.",
};

function parseCell(text) {
  const clean = text.replace(/[£,\s]/g, "").replace("−", "-");
  const match = clean.match(/^(-?\d+(?:\.\d+)?)(%|k|m)?$/);
  if (!match) return null;
  return { value: Number(match[1]), percent: match[2] === "%" };
}

function readableTable(table, findingId) {
  if (table.dataset.readable) return;
  table.dataset.readable = "true";
  const header = table.rows[0];
  if (!header) return;
  const body = [...table.rows].slice(1);
  [...header.cells].forEach((heading, column) => {
    const name = heading.textContent.trim();
    if (COLUMN_NAMES[name]) heading.textContent = COLUMN_NAMES[name];
    const cells = body.map((row) => row.cells[column]).filter(Boolean);
    const parsed = cells.map((cell) => parseCell(cell.textContent.trim()));
    const numeric = parsed.filter(Boolean).length >= Math.max(1, cells.length - 1) && column > 0;
    heading.classList.toggle("num", numeric);
    if (numeric) {
      const signed = SIGNED_COLUMN.test(heading.textContent) && parsed.some((parsedCell) => parsedCell && parsedCell.value < 0);
      const allPositive = parsed.every((parsedCell) => !parsedCell || parsedCell.value >= 0);
      const largest = Math.max(...parsed.map((parsedCell) => (parsedCell ? Math.abs(parsedCell.value) : 0)));
      cells.forEach((cell, i) => {
        cell.classList.add("num");
        const parsedCell = parsed[i];
        if (!parsedCell) return;
        if (signed) cell.classList.add(parsedCell.value >= 0 ? "pos" : "neg");
      });
    }
    // Sort by any column.
    if (body.length > 2) {
      const button = makeElement("button", { type: "button", className: "sort", text: heading.textContent });
      heading.replaceChildren(button);
      heading.setAttribute("aria-sort", "none");
      button.addEventListener("click", () => {
        const ascending = heading.getAttribute("aria-sort") !== "ascending";
        [...header.cells].forEach((other) => other.setAttribute("aria-sort", "none"));
        heading.setAttribute("aria-sort", ascending ? "ascending" : "descending");
        const key = (row) => {
          const parsedCell = parseCell(row.cells[column]?.textContent.trim() || "");
          return parsedCell ? parsedCell.value : row.cells[column]?.textContent.trim().toLowerCase() || "";
        };
        const sorted = [...table.rows].slice(1).sort((rowA, rowB) => {
          const valueA = key(rowA), valueB = key(rowB);
          return (valueA > valueB ? 1 : valueA < valueB ? -1 : 0) * (ascending ? 1 : -1);
        });
        sorted.forEach((row) => row.parentNode.append(row));
      });
    }
  });
  // Name the fund in the first column with its colour.
  body.forEach((row) => {
    const first = row.cells[0];
    if (!first || first.querySelector(".swatch")) return;
    const name = first.textContent.trim();
    if (FUND_SLOTS[name] !== undefined || analysis.prices[name]) {
      first.prepend(makeElement("span", { className: "swatch", style: `background:${fundColour(name)}`, "aria-hidden": "true" }));
      first.classList.add("named");
    }
  });
  if (findingId && TABLE_INTROS[findingId] && !table.closest(".finding-table")?.querySelector(".table-intro")) {
    table.closest(".table-wrap")?.before(makeElement("p", { className: "table-intro", text: TABLE_INTROS[findingId] }));
  }
}

function bandHeatmaps(section) {
  const bands = HEAT_BANDS[section.id];
  if (!bands) return;
  for (const table of section.querySelectorAll("table.heat")) {
    if (table.dataset.banded) continue;
    table.dataset.banded = "true";
    // Colour strength within each band: the further a value sits from the middle band, the stronger its colour.
    const values = [...table.rows].slice(1).flatMap((row, rowIndex) => [...row.cells].slice(1).filter((_, columnIndex) => columnIndex !== rowIndex).map((cell) => bands.parse(cell.textContent)));
    const top = Math.max(...values), bottom = Math.min(...values);
    [...table.rows].slice(1).forEach((row, rowIndex) => {
      [...row.cells].slice(1).forEach((cell, columnIndex) => {
        cell.removeAttribute("style");
        // A fund against itself: 100% overlap, correlation of exactly 1. Shown, but greyed so it does not read as a finding.
        if (rowIndex === columnIndex) { cell.className = "heat-self"; cell.textContent = bands.self; cell.title = "Same fund"; cell.setAttribute("aria-label", `${bands.self}, same fund`); return; }
        const value = bands.parse(cell.textContent);
        const band = value >= bands.high ? "high" : value >= bands.low ? "mid" : "low";
        cell.className = `heat-${band}`;
        const strength = band === "high" ? (value - bands.high) / ((top - bands.high) || 1)
          : band === "low" ? (bands.low - value) / ((bands.low - bottom) || 1) : 0.5;
        cell.style.setProperty("--k", Math.max(0, Math.min(1, strength)).toFixed(2));
        cell.title = bands.labels[band === "low" ? 0 : band === "mid" ? 1 : 2];
      });
    });
    const key = makeElement("div", { className: "heat-key" }, ["low", "mid", "high"].map((band, i) =>
      makeElement("span", {}, [makeElement("i", { className: `heat-${band}`, "aria-hidden": "true" }), bands.labels[i]])));
    table.closest(".table-wrap").after(key);
  }
}

function tabSet(section) {
  section.querySelector(":scope > .made-by")?.remove();   // file names mean nothing to a reader
  if (section.querySelector(".finding-table")) return;
  const figure = section.querySelector(":scope > .figure");
  // While a section is waiting for something to be added, it shows only that message: no explainer yet.
  if (!figure || figure.querySelector(":scope > .empty, .waiting-panel, .needs-portfolio, .loading-shape")) return;
  if (READ_HINTS[section.id] && !figure.querySelector(".read-hint")) {
    figure.prepend(makeElement("div", { className: "read-hint" }, [
      WHY_IT_MATTERS[section.id] ? makeElement("p", {}, [makeElement("strong", { text: "Why it matters: " }), WHY_IT_MATTERS[section.id]]) : null,
      makeElement("p", {}, [makeElement("strong", { text: "How to read this: " }), READ_HINTS[section.id]]),
    ].filter(Boolean)));
  }
  const details = section.querySelector(":scope > details.details");
  if (!details) return;
  const content = [...details.querySelector(":scope > div").childNodes];
  const rowCount = content.reduce((count, node) => count + (node.querySelectorAll ? node.querySelectorAll("tr").length - node.querySelectorAll("table").length : 0), 0);
  const table = makeElement("details", { className: "finding-numbers finding-table numbers-toggle" }, [
    makeElement("summary", {}, [
      makeElement("span", { className: "numbers-label", text: "View the numbers" }),
      rowCount > 0 ? makeElement("span", { className: "numbers-count", text: `${rowCount} ${rowCount === 1 ? "row" : "rows"}` }) : null,
      makeElement("span", { className: "numbers-caret", "aria-hidden": "true" }),
    ].filter(Boolean)),
    makeElement("div", { className: "numbers-body" }, [makeElement("h3", { className: "numbers-title", text: "The numbers" }), ...content]),
  ]);
  details.replaceWith(table);
}

function tidyFindings() {
  for (const section of document.querySelectorAll("#results .finding")) {
    if (FINDING_TITLES[section.id]) section.querySelector("h2").textContent = FINDING_TITLES[section.id];
    // Benchmark performance: the same plain sentence as the ratings, instead of a list of labels.
    const active = (analysis.kpi.ratings || []).filter((rating) => rating.kind === "Active fund");
    const headline = section.querySelector(":scope > .headline");
    if (section.id === "finding-skill" && active.length && headline && !headline.dataset.rewritten) {
      headline.dataset.rewritten = "true";
      headline.textContent = `${fundRatingSentence(active)} A t statistic of 2 or more is needed before a lead is unlikely to be luck.`;
    }
    bandHeatmaps(section);
    tabSet(section);
    section.querySelectorAll("table.data-table").forEach((table) => readableTable(table, section.id));
  }
}

const runAnalysisBeforeTidy = runAnalysis;
runAnalysis = function () { runAnalysisBeforeTidy(); tidyFindings(); };
tidyFindings();
