/* Navigation: the page tabs, the phone menu and the section icons. */

// Icons: Phosphor, regular weight (phosphoricons.com, MIT licence).
function iconSvg(name) {
  const paths = {
    "overview": "<path d=\"M104,40H56A16,16,0,0,0,40,56v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,104,40Zm0,64H56V56h48v48Zm96-64H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V56A16,16,0,0,0,200,40Zm0,64H152V56h48v48Zm-96,32H56a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,104,136Zm0,64H56V152h48v48Zm96-64H152a16,16,0,0,0-16,16v48a16,16,0,0,0,16,16h48a16,16,0,0,0,16-16V152A16,16,0,0,0,200,136Zm0,64H152V152h48v48Z\"/>",
    "recommendations": "<path d=\"M234,80.12A24,24,0,0,0,216,72H160V56a40,40,0,0,0-40-40,8,8,0,0,0-7.16,4.42L75.06,96H32a16,16,0,0,0-16,16v88a16,16,0,0,0,16,16H204a24,24,0,0,0,23.82-21l12-96A24,24,0,0,0,234,80.12ZM32,112H72v88H32ZM223.94,97l-12,96a8,8,0,0,1-7.94,7H88V105.89l36.71-73.43A24,24,0,0,1,144,56V80a8,8,0,0,0,8,8h64a8,8,0,0,1,7.94,9Z\"/>",
    "watchlist": "<path d=\"M247.31,124.76c-.35-.79-8.82-19.58-27.65-38.41C194.57,61.26,162.88,48,128,48S61.43,61.26,36.34,86.35C17.51,105.18,9,124,8.69,124.76a8,8,0,0,0,0,6.5c.35.79,8.82,19.57,27.65,38.4C61.43,194.74,93.12,208,128,208s66.57-13.26,91.66-38.34c18.83-18.83,27.3-37.61,27.65-38.4A8,8,0,0,0,247.31,124.76ZM128,192c-30.78,0-57.67-11.19-79.93-33.25A133.47,133.47,0,0,1,25,128,133.33,133.33,0,0,1,48.07,97.25C70.33,75.19,97.22,64,128,64s57.67,11.19,79.93,33.25A133.46,133.46,0,0,1,231.05,128C223.84,141.46,192.43,192,128,192Zm0-112a48,48,0,1,0,48,48A48.05,48.05,0,0,0,128,80Zm0,80a32,32,0,1,1,32-32A32,32,0,0,1,128,160Z\"/>",
    "overlap": "<path d=\"M174.63,81.37a80,80,0,1,0-93.26,93.26,80,80,0,1,0,93.26-93.26ZM100.69,136,120,155.31A63.48,63.48,0,0,1,96,160,63.48,63.48,0,0,1,100.69,136Zm33.75,11.13-25.57-25.57a64.65,64.65,0,0,1,12.69-12.69l25.57,25.57A64.65,64.65,0,0,1,134.44,147.13ZM155.31,120,136,100.69A63.48,63.48,0,0,1,160,96,63.48,63.48,0,0,1,155.31,120ZM32,96a64,64,0,0,1,126-16A80.08,80.08,0,0,0,80.05,158,64.11,64.11,0,0,1,32,96ZM160,224A64.11,64.11,0,0,1,98,176,80.08,80.08,0,0,0,176,98,64,64,0,0,1,160,224Z\"/>",
    "exposure": "<path d=\"M100,116.43a8,8,0,0,0,4-6.93v-72A8,8,0,0,0,93.34,30,104.06,104.06,0,0,0,25.73,147a8,8,0,0,0,4.52,5.81,7.86,7.86,0,0,0,3.35.74,8,8,0,0,0,4-1.07ZM88,49.62v55.26L40.12,132.51C40,131,40,129.48,40,128A88.12,88.12,0,0,1,88,49.62ZM128,24a8,8,0,0,0-8,8v91.82L41.19,169.73a8,8,0,0,0-2.87,11A104,104,0,1,0,128,24Zm0,192a88.47,88.47,0,0,1-71.49-36.68l75.52-44a8,8,0,0,0,4-6.92V40.36A88,88,0,0,1,128,216Z\"/>",
    "co-movement": "<path d=\"M240,88.23a54.43,54.43,0,0,1-16,37L189.25,160a54.27,54.27,0,0,1-38.63,16h-.05A54.63,54.63,0,0,1,96,119.84a8,8,0,0,1,16,.45A38.62,38.62,0,0,0,150.58,160h0a38.39,38.39,0,0,0,27.31-11.31l34.75-34.75a38.63,38.63,0,0,0-54.63-54.63l-11,11A8,8,0,0,1,135.7,59l11-11A54.65,54.65,0,0,1,224,48,54.86,54.86,0,0,1,240,88.23ZM109,185.66l-11,11A38.41,38.41,0,0,1,70.6,208h0a38.63,38.63,0,0,1-27.29-65.94L78,107.31A38.63,38.63,0,0,1,144,135.71a8,8,0,0,0,16,.45A54.86,54.86,0,0,0,144,96a54.65,54.65,0,0,0-77.27,0L32,130.75A54.62,54.62,0,0,0,70.56,224h0a54.28,54.28,0,0,0,38.64-16l11-11A8,8,0,0,0,109,185.66Z\"/>",
    "fees": "<path d=\"M192,208a8,8,0,0,1-8,8H56a8,8,0,0,1,0-16h4a28,28,0,0,0,28-28V136H56a8,8,0,0,1,0-16H88V84a52,52,0,0,1,85.08-40.12A8,8,0,1,1,162.9,56.22,36,36,0,0,0,104,84v36h32a8,8,0,0,1,0,16H104v36a43.82,43.82,0,0,1-10.08,28H184A8,8,0,0,1,192,208Z\"/>",
    "skill": "<path d=\"M221.87,83.16A104.1,104.1,0,1,1,195.67,49l22.67-22.68a8,8,0,0,1,11.32,11.32l-96,96a8,8,0,0,1-11.32-11.32l27.72-27.72a40,40,0,1,0,17.87,31.09,8,8,0,1,1,16-.9,56,56,0,1,1-22.38-41.65L184.3,60.39a87.88,87.88,0,1,0,23.13,29.67,8,8,0,0,1,14.44-6.9Z\"/>",
    "risk": "<path d=\"M240,128a8,8,0,0,1-8,8H204.94l-37.78,75.58A8,8,0,0,1,160,216h-.4a8,8,0,0,1-7.08-5.14L95.35,60.76,63.28,131.31A8,8,0,0,1,56,136H24a8,8,0,0,1,0-16H50.85L88.72,36.69a8,8,0,0,1,14.76.46l57.51,151,31.85-63.71A8,8,0,0,1,200,120h32A8,8,0,0,1,240,128Z\"/>",
    "monte-carlo": "<path d=\"M240,56v64a8,8,0,0,1-16,0V75.31l-82.34,82.35a8,8,0,0,1-11.32,0L96,123.31,29.66,189.66a8,8,0,0,1-11.32-11.32l72-72a8,8,0,0,1,11.32,0L136,140.69,212.69,64H168a8,8,0,0,1,0-16h64A8,8,0,0,1,240,56Z\"/>",
    "report": "<path d=\"M213.66,82.34l-56-56A8,8,0,0,0,152,24H56A16,16,0,0,0,40,40V216a16,16,0,0,0,16,16H200a16,16,0,0,0,16-16V88A8,8,0,0,0,213.66,82.34ZM160,51.31,188.69,80H160ZM200,216H56V40h88V88a8,8,0,0,0,8,8h48V216Zm-32-80a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,136Zm0,32a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,168Z\"/>",
  };
  paths.peers = paths.skill;
  paths.companies = paths.risk;
  paths.factors = paths.exposure; paths.consistency = paths.skill; paths.closet = paths.overlap; paths["true-cost"] = paths.fees;
  return `<svg viewBox="0 0 256 256" aria-hidden="true">${paths[name] || paths.overview}</svg>`;
}

