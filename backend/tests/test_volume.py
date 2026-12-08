"""With the intent's volumes, lists answer in under half a second, and the board and dashboard in under a second."""

import statistics
import time
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from backend.app import db, rules
from backend.app.db import activities, contacts, deals, organizations
from backend.app.main import create_app

from .conftest import BASE, JSON, NOW, TODAY, make_settings


@pytest.fixture(scope="module")
def big(tmp_path_factory: pytest.TempPathFactory):
    path: Path = tmp_path_factory.mktemp("volume") / "big.db"
    engine = db.make_engine(path)
    db.create_all(engine)
    stamp = NOW
    with engine.begin() as conn:
        conn.execute(
            organizations.insert(),
            [
                {
                    "id": i,
                    "name": f"Org {i}",
                    "name_key": f"org {i}",
                    "industry": rules.INDUSTRIES[i % 11],
                    "website": f"https://o{i}.example",
                    "created_at": stamp,
                    "updated_at": stamp,
                }
                for i in range(1, 1001)
            ],
        )
        conn.execute(
            contacts.insert(),
            [
                {
                    "id": i,
                    "first_name": f"First{i}",
                    "last_name": f"Last{i}",
                    "email": f"c{i}@x.example",
                    "email_key": f"c{i}@x.example",
                    "organization_id": (i % 1000) + 1,
                    "status": rules.CONTACT_STATUSES[i % 3],
                    "created_at": stamp,
                    "updated_at": stamp,
                }
                for i in range(1, 2001)
            ],
        )
        conn.execute(
            deals.insert(),
            [
                {
                    "id": i,
                    "name": f"Deal {i}",
                    "organization_id": (i % 1000) + 1,
                    "main_contact_id": None,
                    "stage": rules.STAGES[i % 6],
                    "value_cents": 100_000 * (i % 50 + 1),
                    "probability": 50,
                    "close_date": TODAY + timedelta(days=(i % 200) - 100),
                    "position": float(i),
                    "created_at": stamp,
                    "updated_at": stamp,
                }
                for i in range(1, 1001)
            ],
        )
        conn.execute(
            activities.insert(),
            [
                {
                    "type": "note",
                    "contact_id": (i % 2000) + 1 if i % 2 else None,
                    "deal_id": None if i % 2 else (i % 1000) + 1,
                    "description": f"Activity {i}",
                    "occurred_at": NOW - timedelta(hours=i),
                    "follow_up_date": TODAY + timedelta(days=(i % 40) - 20) if i % 7 == 0 else None,
                    "done": False,
                    "created_at": stamp,
                    "updated_at": stamp,
                }
                for i in range(1, 10001)
            ],
        )
    engine.dispose()
    app = create_app(make_settings(path))
    with TestClient(app, base_url=BASE, headers=JSON) as c:
        yield c


def median_seconds(client: TestClient, url: str) -> float:
    times = []
    for _ in range(3):
        start = time.perf_counter()
        r = client.get(url)
        times.append(time.perf_counter() - start)
        assert r.status_code == 200, (url, r.text)
    return statistics.median(times)


@pytest.mark.parametrize(
    "url",
    [
        "/api/organizations",
        "/api/organizations?q=org 99&sort=open_value&order=desc",
        "/api/contacts?page=40",
        "/api/contacts?q=last1&sort=organization",
        "/api/contacts?status=customer&sort=email&order=desc",
        "/api/deals",
        "/api/deals?q=deal 5&sort=expected&order=desc",
        "/api/contacts/1/timeline",
    ],
)
def test_lists_searches_and_sorts_answer_in_under_half_a_second(big: TestClient, url: str) -> None:
    took = median_seconds(big, url)
    assert took < 0.5, f"{url} took {took:.2f}s"


@pytest.mark.parametrize("url", ["/api/pipeline", "/api/dashboard"])
def test_board_and_dashboard_answer_in_under_a_second(big: TestClient, url: str) -> None:
    took = median_seconds(big, url)
    assert took < 1.0, f"{url} took {took:.2f}s"


def test_volume_data_is_the_intents_size(big: TestClient) -> None:
    assert big.get("/api/organizations").json()["total"] == 1000
    assert big.get("/api/contacts").json()["total"] == 2000
    assert big.get("/api/deals").json()["total"] == 1000
