"""Tests for the fee calculations, worked by hand."""
import pytest

from fees import project_values


def test_one_year_by_hand():
    # £10,000 growing at 7% with a 1% fee: 10,000 x 1.06
    yearly_values = project_values(10_000, 0.07, 0.01, years=1)
    assert yearly_values.iloc[-1] == pytest.approx(10_600)


def test_two_years_by_hand():
    yearly_values = project_values(10_000, 0.07, 0.01, years=2)
    assert yearly_values.iloc[-1] == pytest.approx(11_236)


def test_starts_at_start_value():
    yearly_values = project_values(10_000, 0.07, 0.01, years=30)
    assert yearly_values.iloc[0] == 10_000
    assert len(yearly_values) == 31