const NAV_LABELS = {
  recommendations: "Recommendations", overlap: "Overlap", exposure: "Exposure", "co-movement": "Moving together",
  fees: "Fees", skill: "Skill vs luck", peers: "Peer group", companies: "Companies", factors: "Factor check", consistency: "Consistency", closet: "Closet trackers", "active-share": "Active share", style: "Style analysis", crises: "Crisis replay", patterns: "Return patterns", "research-note": "Research note", "true-cost": "All-in cost", risk: "Risk", "monte-carlo": "Portfolios",
};

function navButton(label, icon, onClick, target) {
  const button = makeElement("button", { className: "nav-item", type: "button", "data-target": target || "" });
  button.innerHTML = iconSvg(icon);
  button.append(makeElement("span", { text: label }));
  button.addEventListener("click", onClick);
  return button;
}

function buildSideNav() {
  const list = document.getElementById("sidenav-list");
  const sections = [...document.querySelectorAll("#results .finding")];
  const scrollTo = (element) => element?.scrollIntoView({ behavior: "smooth", block: "start" });
  const items = [
    makeElement("div", { className: "nav-label", text: "Explore" }),
    navButton("Overview", "overview", () => scrollTo(document.getElementById("overview")), "overview"),
  ];
  items.push(navButton("Watchlist", "watchlist", () => scrollTo(document.getElementById("markets")), "markets"));
  for (const section of sections) {
    const id = section.id.replace(/^finding-/, "");
    items.push(navButton(NAV_LABELS[id] || id, id, () => scrollTo(section), section.id));
  }
  items.push(makeElement("div", { className: "nav-label", text: "Output" }), navButton("Report", "report", openReport));
  list.replaceChildren(...items);
  highlightCurrentSection();
}

