from datetime import date

from backend.app import rules

TODAY = date(2026, 12, 2)


def test_usual_probability_of_each_stage_matches_the_spec() -> None:
    assert {s: rules.usual_probability(s) for s in rules.STAGES} == {
        "new": 10,
        "qualified": 20,
        "proposal": 40,
        "negotiation": 60,
        "won": 100,
        "lost": 0,
    }


def test_a_deal_is_late_only_when_open_and_past_its_close_date() -> None:
    yesterday, tomorrow = date(2026, 12, 1), date(2026, 12, 3)
    for stage in rules.OPEN_STAGES:
        assert rules.is_late(stage, yesterday, TODAY)
        assert not rules.is_late(stage, TODAY, TODAY)
        assert not rules.is_late(stage, tomorrow, TODAY)
    for stage in rules.CLOSED_STAGES:
        assert not rules.is_late(stage, yesterday, TODAY)


def test_expected_revenue_is_value_times_probability_and_closed_deals_count_nothing() -> None:
    assert rules.expected_revenue(4_850_000, 40, "proposal") == 1_940_000
    assert rules.expected_revenue(333, 33, "new") == 110  # rounded to whole cents
    assert rules.expected_revenue(4_850_000, 100, "won") == 0
    assert rules.expected_revenue(4_850_000, 0, "lost") == 0


def test_follow_up_state() -> None:
    assert rules.follow_up_state(date(2026, 12, 1), False, TODAY) == "overdue"
    assert rules.follow_up_state(TODAY, False, TODAY) == "upcoming"
    assert rules.follow_up_state(date(2026, 12, 16), False, TODAY) == "upcoming"  # 14 days ahead
    assert rules.follow_up_state(date(2026, 12, 17), False, TODAY) is None
    assert rules.follow_up_state(date(2026, 12, 1), True, TODAY) is None
    assert rules.follow_up_state(TODAY, True, TODAY) is None
    assert rules.follow_up_state(None, False, TODAY) is None


def test_names_and_emails_are_normalised_by_trimming_and_lowercasing() -> None:
    assert rules.normalise("  Acme Ltd ") == "acme ltd"
    assert rules.normalise("Jane.Cho@Example.COM") == "jane.cho@example.com"
    assert rules.normalise("   ") is None
    assert rules.normalise(None) is None


def test_a_new_position_falls_between_its_neighbours_or_at_either_end() -> None:
    assert rules.position_between(1024.0, 2048.0) == 1536.0
    assert rules.position_between(None, 1024.0) < 1024.0  # top of the column
    assert rules.position_between(4096.0, None) > 4096.0  # bottom of the column
    assert rules.position_between(None, None) == rules.POSITION_STEP  # empty column
    assert rules.needs_renumber(1.0, 1.0 + 1e-9)
    assert not rules.needs_renumber(1.0, 2.0)
    assert not rules.needs_renumber(None, 2.0)


def test_month_starts_cover_twelve_months_including_this_one() -> None:
    starts = rules.month_starts(TODAY)
    assert len(starts) == 12
    assert starts[0] == date(2026, 1, 1)
    assert starts[-1] == date(2026, 12, 1)
    jan = rules.month_starts(date(2027, 1, 15))
    assert jan[0] == date(2026, 2, 1) and jan[-1] == date(2027, 1, 1)


def test_stage_change_text() -> None:
    assert rules.stage_change_text("proposal", "negotiation") == "Moved from Proposal to Negotiation"
