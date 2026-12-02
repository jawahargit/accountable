import threading
from datetime import date, datetime, time, timedelta
from pathlib import Path

import pytest
from sqlalchemy import func, select

from backend.app import db, rules
from backend.app.db import activities, contacts, deals, organizations
from backend.app.seed import reset

TODAY = date(2026, 12, 2)
NOW = datetime.combine(TODAY, time(10, 30))


@pytest.fixture
def engine(tmp_path: Path):
    engine = db.make_engine(tmp_path / "seed.db")
    reset(engine, TODAY, NOW)
    yield engine
    engine.dispose()


def count(conn, table, *where) -> int:  # noqa: ANN001
    return conn.execute(select(func.count()).select_from(table).where(*where)).scalar_one()


def test_counts(engine) -> None:  # noqa: ANN001
    with engine.connect() as conn:
        assert count(conn, organizations) == 25
        assert count(conn, contacts) == 80
        assert count(conn, deals) == 60
        assert count(conn, activities) == 250
        industries = conn.execute(select(func.count(func.distinct(organizations.c.industry)))).scalar_one()
        assert industries >= 8
        assert count(conn, contacts, contacts.c.organization_id.is_(None)) >= 3


def test_every_stage_status_and_activity_type_appears(engine) -> None:  # noqa: ANN001
    with engine.connect() as conn:
        assert set(conn.execute(select(deals.c.stage).distinct()).scalars()) == set(rules.STAGES)
        assert set(conn.execute(select(contacts.c.status).distinct()).scalars()) == set(rules.CONTACT_STATUSES)
        types = set(conn.execute(select(activities.c.type).distinct()).scalars())
        assert types == set(rules.ACTIVITY_TYPES) | {rules.STAGE_CHANGE}
        for status in rules.CONTACT_STATUSES:
            assert 20 <= count(conn, contacts, contacts.c.status == status) <= 30


def test_late_deals_and_follow_ups(engine) -> None:  # noqa: ANN001
    with engine.connect() as conn:
        late = count(conn, deals, deals.c.stage.in_(rules.OPEN_STAGES), deals.c.close_date < TODAY)
        assert late == 5
        pending = (activities.c.follow_up_date.is_not(None), activities.c.done.is_(False))
        assert count(conn, activities, *pending, activities.c.follow_up_date < TODAY) == 6
        upcoming = count(
            conn,
            activities,
            *pending,
            activities.c.follow_up_date >= TODAY,
            activities.c.follow_up_date <= TODAY + timedelta(days=14),
        )
        assert upcoming == 8


def test_values_and_dates_are_realistic(engine) -> None:  # noqa: ANN001
    with engine.connect() as conn:
        values = list(conn.execute(select(deals.c.value_cents)).scalars())
        assert min(values) >= 200_000 and max(values) <= 25_000_000
        open_dates = list(conn.execute(select(deals.c.close_date).where(deals.c.stage.in_(rules.OPEN_STAGES))).scalars())
        assert max(open_dates) <= TODAY + timedelta(days=125)
        occurred = list(conn.execute(select(activities.c.occurred_at)).scalars())
        assert max(occurred) <= NOW


def test_each_deals_stage_change_entries_match_its_stage(engine) -> None:  # noqa: ANN001
    with engine.connect() as conn:
        for deal in conn.execute(select(deals.c.id, deals.c.stage)).all():
            entries = conn.execute(
                select(activities.c.description)
                .where(activities.c.deal_id == deal.id, activities.c.type == rules.STAGE_CHANGE)
                .order_by(activities.c.occurred_at, activities.c.id)
            ).scalars().all()
            stage = "new"
            for text in entries:
                assert text.startswith(f"Moved from {rules.STAGE_NAMES[stage]} to "), (deal, entries)
                name = text.split(" to ")[-1]
                stage = next(k for k, v in rules.STAGE_NAMES.items() if v == name)
            assert stage == deal.stage, (deal, entries)


def test_every_month_of_the_last_twelve_has_a_deal_won(engine) -> None:  # noqa: ANN001
    with engine.connect() as conn:
        won = conn.execute(select(deals.c.close_date).where(deals.c.stage == "won")).scalars().all()
        lost = conn.execute(select(deals.c.close_date).where(deals.c.stage == "lost")).scalars().all()
    months = {(d.year, d.month) for d in won}
    for start in rules.month_starts(TODAY):
        assert (start.year, start.month) in months
    assert len(won) > len(lost)
    assert all(d <= TODAY for d in won + lost)


def test_reset_replaces_changed_data_with_fresh_sample_data(engine) -> None:  # noqa: ANN001
    with engine.begin() as conn:
        conn.execute(deals.delete())
        conn.execute(contacts.update().values(first_name="Changed"))
    reset(engine, TODAY, NOW)
    with engine.connect() as conn:
        assert count(conn, deals) == 60
        assert count(conn, contacts, contacts.c.first_name == "Changed") == 0
        assert count(conn, activities) == 250


def test_the_seed_has_the_same_shape_every_time(tmp_path: Path, engine) -> None:  # noqa: ANN001
    other = db.make_engine(tmp_path / "other.db")
    reset(other, TODAY, NOW)
    q = select(deals.c.name, deals.c.stage, deals.c.value_cents, deals.c.close_date).order_by(deals.c.id)
    with engine.connect() as a, other.connect() as b:
        assert a.execute(q).all() == b.execute(q).all()
    other.dispose()


@pytest.mark.parametrize("today", [date(2026, 1, 1), date(2026, 2, 28), date(2027, 3, 31), date(2028, 2, 29)])
def test_the_seed_works_on_awkward_days(tmp_path: Path, today: date) -> None:
    engine = db.make_engine(tmp_path / f"{today}.db")
    reset(engine, today, datetime.combine(today, time(0, 5)))
    with engine.connect() as conn:
        assert count(conn, deals) == 60
        assert count(conn, activities) == 250
    engine.dispose()


def test_threads_reading_while_reset_runs(engine) -> None:  # noqa: ANN001
    errors: list[Exception] = []

    def read() -> None:
        try:
            for _ in range(20):
                with engine.connect() as conn:
                    conn.execute(select(func.count()).select_from(deals)).scalar_one()
        except Exception as e:  # noqa: BLE001
            errors.append(e)

    t = threading.Thread(target=read)
    t.start()
    reset(engine, TODAY, NOW)
    t.join()
    assert errors == []
