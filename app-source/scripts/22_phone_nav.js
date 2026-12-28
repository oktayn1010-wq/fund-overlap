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
