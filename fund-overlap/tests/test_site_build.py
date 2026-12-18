"""The website build: its helpers, the checks it runs on the finished page, and the page it makes.

The build here skips the saved Yahoo data, so these tests need neither the data server nor the internet.
"""
import sys
from pathlib import Path

import pytest

APP_SOURCE = Path(__file__).resolve().parents[2] / "app-source"
sys.path.insert(0, str(APP_SOURCE))
import build_explorer  # noqa: E402  (needs the path above)
import site_checks  # noqa: E402

MINIMAL_PAGE = """<meta charset="utf-8"><body>
<section data-view="overview"></section><section data-view="learn"></section>
<section data-view="markets"></section><section data-view="compare"></section>
<section data-view="analysis"></section><section data-view="about"></section>
<button type="button">Build report</button></body>"""


@pytest.fixture(scope="module")
def built_pages():
    return build_explorer.build_pages(include_saved_data=False)


def test_between_returns_the_text_from_start_to_end():
    assert build_explorer.between("one [two] three", "[", "]") == "[two"


def test_between_refuses_a_marker_that_appears_twice():
    with pytest.raises(AssertionError):
        build_explorer.between("[a] [b]", "[", "]")


def test_hyphenated_copy_stops_the_build():
    with pytest.raises(AssertionError):
        build_explorer.without_hyphens('text: "a 52-week high"')


def test_sizes_snap_to_the_type_scale():
    assert build_explorer.nearest(15, [12, 14, 16, 20]) == 14   # a tie goes to the smaller step
    assert build_explorer.nearest(19, [12, 14, 16, 20]) == 20


def test_a_clean_page_passes_every_check():
    assert site_checks.problems_in(MINIMAL_PAGE) == []


def test_a_missing_page_is_reported():
    page = MINIMAL_PAGE.replace('<section data-view="compare"></section>', "")
    assert site_checks.missing_views(page) == ["the compare page is missing"]


def test_private_words_are_caught(monkeypatch):
    monkeypatch.setattr(site_checks, "FORBIDDEN_WORDS", ["secret project name"])
    assert site_checks.forbidden_words(MINIMAL_PAGE + "<p>Secret Project Name</p>")
    assert site_checks.forbidden_words(MINIMAL_PAGE) == []


def test_banned_typography_is_caught_only_in_visible_text():
    assert site_checks.banned_copy(MINIMAL_PAGE + "<p>Fees · Risk</p>")
    assert site_checks.banned_copy(MINIMAL_PAGE + "<script>const joined = ' · ';</script>") == []


def test_buttons_need_a_name():
    assert site_checks.unnamed_buttons(MINIMAL_PAGE + '<button id="close"></button>') == ["button close has no text or label"]
    assert site_checks.unnamed_buttons(MINIMAL_PAGE + '<button aria-label="Close"></button>') == []


def test_images_need_alt_text():
    assert site_checks.images_without_alt(MINIMAL_PAGE + '<img src="chart.png">')
    assert site_checks.images_without_alt(MINIMAL_PAGE + '<img src="line.svg" alt="">') == []


def test_repeated_ids_are_caught():
    assert site_checks.duplicate_ids('<div id="a"></div><p id="a"></p>') == ["the id 'a' is used more than once"]


def test_the_public_page_passes_every_check(built_pages):
    public_page, _, _ = built_pages
    assert site_checks.problems_in(public_page) == []


def test_the_public_page_has_no_preview_extras(built_pages):
    public_page, preview_page, _ = built_pages
    assert "previewHost = window" not in public_page
    if (APP_SOURCE / "explorer_host.html").exists():
        assert "previewHost = window" in preview_page


def test_every_script_and_stylesheet_in_the_build_exists():
    assert build_explorer.SCRIPTS[0] == "00_shared_analysis.js"   # the shared code must load first
    assert len(build_explorer.SCRIPTS) == 18 and len(build_explorer.STYLESHEETS) == 13
    for path in ["page/head.html", "page/body.html"]:
        assert (APP_SOURCE / path).exists(), path
