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
    count.textContent = "Add a fund, ETF, trust or company";
    const tally = document.getElementById("search-toggle-count");
    if (tally) tally.textContent = used ? `${used} in use` : "";
  }
  const toggle = document.getElementById("search-toggle");
  if (toggle) toggle.hidden = view === "overview";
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
let backTarget = "overview";
window.addEventListener("hashchange", (event) => {
  const from = viewOfHash(new URL(event.oldURL).hash), to = viewOfHash(location.hash);
  if (from !== to) backTarget = from === to ? "overview" : from;
  updateBackButtons();
});
function updateBackButtons() {
  const view = typeof currentView === "string" ? currentView : viewOfHash(location.hash);
  const target = backTarget === view ? "overview" : backTarget;
  document.querySelectorAll(".page-back[data-page-back]").forEach((button) => {
    button.querySelector("span").textContent = `Back to ${PAGE_NAMES[target]}`;
    button.dataset.target = target;
  });
}
document.querySelectorAll(".view:not(#view-overview) .page-head").forEach((head) => {
  const button = makeElement("button", { type: "button", className: "page-back", "data-page-back": "" });
  button.innerHTML = `${BACK_ARROW}<span>Back to Overview</span>`;
  button.addEventListener("click", () => { location.hash = button.dataset.target || "overview"; });
  head.prepend(button);
});
updateBackButtons();
