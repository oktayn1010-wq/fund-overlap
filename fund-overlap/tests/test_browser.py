"""The built website in a real browser: every page and Analysis section opens with no script errors, nothing
spills past the screen or its card, and no button or label has its text cut off, on a phone and a laptop.

Needs Playwright (requirements-dev.txt) and a built page; skipped when either is missing.
"""
from pathlib import Path

import pytest

sync_api = pytest.importorskip("playwright.sync_api")

PAGE = Path(__file__).resolve().parents[2] / "app-source" / "explorer-public.html"
SCREENS = {"phone": (375, 812), "laptop": (1280, 800)}
PAGES = ["overview", "portfolio", "learn", "markets", "compare", "analysis", "about"]

# Lists what is wrong on the screen as it stands. Tables, charts and heat maps scroll sideways on purpose.
LAYOUT_PROBLEMS = """() => {
  const width = innerWidth, problems = [];
  if (document.documentElement.scrollWidth > width + 1) problems.push(`page is ${document.documentElement.scrollWidth - width}px wider than the screen`);
  const scrolls = ".table-wrap, svg, .chart-scroll, [data-scrolls], .heat-wrap";
  for (const element of document.querySelectorAll("main *, header *")) {
    if (!element.offsetParent || element.closest(scrolls) || getComputedStyle(element).position === "fixed") continue;
    const box = element.getBoundingClientRect();
    if (box.width > 0 && box.right > width + 1) { problems.push(`${element.className || element.tagName} runs past the screen`); break; }
  }
  for (const element of document.querySelectorAll("main button, main a.btn, header button, header a, .stat dd, main label")) {
    if (!element.offsetParent || element.closest(".table-wrap")) continue;
    if (element.scrollWidth > element.clientWidth + 2 && getComputedStyle(element).overflow !== "visible") problems.push(`text cut off in ${element.className || element.tagName}`);
  }
  if (document.getElementById("page-failure")) problems.push("the page says something stopped working");
  return [...new Set(problems)];
}"""


@pytest.fixture(scope="module")
def browser():
    if not PAGE.exists():
        pytest.skip("build the page first: python app-source/build_explorer.py")
    with sync_api.sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        yield browser
        browser.close()


@pytest.mark.parametrize("screen", SCREENS)
def test_every_page_and_section_opens_cleanly(browser, screen):
    width, height = SCREENS[screen]
    page = browser.new_page(viewport={"width": width, "height": height})
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    # A file:// copy cannot fetch the saved search list; that is the network, not the site's code.
    page.on("console", lambda message: message.type == "error" and "Failed to load resource" not in message.text
            and "Fetch API cannot load" not in message.text and errors.append(message.text))
    page.goto(PAGE.as_uri() + "#overview")
    page.wait_for_function("() => document.querySelectorAll('#question-rail [data-question]').length > 0")

    problems = {}
    for name in PAGES:
        page.evaluate(f"location.hash = '{name}'")
        page.wait_for_timeout(300)
        problems[name] = page.evaluate(LAYOUT_PROBLEMS)
    for section in page.evaluate("[...document.querySelectorAll('#question-rail [data-question]')].map((link) => link.dataset.question)"):
        page.evaluate(f"location.hash = 'analysis/{section}'")
        page.wait_for_timeout(100)
        problems[f"analysis: {section}"] = page.evaluate(LAYOUT_PROBLEMS)
    page.close()

    assert errors == []
    assert {where: found for where, found in problems.items() if found} == {}