function decorateSections() {
  for (const section of document.querySelectorAll("#results .finding")) {
    const label = section.querySelector(".eyebrow");
    if (!label || label.querySelector(".section-icon")) continue;
    const icon = makeElement("span", { className: "section-icon" });
    icon.innerHTML = iconSvg(section.id.replace(/^finding-/, ""));
    label.prepend(icon);
  }
}

// A ring for any tile whose value is a share ("31%") or a count out of a total ("4 of 5").
function addRings() {
  for (const tileElement of document.querySelectorAll("#tiles .tile")) {
    if (tileElement.querySelector(".tile-ring")) continue;
    const value = tileElement.querySelector(".tile-value");
    const textValue = value?.textContent.trim() || "";
    let share = null;
    const asPercent = textValue.match(/^(-?\d+(?:\.\d+)?)%$/);
    const asCount = textValue.match(/^(\d+) of (\d+)$/);
    if (asPercent) share = Number(asPercent[1]) / 100;
    if (asCount && Number(asCount[2])) share = Number(asCount[1]) / Number(asCount[2]);
    if (share === null) continue;
    const radius = 20, circumference = 2 * Math.PI * radius;
    const ring = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    ring.setAttribute("viewBox", "0 0 48 48");
    ring.setAttribute("class", "tile-ring");
    ring.setAttribute("aria-hidden", "true");
    ring.innerHTML = `<circle class="ring-track" cx="24" cy="24" r="${radius}"/>` +
      `<circle class="ring-value" cx="24" cy="24" r="${radius}" stroke-dasharray="${circumference * Math.max(0, Math.min(1, share))} ${circumference}"/>`;
    const body = makeElement("div", { className: "tile-body" });
    value.replaceWith(body);
    body.append(ring, value);
  }
}

function highlightCurrentSection() {
  const candidates = [document.getElementById("overview"), document.getElementById("markets"), ...document.querySelectorAll("#results .finding"), document.getElementById("faq")]
    .filter((element) => element && !element.hidden);
  let current = candidates[0];
  for (const element of candidates) if (element.getBoundingClientRect().top < 160) current = element;
  document.querySelectorAll(".nav-item").forEach((item) => item.setAttribute("aria-current", String(item.dataset.target === current?.id)));
  document.querySelectorAll(".nav-links a").forEach((link) => link.setAttribute("aria-current", String(link.dataset.section === current?.id)));
}

// Sections below the fold rise into place the first time they scroll into view, and never again.
const revealedSections = new Set();
const motionOK = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const revealWatcher = "IntersectionObserver" in window ? new IntersectionObserver((entries) => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add("revealed");
    revealedSections.add(entry.target.id);
    revealWatcher.unobserve(entry.target);
  }
}, { rootMargin: "0px 0px -8% 0px" }) : null;

