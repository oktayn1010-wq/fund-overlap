/* Phone layout: on every page but the Overview the search and the row of what is in your analysis fold behind one
   button. Laptops keep the search open. */
const PHONE_QUERY = matchMedia("(max-width: 760px)");
const PAGE_NAMES = { overview: "Overview", portfolio: "My Portfolio", learn: "Learn", markets: "Watchlist", compare: "Compare", analysis: "Analysis", about: "About the data" };

function setPhoneSearch(open) {
  document.querySelector(".topnav").classList.toggle("search-open", open);
  document.getElementById("search-toggle").setAttribute("aria-expanded", String(open));
}

function openPhoneSearch() { if (PHONE_QUERY.matches) setPhoneSearch(true); }

// Wording that depends on what is loaded: "Add another…" once you have added something, and how many are in use.
function updatePhoneNav() {
  const added = addedSome();
  document.getElementById("search-toggle-label").textContent = added ? "Add another fund, ETF, trust or company" : "Add a fund, ETF, trust or company";
  const used = includedFunds().length;
  document.getElementById("search-toggle-count").textContent = used ? `${used} in use` : "";
  document.getElementById("search-toggle").hidden = currentView === "overview";
  const searchLabel = document.querySelector('label[for="security-search"]');
  const labelText = [...searchLabel.childNodes].find((node) => node.nodeType === 3 && node.textContent.trim());
  const words = added ? "Add another fund, ETF, trust or company to analyse" : "Add a fund, ETF, trust or company to analyse";
  if (labelText && labelText.textContent !== words) labelText.textContent = words;
  updatePageSteps();
}

document.getElementById("search-toggle").addEventListener("click", () => {
  const open = !document.querySelector(".topnav").classList.contains("search-open");
  setPhoneSearch(open);
  if (open) document.getElementById("security-search").focus({ preventScroll: true });
});
// Changing page folds the search again.
window.addEventListener("hashchange", () => { setPhoneSearch(false); updatePhoneNav(); });
PHONE_QUERY.addEventListener("change", () => setPhoneSearch(false));
const runAnalysisBeforePhoneNav = runAnalysis;
runAnalysis = function () { runAnalysisBeforePhoneNav(); updatePhoneNav(); };

/* A Back button at the top of every page but the Overview. It returns to the page you came from, named on the
   button, or to the Overview when you arrived directly. */
