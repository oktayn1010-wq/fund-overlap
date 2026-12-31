/* Analysis page: every question as a button, with one answer shown at a time. */

// Each group: its name, then [id, label, what it shows, what it covers]. The last item says which kinds of investment are included.
const ANALYSIS_GROUPS = [
  ["Active funds against their benchmarks", [
    ["recommendations", "Active funds vs trackers", "Each active fund's return after fees, against a low cost tracker of its market", "Active funds"],
    ["skill", "Benchmark statistics", "Excess return, t statistic, beta and capture against each fund's benchmark", "Active funds"],
    ["factors", "Factor check", "How much of the return came from leaning towards value, quality, momentum or size", "Active funds"],
    ["consistency", "Manager consistency", "Calendar years ahead, worst fall and time to recover", "Active funds"],
    ["closet", "Closet tracker check", "How closely each active fund has moved with its index", "Active funds"],
    ["active-share", "Active share", "How much of each active fund's money differs from its index, and what the extra fee buys", "Active funds"],
    ["peers", "Peer group", "Each fund against funds of the same kind", "Funds"],
  ]],
  ["Risk and return", [
    ["monte-carlo", "Monte Carlo simulation", "A range of 10 year outcomes for your Portfolio and each investment", "All investments"],
    ["risk", "Volatility and correlation", "How much each investment moves, and how closely they move together", "All investments"],
    ["style", "Style analysis", "What each fund's return pattern matches, and how that changed", "Funds, ETFs and trusts"],
    ["patterns", "Return patterns", "The range of results over every 1, 3 and 5 year period, and the worst months", "All investments"],
    ["crises", "Crisis replay", "Each investment through past market shocks, against world shares", "All investments"],
  ]],
  ["Costs", [
    ["fees", "Fees", "What each fund's yearly charge adds up to over time", "Funds only"],
    ["true-cost", "All-in yearly cost", "Fees plus platform, dealing and spread costs on your Portfolio", "Your Portfolio"],
  ]],
  ["Diversification", [
    ["overlap", "Overlap", "Holdings shared by each pair of investments", "All investments"],
    ["exposure", "Sector and country exposure", "Your Portfolio's combined sectors and countries, at its amounts", "Your Portfolio"],
    ["co-movement", "Overlap vs correlation", "Whether investments that share holdings also move together", "All investments"],
  ]],
  ["Your research", [
    ["research-note", "Fund research note", "The facts for one fund on one page, with your own notes", "Funds, ETFs and trusts"],
  ]],
  ["Company shares", [
    ["companies", "Companies vs home market", "Each company against the broad market it is listed on", "Companies only"],
  ]],
];
// Sections that need your Portfolio before they show anything.
const PORTFOLIO_FIRST = new Set(["monte-carlo", "true-cost", "exposure"]);
const ANALYSIS_ORDER = ANALYSIS_GROUPS.flatMap(([, items]) => items.map(([id]) => id));
const ANALYSIS_KEY = "fund-overlap-question";

let currentQuestion = (() => { try { return localStorage.getItem(ANALYSIS_KEY) || "recommendations"; } catch { return "recommendations"; } })();

function availableQuestions() {
  return ANALYSIS_ORDER.filter((id) => document.getElementById(`finding-${id}`));
}

function questionInfo(id) {
  for (const [, items] of ANALYSIS_GROUPS) for (const item of items) if (item[0] === id) return item;
  return [id, id, "", ""];
}

function stepButton(id, direction) {
  const [, label] = questionInfo(id);
  const button = makeElement("button", { type: "button", className: `step-link ${direction}` }, [
    makeElement("span", { className: "caption", text: direction === "prev" ? "Previous" : "Next" }),
    makeElement("strong", { text: label }),
  ]);
  button.addEventListener("click", () => {
    showQuestion(id);
    document.getElementById("back-to-sections").scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "start" });
  });
  return button;
}

function showQuestion(id) {
  const available = availableQuestions();
  if (!available.length) return;
  if (!available.includes(id)) id = available[0];
  currentQuestion = id;
  try { localStorage.setItem(ANALYSIS_KEY, id); } catch { /* remembering is only a convenience */ }
  for (const finding of document.querySelectorAll("#results .finding")) finding.hidden = finding.id !== `finding-${id}`;
  document.querySelectorAll(".question-chip").forEach((chip) => chip.setAttribute("aria-pressed", String(chip.dataset.question === id)));
  const position = available.indexOf(id);
  document.getElementById("question-steps").replaceChildren(
    position > 0 ? stepButton(available[position - 1], "prev") : makeElement("span"),
    makeElement("span", { className: "caption step-count", text: `${position + 1} of ${available.length}` }),
    position < available.length - 1 ? stepButton(available[position + 1], "next") : makeElement("span"));
}