function setUpReveals() {
  return;   // no scroll animations: content is simply there
  if (!revealWatcher || !motionOK) return;
  for (const section of document.querySelectorAll("#results .finding, .report-cta, .faq, .final-cta")) {
    const key = section.id || "report-cta";
    if (!section.id) section.id = key;
    if (revealedSections.has(key) || section.classList.contains("reveal")) continue;
    if (section.getBoundingClientRect().top < window.innerHeight) { revealedSections.add(key); continue; }
    section.classList.add("reveal");
    revealWatcher.observe(section);
  }
}

// The nav item for the section in view is marked as the current one.
const sectionWatcher = "IntersectionObserver" in window
  ? new IntersectionObserver(() => requestAnimationFrame(highlightCurrentSection), { rootMargin: "-120px 0px -55% 0px", threshold: [0, 1] })
  : null;
function watchSections() {
  if (!sectionWatcher) return;
  sectionWatcher.disconnect();
  for (const element of [document.getElementById("overview"), document.getElementById("markets"), document.getElementById("faq"), ...document.querySelectorAll("#results .finding")]) if (element) sectionWatcher.observe(element);
}

// Re-dress the page whenever the results are redrawn.
let redressQueued = false;
new MutationObserver(() => {
  if (redressQueued) return;
  redressQueued = true;
  requestAnimationFrame(() => { redressQueued = false; decorateSections(); addRings(); buildSideNav(); watchSections(); setUpReveals(); });
}).observe(document.getElementById("results"), { childList: true });
new MutationObserver(addRings).observe(document.getElementById("tiles"), { childList: true });
if (!sectionWatcher) window.addEventListener("scroll", () => requestAnimationFrame(highlightCurrentSection), { passive: true });
decorateSections();
addRings();
buildSideNav();
watchSections();
setUpReveals();

// The controls slide in from the right; the backdrop or Escape closes them.
(function setUpControlsDrawer() {
  const old = document.getElementById("toggle-controls");
  const button = old.cloneNode(true);   // replaces the earlier listener
  old.replaceWith(button);
  const app = document.querySelector(".app");
  const backdrop = document.getElementById("drawer-backdrop");
  const setOpen = (open) => {
    app.classList.toggle("controls-open", open);
    backdrop.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
    (button.querySelector(".label") || button).textContent = open ? "Close settings" : "Settings";
    if (open) document.getElementById("controls").focus({ preventScroll: true });
  };
  document.getElementById("controls").tabIndex = -1;
  button.addEventListener("click", () => setOpen(!app.classList.contains("controls-open")));
  backdrop.addEventListener("click", () => setOpen(false));
  // A Back button inside the drawer too: on a phone the drawer covers the gear that opened it.
  const back = makeElement("button", { type: "button", className: "page-back", id: "close-controls" });
  back.innerHTML = '<svg class="back-arrow" viewBox="0 0 256 256" aria-hidden="true"><path d="M224,128a8,8,0,0,1-8,8H59.31l58.35,58.34a8,8,0,0,1-11.32,11.32l-72-72a8,8,0,0,1,0-11.32l72-72a8,8,0,0,1,11.32,11.32L59.31,120H216A8,8,0,0,1,224,128Z"/></svg><span>Back to the site</span>';
  back.addEventListener("click", () => { setOpen(false); button.focus({ preventScroll: true }); });
  document.querySelector("#controls .controls-head")?.prepend(back);
  document.addEventListener("keydown", (event) => { if (event.key === "Escape" && app.classList.contains("controls-open")) setOpen(false); });
  setOpen(false);
})();

// Quick links in the top bar, and the arrows either side of the watchlist.
for (const link of document.querySelectorAll("[data-jump]")) {
  link.addEventListener("click", () => document.getElementById(link.dataset.jump)?.scrollIntoView({ behavior: "smooth", block: "start" }));
}
for (const arrow of document.querySelectorAll("[data-scroll]")) {
  arrow.addEventListener("click", () => {
    const row = document.getElementById("watchlist");
    row.scrollBy({ left: Number(arrow.dataset.scroll) * row.clientWidth * 0.8, behavior: "smooth" });
  });
}

