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
  return makeElement("a", { className: `step-link ${direction}`, href: `#analysis/${id}` }, [
    makeElement("span", { className: "caption", text: direction === "prev" ? "Previous" : "Next" }),
    makeElement("strong", { text: label }),
  ]);
}

function showQuestion(id) {
  const available = availableQuestions();
  if (!available.length) return;
  if (!available.includes(id)) id = available[0];
  currentQuestion = id;
  try { localStorage.setItem(ANALYSIS_KEY, id); } catch { /* remembering is only a convenience */ }
  for (const finding of document.querySelectorAll("#results .finding")) finding.hidden = finding.id !== `finding-${id}`;
  document.querySelectorAll("#question-rail [data-question]").forEach((link) => link.setAttribute("aria-current", String(link.dataset.question === id)));
  const picker = document.getElementById("section-picker");
  if (picker) picker.value = id;
  const position = available.indexOf(id);
  document.getElementById("question-steps").replaceChildren(
    position > 0 ? stepButton(available[position - 1], "prev") : makeElement("span"),
    makeElement("span", { className: "caption step-count", text: `${position + 1} of ${available.length}` }),
    position < available.length - 1 ? stepButton(available[position + 1], "next") : makeElement("span"));
}

// The page has two states. "list": every section, with the ratings open beside it on wide screens. "section": one
// section, reached at #analysis/<id>, so it can be linked to and the phone's Back gesture returns to the list.
function setAnalysisMode(mode) {
  document.getElementById("analysis").dataset.mode = mode;
}

// One line per section, grouped. Wide screens keep it as a list down the left; phones show it on its own and swap
// it for a picker once a section is open.
buildSideNav = function () {
  const rail = document.getElementById("question-rail");
  const available = availableQuestions();
  const waitingForPortfolio = !Object.keys(sectionWeights()).length;
  const groups = ANALYSIS_GROUPS.map(([group, items]) => {
    const shown = items.filter(([id]) => available.includes(id));
    if (!shown.length) return null;
    return makeElement("div", { className: "section-group" }, [
      makeElement("h2", { className: "section-group-title", text: group }),
      makeElement("ul", {}, shown.map(([id, label, note, covers]) => makeElement("li", {}, [
        makeElement("a", { className: "section-link", href: `#analysis/${id}`, "data-question": id, "aria-current": "false", title: note }, [
          makeElement("span", { className: "section-name", text: label }),
          makeElement("span", { className: "section-note", text: `${note}. ${covers}.` }),
          PORTFOLIO_FIRST.has(id) && waitingForPortfolio ? makeElement("span", { className: "section-needs", text: "Needs your Portfolio" }) : null,
        ])]))),
    ]);
  }).filter(Boolean);
  const portfolioNote = makeElement("p", { className: "section-portfolio" }, [
    "Your own Portfolio has five more sections on ", makeElement("a", { href: "#portfolio", text: "My Portfolio" }), "."]);
  rail.replaceChildren(makeElement("nav", { className: "section-list", "aria-label": "Analysis sections" }, [...groups, portfolioNote]));

  let picker = document.getElementById("section-picker");
  if (!picker) {
    picker = makeElement("select", { id: "section-picker" });
    picker.addEventListener("change", () => { location.hash = `analysis/${picker.value}`; });
    document.getElementById("results").before(makeElement("label", { className: "section-picker" }, [makeElement("span", { text: "Section" }), picker]));
  }
  picker.replaceChildren(...ANALYSIS_GROUPS.map(([group, items]) => makeElement("optgroup", { label: group },
    items.filter(([id]) => available.includes(id)).map(([id, label]) => makeElement("option", { value: id, text: label })))));
  showQuestion(currentQuestion);
};

// Key figures and links to a finding open that section at its own address.
function openQuestion(id) {
  const target = `#analysis/${id}`;
  if (location.hash === target) route();
  else location.hash = target;
}
document.getElementById("tiles").addEventListener("click", (event) => {
  const target = event.target.closest(".tile")?.dataset.target;
  if (target) openQuestion(target.replace(/^finding-/, ""));
}, true);
document.addEventListener("click", (event) => {
  const link = event.target.closest('a[href^="#finding-"]');
  if (!link) return;
  event.preventDefault();
  openQuestion(link.getAttribute("href").slice("#finding-".length));
});
document.getElementById("back-to-sections").addEventListener("click", () => { location.hash = "analysis"; });

highlightCurrentSection = function () {};

const runAnalysisBeforeQuestions = runAnalysis;
runAnalysis = function () { runAnalysisBeforeQuestions(); buildSideNav(); };
buildSideNav();
