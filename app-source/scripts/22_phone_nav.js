/* Phone layout: the seven page links fold into one menu button that names the page you are on, and on every page
   but the Overview the search and the row of what is in your analysis fold behind one button. Laptops keep the
   full row of links and the open search. */
const PHONE_QUERY = matchMedia("(max-width: 760px)");
const PAGE_NAMES = { overview: "Overview", portfolio: "My Portfolio", learn: "Learn", markets: "Watchlist", compare: "Compare", analysis: "Analysis", about: "About the data" };

function setPhoneMenu(open) {
  const header = document.querySelector(".topnav"), button = document.getElementById("menu-toggle");
  if (!header || !button) return;
  header.classList.toggle("menu-open", open);
  button.setAttribute("aria-expanded", String(open));
}

function setPhoneSearch(open) {
  const header = document.querySelector(".topnav"), button = document.getElementById("search-toggle");
  if (!header || !button) return;
  header.classList.toggle("search-open", open);
  button.setAttribute("aria-expanded", String(open));
}

function openPhoneSearch() { if (PHONE_QUERY.matches) setPhoneSearch(true); }

// The menu button names the current page; the search button says how many investments are in the analysis.
function updatePhoneNav() {
  const label = document.getElementById("menu-toggle-label");
  const view = typeof currentView === "string" ? currentView : "overview";
  if (label) label.textContent = PAGE_NAMES[view] || "Menu";
  const count = document.getElementById("search-toggle-label");
  if (count) {
    const used = typeof includedFunds === "function" ? includedFunds().length : 0;
    count.textContent = addedSome() ? "Add another fund, ETF, trust or company" : "Add a fund, ETF, trust or company";
    const tally = document.getElementById("search-toggle-count");
    if (tally) tally.textContent = used ? `${used} in use` : "";
  }
  const toggle = document.getElementById("search-toggle");
  if (toggle) toggle.hidden = view === "overview";
  const searchLabel = document.querySelector('label[for="security-search"]');
  if (searchLabel && typeof addedSome === "function") {
    const words = addedSome() ? "Add another fund, ETF, trust or company to analyse" : "Add a fund, ETF, trust or company to analyse";
    const textNode = [...searchLabel.childNodes].find((node) => node.nodeType === 3 && node.textContent.trim());
    if (textNode && textNode.textContent !== words) textNode.textContent = words;
  }
  if (typeof updatePageSteps === "function") updatePageSteps();
}

document.getElementById("menu-toggle")?.addEventListener("click", () => setPhoneMenu(!document.querySelector(".topnav").classList.contains("menu-open")));
document.getElementById("search-toggle")?.addEventListener("click", () => {
  const open = !document.querySelector(".topnav").classList.contains("search-open");
  setPhoneSearch(open);
  if (open) document.getElementById("security-search")?.focus({ preventScroll: true });
});
// Picking a page closes the menu and folds the search again.
document.querySelectorAll(".page-tabs a").forEach((link) => link.addEventListener("click", () => { setPhoneMenu(false); setPhoneSearch(false); }));
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && document.querySelector(".topnav.menu-open")) { setPhoneMenu(false); document.getElementById("menu-toggle")?.focus(); } });
document.addEventListener("click", (event) => { if (!event.target.closest(".topnav")) setPhoneMenu(false); });
window.addEventListener("hashchange", () => { setPhoneMenu(false); setPhoneSearch(false); setTimeout(updatePhoneNav, 0); });
PHONE_QUERY.addEventListener("change", () => { setPhoneMenu(false); setPhoneSearch(false); });
updatePhoneNav();
setInterval(updatePhoneNav, 1500);   // cheap: keeps the count right after adds, removes and Settings changes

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
  const view = typeof currentView === "string" ? currentView : viewOfHash(location.hash);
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
  const keys = typeof includedFunds === "function" ? includedFunds() : [];
  return keys.length ? `In use (${keys.length}): ${keys.join(" · ")}` : "Nothing added yet.";
}
// True once you have added something yourself (the starting trackers do not count).
function addedSome() { return !!(typeof analysis !== "undefined" && analysis.watch && analysis.watch.size); }
function addLabel() { return addedSome() ? "Add another fund, ETF or company" : "Add a fund, ETF or company"; }
// The investments in use, as small tags with their chart colour, so the list reads at a glance.
function inUseTags() {
  const keys = typeof includedFunds === "function" ? includedFunds() : [];
  if (!keys.length) return makeElement("span", { className: "step-note", text: "Nothing added yet." });
  return makeElement("span", { className: "in-use" }, [makeElement("span", { className: "in-use-label", text: `In use (${keys.length})` }),
    ...keys.map((key) => makeElement("span", { className: "in-use-tag" }, [
      makeElement("i", { style: `background:${typeof fundColour === "function" ? fundColour(key) : "currentColor"}` }), key]))]);
}
function hasPortfolio() { return typeof portfolioWeights === "function" && Object.keys(portfolioWeights()).length > 0; }
var PAGE_STEPS = {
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
var stepsKey = "";
function updatePageSteps() {
  if (!PAGE_STEPS) return;   // called by updatePhoneNav before this part of the file has run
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
updatePageSteps();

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
setInterval(addTouchHints, 1200);
addTouchHints();