// The question buttons: one row per group, every button the same size, each saying what it shows and which investments it covers.
buildSideNav = function () {
  const rail = document.getElementById("question-rail");
  const available = availableQuestions();
  const groups = ANALYSIS_GROUPS.map(([group, items]) => {
    const shown = items.filter(([id]) => available.includes(id));
    if (!shown.length) return null;
    return makeElement("div", { className: "rail-group", role: "group", "aria-label": group }, [
      makeElement("span", { className: "rail-heading", text: group }),
      makeElement("div", { className: "rail-chips" }, shown.map(([id, label, note, covers]) => {
        const waiting = PORTFOLIO_FIRST.has(id) && !Object.keys(sectionWeights()).length;
        const chip = makeElement("button", { type: "button", className: "question-chip", "data-question": id, "aria-pressed": "false" }, [
          makeElement("span", { className: "chip-label", text: label }),
          makeElement("span", { className: "chip-note", text: note }),
          makeElement("span", { className: "chip-covers", text: covers }),
          waiting ? makeElement("span", { className: "chip-needs", text: "Needs your Portfolio, not just added funds" }) : null,
        ]);
        chip.addEventListener("click", () => openQuestion(id));
        return chip;
      })),
    ]);
  }).filter(Boolean);
  // The Portfolio's own analysis lives on its page; say so here so nobody looks for it in this list.
  const portfolioNote = makeElement("div", { className: "rail-portfolio" }, [
    makeElement("p", {}, [makeElement("strong", { text: "Looking at your own Portfolio? " }),
      "My Portfolio has five more sections this page does not: how your mix behaved in the past, an X-ray of the companies underneath, a what-if swap, a projection with monthly top-ups, and your yearly costs in pounds."]),
    makeElement("a", { className: "btn", href: "#portfolio", text: "Open My Portfolio" }),
  ]);
  // On phones the list is a long scroll, so a picker at the top jumps straight to any section.
  const jump = makeElement("select", { className: "rail-jump-select", "aria-label": "Jump to a section" }, [
    makeElement("option", { value: "", text: "Choose a section…" }),
    ...ANALYSIS_GROUPS.map(([group, items]) => makeElement("optgroup", { label: group },
      items.filter(([id]) => available.includes(id)).map(([id, label]) => makeElement("option", { value: id, text: label })))),
  ]);
  jump.addEventListener("change", () => { if (jump.value) openQuestion(jump.value); jump.value = ""; });
  const jumpRow = makeElement("label", { className: "rail-jump" }, [makeElement("span", { text: "Jump to a section" }), jump]);
  rail.replaceChildren(jumpRow, ...groups, portfolioNote);
  showQuestion(currentQuestion);
};

// A key figure or a link to a finding opens that question.
document.getElementById("tiles").addEventListener("click", (event) => {
  const target = event.target.closest(".tile")?.dataset.target;
  if (target) showQuestion(target.replace(/^finding-/, ""));
}, true);
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#finding-"]');
  if (!link) return;
  event.preventDefault();
  showQuestion(link.getAttribute("href").slice("#finding-".length));
});

// Clicking a section in the list opens it and takes you down to it, with a way straight back to the list.
function openQuestion(id) {
  showQuestion(id);
  const back = document.getElementById("back-to-sections");
  requestAnimationFrame(() => (back || document.getElementById("results")).scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "start" }));
}
document.getElementById("back-to-sections")?.addEventListener("click", () => {
  const chip = document.querySelector(`.question-chip[data-question="${currentQuestion}"]`) || document.getElementById("question-rail");
  chip.scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "center" });
  chip.focus?.({ preventScroll: true });
});

highlightCurrentSection = function () {};

const runAnalysisBeforeQuestions = runAnalysis;
runAnalysis = function () { runAnalysisBeforeQuestions(); buildSideNav(); };
buildSideNav();

// Every link to Analysis (the top bar tab, "See the findings", "See the full analysis") starts with the headline answer: the fund ratings.
document.querySelectorAll('a[href="#analysis"]').forEach((link) => link.addEventListener("click", () => {
  currentQuestion = "recommendations";
  try { localStorage.setItem(ANALYSIS_KEY, "recommendations"); } catch { /* only a convenience */ }
  setTimeout(() => showQuestion("recommendations"), 0);
}));
// However you arrive at the Analysis page (tab, link or address), it opens on the fund ratings.
window.addEventListener("hashchange", () => {
  if (location.hash === "#analysis") setTimeout(() => showQuestion("recommendations"), 0);
});
