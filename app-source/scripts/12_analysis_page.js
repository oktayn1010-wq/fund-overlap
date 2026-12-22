/* Analysis page: every question as a button, with one answer shown at a time. */

const ANALYSIS_GROUPS = [
  ["Verdicts", [
    ["recommendations", "Active fund ratings", "Did each active fund beat a low cost tracker of its market?"],
  ]],
  ["Risk and return", [
    ["monte-carlo", "Monte Carlo simulation", "10 year outcomes for your whole Portfolio and each investment"],
    ["risk", "Volatility and correlation", "Annualised volatility and correlation of monthly returns"],
  ]],
  ["Active funds", [
    ["fees", "Fees", "What each fund's yearly fee costs you over time"],
    ["skill", "Benchmark performance", "Excess return and t statistic against the benchmark"],
    ["factors", "Factor check", "How much of the return is a lean towards value, quality, momentum or size"],
    ["consistency", "Manager consistency", "Calendar years ahead, worst fall and time to recover"],
    ["closet", "Closet tracker check", "Whether an active fee buys a fund that moves like its index"],
    ["peers", "Peer group", "Each fund against funds of the same kind"],
    ["true-cost", "True cost to own", "Fees, platform, dealing and spread costs for your Portfolio"],
  ]],
  ["Companies", [
    ["companies", "Companies vs home market", "Each company against the broad market it is listed on"],
  ]],
  ["Diversification", [
    ["overlap", "Overlap", "Shared holdings between each pair of investments"],
    ["exposure", "Sector and country exposure", "Your Portfolio's combined exposure, at its weights"],
    ["co-movement", "Overlap vs correlation", "Whether investments that share holdings move together"],
  ]],
];
const ANALYSIS_ORDER = ANALYSIS_GROUPS.flatMap(([, items]) => items.map(([id]) => id));
const ANALYSIS_KEY = "fund-overlap-question";

let currentQuestion = (() => { try { return localStorage.getItem(ANALYSIS_KEY) || "recommendations"; } catch { return "recommendations"; } })();

function availableQuestions() {
  return ANALYSIS_ORDER.filter((id) => document.getElementById(`finding-${id}`));
}

function questionInfo(id) {
  for (const [, items] of ANALYSIS_GROUPS) for (const item of items) if (item[0] === id) return item;
  return [id, id, ""];
}

function stepButton(id, direction) {
  const [, label] = questionInfo(id);
  const button = makeElement("button", { type: "button", className: `step-link ${direction}` }, [
    makeElement("span", { className: "caption", text: direction === "prev" ? "Previous" : "Next" }),
    makeElement("strong", { text: label }),
  ]);
  button.addEventListener("click", () => {
    showQuestion(id);
    document.getElementById("question-rail").scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "start" });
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

// The question buttons, grouped, always on screen.
buildSideNav = function () {
  const rail = document.getElementById("question-rail");
  const available = availableQuestions();
  rail.replaceChildren(...ANALYSIS_GROUPS.map(([group, items]) => {
    const shown = items.filter(([id]) => available.includes(id));
    if (!shown.length) return null;
    return makeElement("div", { className: "rail-group", role: "group", "aria-label": group }, [
      makeElement("span", { className: "rail-heading", text: group }),
      makeElement("div", { className: "rail-chips" }, shown.map(([id, label, note]) => {
        const chip = makeElement("button", { type: "button", className: "question-chip", "data-question": id, "aria-pressed": "false", title: note });
        chip.innerHTML = iconSvg(id);
        chip.append(makeElement("span", { text: label }));
        chip.addEventListener("click", () => showQuestion(id));
        return chip;
      })),
    ]);
  }).filter(Boolean));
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
