"""The security baseline from the spec."""

from __future__ import annotations

import json
from pathlib import Path

from fastapi.routing import APIRoute
from fastapi.testclient import TestClient

from backend.app.config import ROOT
from backend.app.main import create_app
from backend.app.security import current_user

from .conftest import BASE, make_settings, org

SECURITY_HEADERS = [
    "x-content-type-options",
    "x-frame-options",
    "referrer-policy",
    "cache-control",
    "content-security-policy",
]


def test_health(client: TestClient) -> None:
    r = client.get("/api/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_foreign_host_is_refused(client: TestClient) -> None:
    for host in ("evil.example", "127.0.0.1:9999", "localhost", "192.168.1.20:8000", "attacker.com:8000"):
        r = client.get("/api/health", headers={"host": host})
        assert r.status_code == 400, host
    assert client.get("/api/health", headers={"host": "localhost:8000"}).status_code == 200
    assert client.get("/api/health", headers={"host": "127.0.0.1:8000"}).status_code == 200


def test_foreign_origin_is_refused(client: TestClient) -> None:
    r = client.post("/api/organizations", json={"name": "X"}, headers={"origin": "https://evil.example"})
    assert r.status_code == 403
    assert client.get("/api/organizations", headers={"origin": "http://localhost:5174"}).status_code == 403
    r = client.post("/api/organizations", json={"name": "Y"}, headers={"origin": "http://localhost:5173"})
    assert r.status_code == 201


def test_writes_must_be_json(client: TestClient) -> None:
    o = org(client)
    r = client.post(
        "/api/organizations", content="name=X", headers={"content-type": "application/x-www-form-urlencoded"}
    )
    assert r.status_code == 415
    r = client.post("/api/organizations", content='{"name": "X"}', headers={"content-type": "text/plain"})
    assert r.status_code == 415
    r = client.patch(f"/api/organizations/{o['id']}", content="name=X", headers={"content-type": "multipart/form-data"})
    assert r.status_code == 415
    r = client.delete(f"/api/organizations/{o['id']}", headers={"content-type": "text/plain"})
    assert r.status_code == 415
    assert client.get(f"/api/organizations/{o['id']}").status_code == 200


def test_body_over_one_megabyte_is_refused(client: TestClient) -> None:
    big = json.dumps({"name": "X", "notes": "a" * (1024 * 1024 + 10)})
    r = client.post("/api/organizations", content=big)
    assert r.status_code == 413


def test_unknown_fields_and_bad_values_are_refused_clearly(client: TestClient) -> None:
    r = client.post("/api/organizations", json={"name": "X", "is_admin": True})
    assert r.status_code == 422
    assert r.json()["field"] == "is_admin"
    assert "not allowed" in r.json()["detail"]
    o = org(client)
    r = client.post(
        "/api/deals", json={"name": "D", "organization_id": o["id"], "value_cents": -5, "close_date": "2027-01-01"}
    )
    assert r.status_code == 422
    assert r.json()["field"] == "value_cents"
    r = client.post(
        "/api/deals",
        json={
            "name": "D",
            "organization_id": o["id"],
            "value_cents": 5,
            "probability": 101,
            "close_date": "2027-01-01",
        },
    )
    assert r.status_code == 422 and r.json()["field"] == "probability"
    r = client.get("/api/organizations?sort=secret_column")
    assert r.status_code == 422
    assert "Can't sort by" in r.json()["detail"]
    r = client.get("/api/organizations?page_size=500")
    assert r.status_code == 422


def test_no_cors_headers_even_when_asked(client: TestClient) -> None:
    r = client.options(
        "/api/organizations",
        headers={"origin": "http://localhost:5173", "access-control-request-method": "POST"},
    )
    assert not any(h.startswith("access-control-") for h in r.headers)
    r = client.get("/api/organizations", headers={"origin": "http://localhost:5173"})
    assert not any(h.startswith("access-control-") for h in r.headers)


def test_every_response_has_security_headers(client: TestClient) -> None:
    responses = [
        client.get("/api/health"),
        client.get("/api/nowhere"),
        client.get("/api/health", headers={"host": "evil.example"}),
        client.post("/api/organizations", content="x", headers={"content-type": "text/plain"}),
        client.post("/api/organizations", json={}),
    ]
    for r in responses:
        for h in SECURITY_HEADERS:
            assert h in r.headers, (r.status_code, h)
        assert r.headers["x-frame-options"] == "DENY"
        assert r.headers["x-content-type-options"] == "nosniff"
        assert "frame-ancestors 'none'" in r.headers["content-security-policy"]


def test_server_error_gives_nothing_away(tmp_path: Path) -> None:
    app = create_app(make_settings(tmp_path / "t.db"))

    @app.get("/api/boom")
    def boom() -> None:
        raise RuntimeError("SELECT * FROM secret at /Users/someone/app.py line 42")

    with TestClient(app, base_url=BASE, raise_server_exceptions=False) as c:
        r = c.get("/api/boom")
    assert r.status_code == 500
    body = r.text
    assert "SELECT" not in body and "/Users" not in body and "Traceback" not in body and ".py" not in body
    assert r.json()["detail"].startswith("Something went wrong")
    assert "x-frame-options" in r.headers


def test_websites_must_be_http_or_https(client: TestClient) -> None:
    for bad in (
        "javascript:alert(1)",
        "JaVaScRiPt:alert(1)",
        " javascript:alert(1)",
        "data:text/html,hi",
        "ftp://x.com",
        "vbscript:x",
        "example.com",
    ):
        r = client.post("/api/organizations", json={"name": f"Org {bad}", "website": bad})
        assert r.status_code == 422, bad
        assert r.json()["field"] == "website"
    assert org(client, "Good", website="https://good.example")["website"] == "https://good.example"
    assert org(client, "Also good", website="http://good.example/path")["website"] == "http://good.example/path"


def test_search_text_matches_literally(client: TestClient) -> None:
    org(client, "100% Organic")
    org(client, "Under_score Ltd")
    org(client, "Plain Ltd")
    org(client, "O'Brien & Sons")

    def names(q: str) -> list[str]:
        r = client.get("/api/organizations", params={"q": q})
        assert r.status_code == 200
        return [o["name"] for o in r.json()["items"]]

    assert names("%") == ["100% Organic"]
    assert names("_") == ["Under_score Ltd"]
    assert names("o'brien") == ["O'Brien & Sons"]
    assert names("'; DROP TABLE organizations; --") == []
    assert names('" OR 1=1 --') == []
    assert client.get("/api/organizations").json()["total"] == 4


def test_every_route_depends_on_current_user(tmp_path: Path) -> None:
    app = create_app(make_settings(tmp_path / "t.db", test_mode=True))

    def uses_current_user(dependant) -> bool:
        return any(d.call is current_user or uses_current_user(d) for d in dependant.dependencies)

    def api_routes(routes) -> list[APIRoute]:
        found = []
        for r in routes:
            if isinstance(r, APIRoute):
                found.append(r)
            elif hasattr(r, "original_router"):  # FastAPI 0.165+ keeps included routers nested
                found.extend(api_routes(r.original_router.routes))
            elif hasattr(r, "routes"):
                found.extend(api_routes(r.routes))
        return found

    routes = api_routes(app.routes)
    assert len(routes) > 20
    missing = [r.path for r in routes if not uses_current_user(r.dependant)]
    assert missing == []


def test_dev_command_listens_on_this_computer_only() -> None:
    scripts = json.loads((ROOT / "package.json").read_text())["scripts"]
    dev = " ".join(v for k, v in scripts.items() if k.startswith("dev"))
    assert "--host 127.0.0.1" in dev
    assert "0.0.0.0" not in dev
    vite = (ROOT / "frontend" / "vite.config.ts").read_text()
    assert 'host: "localhost"' in vite or "host: 'localhost'" in vite
