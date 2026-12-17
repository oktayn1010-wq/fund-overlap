"""The check that stops the daily update from publishing incomplete data."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "app-source"))
import check_saved_data  # noqa: E402  (needs the path above)

FULL_FUND = {"monthly_gbp": [[f"2020-{month:02d}", 1.0] for month in range(1, 13)] * 4}


def complete_data():
    return {"funds": {"VWRP": FULL_FUND, "VUSA": FULL_FUND}, "benchmarks": {"MSCI World": FULL_FUND},
            "peers": {"SMT.L": [1, 2], "FCIT.L": [1, 2]}}


def test_complete_data_passes():
    assert check_saved_data.problems_with(complete_data()) == []


def test_a_page_without_saved_data_is_stopped():
    assert check_saved_data.problems_with(None)


def test_a_fund_with_too_few_months_is_stopped():
    data = complete_data()
    data["funds"]["VUSA"] = {"monthly_gbp": [["2026-01", 1.0]]}
    assert any("VUSA" in problem for problem in check_saved_data.problems_with(data))


def test_a_missing_fund_is_stopped():
    data = complete_data()
    data["funds"]["VUSA"] = None
    assert check_saved_data.problems_with(data)


def test_saved_data_is_read_back_from_the_page():
    page = '<p>x</p><script>window.SNAPSHOT = {"funds":{},"note":"<\\/script>"};</script>'
    assert check_saved_data.saved_data(page) == {"funds": {}, "note": "</script>"}