const BACK_ARROW = '<svg class="back-arrow" viewBox="0 0 256 256" aria-hidden="true"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg>';
const viewOfHash = (hash) => { const name = decodeURIComponent((hash || "").replace(/^#/, "")); return name.startsWith("finding-") ? "analysis" : name === "faq" ? "about" : PAGE_NAMES[name] ? name : "overview"; };
// The pages you came through, oldest first. Back steps through them in reverse, one page at a time, ending on the Overview.
const backTrail = [];
let goingBack = false;
window.addEventListener("hashchange", (event) => {
  const from = viewOfHash(new URL(event.oldURL).hash), to = viewOfHash(location.hash);
  if (from === to) return;
  if (goingBack) goingBack = false;
  else if (to === "overview") backTrail.length = 0;        // the Overview is the start, so the trail begins again
  else { const seen = backTrail.indexOf(to); if (seen >= 0) backTrail.length = seen; else backTrail.push(from); }   // revisiting a page drops the loop
  updateBackButtons();
});
function backTargetFor(view) {
  while (backTrail.length && backTrail.at(-1) === view) backTrail.pop();
  return backTrail.at(-1) || "overview";
}
function updateBackButtons() {
  const view = currentView;
  const target = backTargetFor(view);
  document.querySelectorAll(".page-back[data-page-back]").forEach((button) => {
    button.querySelector("span").textContent = `Back to ${PAGE_NAMES[target]}`;
    button.dataset.target = target;
  });
  // A second button straight to the Overview whenever Back would go somewhere else first.
  document.querySelectorAll(".page-home").forEach((home) => { home.hidden = target === "overview"; });
  const floating = document.getElementById("home-float");
  if (floating) floating.hidden = view === "overview";
}
const HOME_ICON = '<svg class="back-arrow" viewBox="0 0 256 256" aria-hidden="true"><path d="M219.31,108.68l-80-80a16,16,0,0,0-22.62,0l-80,80A15.87,15.87,0,0,0,32,120v96a8,8,0,0,0,8,8h64a8,8,0,0,0,8-8V160h32v56a8,8,0,0,0,8,8h64a8,8,0,0,0,8-8V120A15.87,15.87,0,0,0,219.31,108.68ZM208,208H160V152a8,8,0,0,0-8-8H104a8,8,0,0,0-8,8v56H48V120l80-80,80,80Z"/></svg>';
function homeButton(className, id) {
  const home = makeElement("button", { type: "button", className, ...(id ? { id } : {}) });
  home.innerHTML = `${HOME_ICON}<span>Overview</span>`;
  home.setAttribute("aria-label", "Go to the Overview");
  home.addEventListener("click", () => { backTrail.length = 0; goingBack = true; location.hash = "overview"; });
  return home;
}
// Always reachable: a small Overview button bottom left on every page but the Overview, visible while the top bar is away.
document.body.append(homeButton("page-back home-float", "home-float"));
document.querySelectorAll(".view:not(#view-overview) .page-head").forEach((head) => {
  const button = makeElement("button", { type: "button", className: "page-back", "data-page-back": "" });
  button.innerHTML = `${BACK_ARROW}<span>Back to Overview</span>`;
  button.addEventListener("click", () => {
    const target = button.dataset.target || "overview";
    if (backTrail.at(-1) === target) backTrail.pop();
    goingBack = true;
    location.hash = target;
  });
  const home = homeButton("page-back page-home");
  home.hidden = true;
  head.prepend(makeElement("div", { className: "page-back-row" }, [button, home]));
});
updateBackButtons();

/* The top bar slides out of view while you scroll down and comes back as soon as you scroll up, on laptops and phones.
   It stays put while its menu or search is open. */
(function hideTopBarOnScrollDown() {
  const header = document.querySelector(".topnav");
  if (!header) return;
  let last = window.scrollY, ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY, delta = y - last;
    if (Math.abs(delta) < 6) return;          // ignore tiny jitters
    const busy = header.classList.contains("menu-open") || header.classList.contains("search-open") || header.contains(document.activeElement) && document.activeElement.matches("input");
    header.classList.toggle("topnav-away", delta > 0 && y > header.offsetHeight + 40 && !busy);
    last = y;
  };
  window.addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } }, { passive: true });
  window.addEventListener("hashchange", () => header.classList.remove("topnav-away"));
  header.addEventListener("focusin", () => header.classList.remove("topnav-away"));
})();

/* "What to do here" steps under the title of every page that needs you to pick something. One look everywhere:
   a number, a short bold line, one muted line, and the button for that step. */
