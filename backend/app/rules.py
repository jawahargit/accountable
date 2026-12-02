"""The business rules as pure functions, so they can be tested without a database."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Literal

STAGES = ["new", "qualified", "proposal", "negotiation", "won", "lost"]
OPEN_STAGES = ["new", "qualified", "proposal", "negotiation"]
CLOSED_STAGES = ["won", "lost"]
STAGE_NAMES = {
    "new": "New",
    "qualified": "Qualified",
    "proposal": "Proposal",
    "negotiation": "Negotiation",
    "won": "Won",
    "lost": "Lost",
}
USUAL_PROBABILITY = {"new": 10, "qualified": 20, "proposal": 40, "negotiation": 60, "won": 100, "lost": 0}

CONTACT_STATUSES = ["lead", "qualified", "customer"]
ACTIVITY_TYPES = ["note", "call", "email", "meeting"]
STAGE_CHANGE = "stage_change"
INDUSTRIES = [
    "Software",
    "Manufacturing",
    "Retail",
    "Healthcare",
    "Financial services",
    "Professional services",
    "Education",
    "Logistics",
    "Hospitality",
    "Construction",
    "Other",
]

UPCOMING_DAYS = 14
BOARD_CLOSED_DAYS = 90
POSITION_STEP = 1024.0
MIN_GAP = 1e-6


class RuleError(Exception):
    """A business rule was broken. Carries a message a salesperson can read."""

    def __init__(self, message: str, field: str | None = None, status: int = 409) -> None:
        super().__init__(message)
        self.message = message
        self.field = field
        self.status = status


def usual_probability(stage: str) -> int:
    return USUAL_PROBABILITY[stage]


def is_open(stage: str) -> bool:
    return stage in OPEN_STAGES


def is_late(stage: str, close_date: date, today: date) -> bool:
    return is_open(stage) and close_date < today


def expected_revenue(value_cents: int, probability: int, stage: str) -> int:
    """Value times probability, in whole cents. Closed deals count for nothing."""
    if not is_open(stage):
        return 0
    return round(value_cents * probability / 100)


def follow_up_state(
    follow_up_date: date | None, done: bool, today: date
) -> Literal["overdue", "upcoming"] | None:
    if follow_up_date is None or done:
        return None
    if follow_up_date < today:
        return "overdue"
    if follow_up_date <= today + timedelta(days=UPCOMING_DAYS):
        return "upcoming"
    return None


def normalise(text: str | None) -> str | None:
    """The key used for duplicate checks: trimmed and lowercased."""
    if text is None:
        return None
    key = text.strip().lower()
    return key or None


def stage_change_text(old: str, new: str) -> str:
    return f"Moved from {STAGE_NAMES[old]} to {STAGE_NAMES[new]}"


def position_between(above: float | None, below: float | None) -> float:
    """A position for a card dropped between two neighbours (either may be missing)."""
    if above is None and below is None:
        return POSITION_STEP
    if above is None:
        return below - POSITION_STEP  # type: ignore[operator]
    if below is None:
        return above + POSITION_STEP
    return (above + below) / 2


def needs_renumber(above: float | None, below: float | None) -> bool:
    return above is not None and below is not None and (below - above) < MIN_GAP


def month_starts(today: date, count: int = 12) -> list[date]:
    """The first day of each of the last `count` months, oldest first, including this one."""
    y, m = today.year, today.month
    out = []
    for _ in range(count):
        out.append(date(y, m, 1))
        m -= 1
        if m == 0:
            y, m = y - 1, 12
    return list(reversed(out))
