/* Page window: every page sits in the same frame, with the page tabs above the content. */
(function buildWindows() {
  const source = document.querySelector("#view-overview .window-side");
  if (!source) return;
  // Give each sidebar link the same icon as its tab in the top bar.
  source.querySelectorAll("a").forEach((link) => {
    const icon = document.querySelector(`.page-tabs a[href="${link.getAttribute("href")}"] svg`);
    if (icon && !link.querySelector("svg")) link.prepend(icon.cloneNode(true));
  });
  document.querySelectorAll(".view:not(#view-overview)").forEach((view) => {
    if (view.querySelector(":scope > .window-side")) return;
    const side = source.cloneNode(true);
    side.querySelectorAll("a").forEach((link) => {
      if (link.getAttribute("href") === `#${view.dataset.view}`) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    const main = makeElement("div", { className: "window-main" });
    main.append(...view.childNodes);
    view.append(side, main);
    view.classList.add("page-window");
  });
})();