function inUseLine() {
  const keys = includedFunds();
  return keys.length ? `In use (${keys.length}): ${keys.join(" · ")}` : "Nothing added yet.";
}
// True once you have added something yourself (the starting trackers do not count).
function addedSome() { return analysis.watch.size > 0; }
function addLabel() { return addedSome() ? "Add another fund, ETF or company" : "Add a fund, ETF or company"; }
// The investments in use, as small tags with their chart colour, so the list reads at a glance.
function inUseTags() {
  const keys = includedFunds();
  if (!keys.length) return makeElement("span", { className: "step-note", text: "Nothing added yet." });
  return makeElement("span", { className: "in-use" }, [makeElement("span", { className: "in-use-label", text: `In use (${keys.length})` }),
    ...keys.map((key) => makeElement("span", { className: "in-use-tag" }, [
      makeElement("i", { style: `background:${fundColour(key)}` }), key]))]);
}
function hasPortfolio() { return Object.keys(portfolioWeights()).length > 0; }
const PAGE_STEPS = {
  analysis: () => [
    { title: addedSome() ? "Add more to analyse" : "Add what to analyse", note: inUseLine(), tags: true, action: { text: addLabel(), search: true } },
    { title: "Pick a section below", note: "Its answer opens underneath, in plain words first." },
    hasPortfolio() ? null : { title: "Optional: build your Portfolio", note: "Uses your own amounts. Until then, Portfolio sections split what you added evenly.", action: { text: "Build Portfolio", href: "#portfolio" } },
  ],
  markets: () => [
    { title: addedSome() ? "Add more to watch" : "Add what to watch", note: inUseLine(), tags: true, action: { text: addLabel(), search: true } },
    { title: "Tap an investment in your list", note: "Its chart, key figures and holdings open alongside." },
  ],
  compare: () => [
    { title: addedSome() ? "Add more to compare" : "Add what to compare", note: inUseLine(), tags: true, action: { text: addLabel(), search: true } },
    { title: "Pick one in First and one in Second", note: "Everything below updates straight away." },
  ],
  portfolio: () => [
    { title: "Add what you own", note: hasPortfolio() ? `${Object.keys(portfolioWeights()).length} holding${Object.keys(portfolioWeights()).length === 1 ? "" : "s"} so far.` : "Search below, or tap one of the loaded investments." },
    { title: "Set the amounts", note: "Type pounds or drag the bar. The total stays at your amount invested." },
    { title: "Read the sections below", note: "Looking back, X-ray, what if, projection and yearly costs." },
  ],
};
function stepsFor(view) {
  const list = makeElement("ol", { className: "page-steps", "aria-label": "What to do on this page" });
  (PAGE_STEPS[view]?.() || []).filter(Boolean).forEach((step, i) => {
    const action = !step.action ? null : step.action.href
      ? makeElement("a", { className: "btn", href: step.action.href, text: step.action.text })
      : makeElement("button", { type: "button", className: "btn", "data-go-search": "shares", text: step.action.text });
    list.append(makeElement("li", {}, [
      makeElement("span", { className: "step-n", text: String(i + 1) }),
      makeElement("span", { className: "step-body" }, [makeElement("strong", { text: step.title }), step.tags ? inUseTags() : makeElement("span", { className: "step-note", text: step.note })]),
      action,
    ]));
  });
  return list;
}
let stepsKey = "";
function updatePageSteps() {
  const key = Object.keys(PAGE_STEPS).map((view) => JSON.stringify(PAGE_STEPS[view]())).join("|");
  if (key === stepsKey) return;
  stepsKey = key;
  for (const view of Object.keys(PAGE_STEPS)) {
    const section = document.getElementById(view === "analysis" ? "analysis" : `view-${view}`);
    const head = section?.querySelector(".page-head");
    if (!head) continue;
    section.querySelector(":scope .page-steps")?.remove();
    const nudge = section.querySelector(".page-nudge");
    (nudge && nudge.parentElement === head.parentElement ? nudge : head).after(stepsFor(view));
  }
}
updatePhoneNav();

// Short page names for narrow phones, so the seven links sit in an even grid without wrapping words.
(function addShortTabNames() {
  const short = { overview: "Overview", portfolio: "Portfolio", learn: "Learn", markets: "Watchlist", compare: "Compare", analysis: "Analysis", about: "About" };
  document.querySelectorAll(".page-tabs a[data-view]").forEach((link) => {
    if (link.querySelector(".tab-full")) return;
    const label = [...link.children].find((child) => child.tagName === "SPAN") || null;
    const text = label || [...link.childNodes].find((node) => node.nodeType === 3 && node.textContent.trim());
    if (!text) return;
    const full = makeElement("span", { className: "tab-full", text: text.textContent.trim() });
    text.replaceWith(full);
    link.append(makeElement("span", { className: "tab-short", "aria-hidden": "true", text: short[link.dataset.view] || full.textContent }));
  });
})();

/* Touch help: on phones and tablets each chart says how to read it with a finger, so nobody has to guess that
   dragging across a line shows the values. Added once to each chart as it appears. */
const TOUCH_QUERY = matchMedia("(hover: none), (max-width: 760px)");
function addTouchHints() {
  if (!TOUCH_QUERY.matches) return;
  document.querySelectorAll("main svg.chart, main svg.growth-chart, main .pc-plot > svg").forEach((svg) => {
    const host = svg.closest(".pc-plot") || svg;
    if (host.previousElementSibling?.classList.contains("touch-hint")) return;
    const scatter = svg.dataset.kind === "scatter";
    host.before(makeElement("p", { className: "touch-hint", text: scatter ? "Tap a dot to see which pair it is and its figures." : "Drag a finger along the chart to read the figures for each date." }));
  });
}
let hintQueued = false;
new MutationObserver(() => {
  if (hintQueued) return;
  hintQueued = true;
  requestAnimationFrame(() => { hintQueued = false; addTouchHints(); });
}).observe(document.getElementById("main"), { childList: true, subtree: true });
addTouchHints();
