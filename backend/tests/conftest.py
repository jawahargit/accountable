"""A fresh temporary database and a TestClient for each test, with a fixed 'today'."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import date, datetime, time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import db
from backend.app.config import Settings
from backend.app.main import create_app

TODAY = date(2026, 12, 2)  # a Wednesday
NOW = datetime.combine(TODAY, time(10, 30))
BASE = "http://127.0.0.1:8000"
JSON = {"content-type": "application/json"}


def make_settings(db_path: Path, **kw) -> Settings:
    return Settings(db_path=db_path, now=lambda: NOW, **kw)


def _client(settings: Settings, seeded: bool) -> Iterator[TestClient]:
    if not seeded:
        engine = db.make_engine(settings.db_path)
        db.create_all(engine)
        engine.dispose()
    app = create_app(settings)
    with TestClient(app, base_url=BASE, headers=JSON, raise_server_exceptions=False) as c:
        yield c


@pytest.fixture
def client(tmp_path: Path) -> Iterator[TestClient]:
    """An app on an empty database."""
    yield from _client(make_settings(tmp_path / "test.db"), seeded=False)


@pytest.fixture
def seeded(tmp_path: Path) -> Iterator[TestClient]:
    """An app on a database filled with the sample data."""
    yield from _client(make_settings(tmp_path / "test.db"), seeded=True)


# Factories


def org(c: TestClient, name: str = "Acme Ltd", **kw) -> dict:
    r = c.post("/api/organizations", json={"name": name, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def contact(c: TestClient, first_name: str = "Jane", **kw) -> dict:
    r = c.post("/api/contacts", json={"first_name": first_name, **kw})
    assert r.status_code == 201, r.text
    return r.json()


def deal(c: TestClient, organization_id: int, name: str = "Big deal", **kw) -> dict:
    # A Won or Lost deal's close date is the day it closed, so it defaults to today rather than ahead.
    closed = kw.get("stage") in ("won", "lost")
    close_date = TODAY.isoformat() if closed else "2027-01-15"
    body = {"name": name, "organization_id": organization_id, "value_cents": 1_000_000, "close_date": close_date}
    body.update(kw)
    r = c.post("/api/deals", json=body)
    assert r.status_code == 201, r.text
    return r.json()


def activity(c: TestClient, **kw) -> dict:
    body = {"type": "note", "description": "Spoke to them"}
    body.update(kw)
    r = c.post("/api/activities", json=body)
    assert r.status_code == 201, r.text
    return r.json()
