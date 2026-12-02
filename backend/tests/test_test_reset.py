import json
import sqlite3
import threading
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select

from backend.app import db
from backend.app.config import DEFAULT_DB, ROOT, Settings
from backend.app.db import deals
from backend.app.main import create_app
from backend.app.seed import reset

from .conftest import BASE, JSON, NOW, TODAY, make_settings


def test_reset_endpoint_exists_only_in_test_mode(tmp_path: Path) -> None:
    with TestClient(create_app(make_settings(tmp_path / "a.db")), base_url=BASE, headers=JSON) as c:
        assert c.post("/api/test/reset", json={}).status_code == 404
    with TestClient(create_app(make_settings(tmp_path / "b.db", test_mode=True)), base_url=BASE, headers=JSON) as c:
        c.delete(f"/api/deals/{c.get('/api/deals').json()['items'][0]['id']}")
        assert c.get("/api/deals").json()["total"] == 59
        assert c.post("/api/test/reset", json={}).status_code == 200
        assert c.get("/api/deals").json()["total"] == 60


def test_the_app_refuses_to_start_in_test_mode_on_the_real_database() -> None:
    with pytest.raises(RuntimeError, match="real database"):
        create_app(Settings(db_path=DEFAULT_DB, test_mode=True))
    with pytest.raises(RuntimeError):
        create_app(Settings(db_path=ROOT / "data" / ".." / "data" / "accountable.db", test_mode=True))


def test_startup_seeds_a_database_file_that_exists_but_has_no_tables(tmp_path: Path) -> None:
    path = tmp_path / "empty.db"
    sqlite3.connect(path).close()  # an empty file, as a crash might leave
    assert path.exists() and path.stat().st_size == 0
    with TestClient(create_app(make_settings(path)), base_url=BASE, headers=JSON) as c:
        assert c.get("/api/organizations").json()["total"] == 25


def test_startup_keeps_existing_data(tmp_path: Path) -> None:
    path = tmp_path / "keep.db"
    with TestClient(create_app(make_settings(path)), base_url=BASE, headers=JSON) as c:
        c.post("/api/organizations", json={"name": "Survives restart"})
    with TestClient(create_app(make_settings(path)), base_url=BASE, headers=JSON) as c:
        assert c.get("/api/organizations", params={"q": "survives"}).json()["total"] == 1


def test_seed_reset_works_while_another_connection_has_the_database_open(tmp_path: Path) -> None:
    path = tmp_path / "busy.db"
    engine = db.make_engine(path)
    reset(engine, TODAY, NOW)
    other = sqlite3.connect(path)  # like the running app holding the file open
    other.execute("select count(*) from deals").fetchone()
    with engine.begin() as conn:
        conn.execute(deals.delete())
    done = threading.Event()

    def run() -> None:
        reset(engine, TODAY, NOW)
        done.set()

    t = threading.Thread(target=run)
    t.start()
    t.join(30)
    assert done.is_set()
    assert other.execute("select count(*) from deals").fetchone()[0] == 60
    with engine.connect() as conn:
        assert conn.execute(select(func.count()).select_from(deals)).scalar_one() == 60
    other.close()
    engine.dispose()


def test_npm_seed_command_resets_in_place() -> None:
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    assert scripts["seed"] == "uv run python -m backend.app.seed --reset"
