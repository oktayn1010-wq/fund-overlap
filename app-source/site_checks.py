"""Checks run on the finished Fund Overlap page before the build writes it.

Each check returns a list of problems in plain words; an empty list means the page passed.
build_explorer.py stops if any check fails, and the tests in ../fund-overlap/tests run them too.
"""
import re
from html.parser import HTMLParser
from pathlib import Path

# Every page of the site, by the id of its section.
REQUIRED_VIEWS = ["overview", "learn", "markets", "compare", "analysis", "about"]

# Words that must never reach the public page, one per line, in private_words.txt beside this file.
# That list stays on the author's computer; without it this check has nothing to look for.
PRIVATE_WORDS_FILE = Path(__file__).with_name("private_words.txt")
FORBIDDEN_WORDS = ([line.strip().lower() for line in PRIVATE_WORDS_FILE.read_text(encoding="utf-8").splitlines() if line.strip()]
                   if PRIVATE_WORDS_FILE.exists() else [])

# Typographic habits the design rules ban in visible copy (see DESIGN.md).
BANNED_COPY = {" · ": "a middle dot used to join phrases", "→": "an arrow added to link text"}


class PageReader(HTMLParser):
    """Collects what the checks need in one pass over the page."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.element_ids = set()
        self.page_sections = set()   # the data-view name of every <section> that is a page of the site
        self.unnamed_buttons = []
        self.images_without_alt = []
        self.visible_text = []
        self._open_button = None
        self._skip_depth = 0   # inside <script> or <style>, whose text is code, not copy

    def handle_starttag(self, tag, attributes):
        attributes = dict(attributes)
        if "id" in attributes:
            self.element_ids.add(attributes["id"])
        if tag == "section" and "data-view" in attributes:
            self.page_sections.add(attributes["data-view"])
        if tag in ("script", "style"):
            self._skip_depth += 1
        elif tag == "button":
            self._open_button = {"label": attributes.get("aria-label") or attributes.get("title") or "",
                                 "text": "", "id": attributes.get("id", "")}
        elif tag == "img" and "alt" not in attributes:
            self.images_without_alt.append(attributes.get("src", "")[:60])

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self._skip_depth = max(0, self._skip_depth - 1)
        elif tag == "button" and self._open_button is not None:
            button = self._open_button
            if not (button["label"].strip() or button["text"].strip()):
                self.unnamed_buttons.append(button["id"] or "(no id)")
            self._open_button = None

    def handle_data(self, data):
        if self._skip_depth:
            return
        self.visible_text.append(data)
        if self._open_button is not None:
            self._open_button["text"] += data


def read_page(page):
    reader = PageReader()
    reader.feed(page)
    return reader


def missing_views(page):
    sections = read_page(page).page_sections
    return [f"the {view} page is missing" for view in REQUIRED_VIEWS if view not in sections]


def forbidden_words(page):
    lowered = page.lower()
    return [f"the page mentions '{word}'" for word in FORBIDDEN_WORDS if word in lowered]


def banned_copy(page):
    text = " ".join(read_page(page).visible_text)
    return [f"visible text uses {reason}" for mark, reason in BANNED_COPY.items() if mark in text]


def unnamed_buttons(page):
    return [f"button {button_id} has no text or label" for button_id in read_page(page).unnamed_buttons]


def images_without_alt(page):
    return [f"image {source} has no alt text" for source in read_page(page).images_without_alt]


def duplicate_ids(page):
    found = re.findall(r'\sid="([^"]+)"', page.split("<script>")[0])
    seen, repeated = set(), set()
    for element_id in found:
        (repeated if element_id in seen else seen).add(element_id)
    return [f"the id '{element_id}' is used more than once" for element_id in sorted(repeated)]


ALL_CHECKS = [missing_views, forbidden_words, banned_copy, unnamed_buttons, images_without_alt, duplicate_ids]


def problems_in(page):
    """Every problem any check finds, in order."""
    return [problem for check in ALL_CHECKS for problem in check(page)]