// (The phone menu is the sidebar itself; scripts/14_pages.js opens and closes it.)

// "Search a company or fund" buttons: go to the search box and search what is typed.
for (const button of document.querySelectorAll("[data-focus-search]")) {
  button.addEventListener("click", () => {
    const input = document.getElementById("security-search");
    input.scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "center" });
    input.focus({ preventScroll: true });
    if (input.value.trim().length >= 2 && !input.disabled) runSearch(input.value.trim());
  });
}

// Tagline: each word brightens as it crosses a line 60% of the way down the screen.
(function setUpTagline() {
  const text = document.getElementById("tagline-text");
  if (!text) return;
  const lines = text.innerHTML.split(/<br\s*\/?>/i);
  text.replaceChildren(...lines.flatMap((line, lineIndex) => {
    const words = line.trim().split(/\s+/).map((word) => makeElement("span", { className: "word", text: word }));
    const spaced = words.flatMap((word, i) => (i ? [document.createTextNode(" "), word] : [word]));
    return lineIndex ? [document.createElement("br"), ...spaced] : spaced;
  }));
  if (!motionOK || !("IntersectionObserver" in window)) { text.classList.add("static"); return; }
  const watcher = new IntersectionObserver((entries) => {
    for (const entry of entries) entry.target.classList.toggle("lit", entry.isIntersecting || entry.boundingClientRect.top < 0);
  }, { rootMargin: "0px 0px -40% 0px" });
  text.querySelectorAll(".word").forEach((word) => watcher.observe(word));
})();

// Keep a short word (a, an, I, of, to …) or a short sentence opener (The, This, Each …) on the same
// line as the word after it, so no line ends on "A" with the rest of the sentence below.
(function keepShortWordsTogether() {
  const SHORT = /(?<=^|[\s(“"'])([\p{L}\p{N}]{1,2}) (?=[^\s])/gu;
  const OPENER = /(?<=[.!?:]\s)([A-Z][a-z]{2,3}) (?=[^\s])/g;
  const skip = (node) => node.parentElement?.closest("script, style, textarea, input, select, option, svg, code, pre, .search-results, [contenteditable]");
  const fix = (node) => {
    if (skip(node)) return;
    const text = node.nodeValue;
    const next = text.replace(SHORT, "$1 ").replace(OPENER, "$1 ");
    if (next !== text) node.nodeValue = next;
  };
  const walk = (root) => {
    if (root.nodeType === 3) { fix(root); return; }
    if (root.nodeType !== 1) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) fix(node);
  };
  walk(document.body);
  let pending = new Set(), queued = false;
  new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === "characterData") pending.add(record.target);
      else record.addedNodes.forEach((node) => pending.add(node));
    }
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; const nodes = pending; pending = new Set(); nodes.forEach(walk); });
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
})();

// The top bar moves out of the way while you scroll down, so it never covers a chart or table,
// and comes back as soon as you scroll up. It stays while you are typing in one of its search boxes.
(function hideTopBarWhileScrollingDown() {
  const bar = document.querySelector(".topnav");
  if (!bar) return;
  const SMALL_MOVE = 6;   // pixels; ignores the jitter of a trackpad
  let lastY = window.scrollY;
  const typingInBar = () => bar.contains(document.activeElement) && document.activeElement.matches("input, select, textarea");
  window.addEventListener("scroll", () => {
    const scrollTop = window.scrollY;
    if (Math.abs(scrollTop - lastY) < SMALL_MOVE) return;
    const goingDown = scrollTop > lastY;
    lastY = scrollTop;
    const nearTop = scrollTop < bar.offsetHeight;
    bar.classList.toggle("topnav-away", goingDown && !nearTop && !typingInBar());
  }, { passive: true });
  bar.addEventListener("focusin", () => bar.classList.remove("topnav-away"));   // keyboard users can always reach it
  window.addEventListener("hashchange", () => bar.classList.remove("topnav-away"));
})();
