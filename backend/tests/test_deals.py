from fastapi.testclient import TestClient

from .conftest import TODAY, contact, deal, org


def test_create_read_update_delete(client: TestClient) -> None:
    o = org(client)
    d = deal(client, o["id"], name="Data warehouse", value_cents=9_200_000, stage="proposal", close_date="2026-12-18")
    assert d["probability"] == 40 and d["expected_cents"] == 3_680_000 and d["organization_name"] == "Acme Ltd"
    assert d["late"] is False
    r = client.patch(f"/api/deals/{d['id']}", json={"name": "Data lake", "value_cents": 100})
    assert r.json()["name"] == "Data lake" and r.json()["value_cents"] == 100 and r.json()["stage"] == "proposal"
    assert client.delete(f"/api/deals/{d['id']}").status_code == 204
    assert client.get(f"/api/deals/{d['id']}").status_code == 404


def test_late_flag(client: TestClient) -> None:
    o = org(client)
    late = deal(client, o["id"], close_date="2026-11-20")
    on_time = deal(client, o["id"], close_date=TODAY.isoformat())
    won = deal(client, o["id"], close_date="2026-11-20", stage="won")
    assert late["late"] and not on_time["late"] and not won["late"]


def test_search_by_each_column(client: TestClient) -> None:
    o = org(client, "Atlas Financial")
    c = contact(client, "Dana", last_name="Whitfield", organization_id=o["id"])
    deal(client, o["id"], name="Data warehouse", main_contact_id=c["id"])
    deal(client, org(client, "Other")["id"], name="Something else")
    for q in ("WAREHOUSE", "atlas", "whitfield", "dana whitfield"):
        assert [d["name"] for d in client.get("/api/deals", params={"q": q}).json()["items"]] == ["Data warehouse"], q


def test_each_column_sorts_both_ways(client: TestClient) -> None:
    a, b = org(client, "A org"), org(client, "B org")
    ca, cb = contact(client, "Ann", organization_id=a["id"]), contact(client, "Bob", organization_id=b["id"])
    deal(client, a["id"], name="alpha", main_contact_id=ca["id"], stage="new", value_cents=100, close_date="2027-01-01")
    deal(
        client,
        b["id"],
        name="Beta",
        main_contact_id=cb["id"],
        stage="negotiation",
        value_cents=900,
        close_date="2027-02-01",
    )
    for sort in ("name", "organization", "main_contact", "stage", "value", "probability", "expected", "close_date"):
        asc = [d["name"] for d in client.get("/api/deals", params={"sort": sort}).json()["items"]]
        desc = [d["name"] for d in client.get("/api/deals", params={"sort": sort, "order": "desc"}).json()["items"]]
        assert asc == ["alpha", "Beta"] and desc == ["Beta", "alpha"], sort
    assert [d["name"] for d in client.get("/api/deals").json()["items"]] == ["alpha", "Beta"]  # by close date
    assert client.get("/api/deals", params={"sort": "secret"}).status_code == 422


def test_paging(client: TestClient) -> None:
    o = org(client)
    for i in range(26):
        deal(client, o["id"], name=f"D{i}")
    page = client.get("/api/deals", params={"page": 2}).json()
    assert page["total"] == 26 and len(page["items"]) == 1


def test_field_rules(client: TestClient) -> None:
    o = org(client)
    base = {"name": "D", "organization_id": o["id"], "value_cents": 100, "close_date": "2027-01-01"}
    for field, bad in (
        ("name", ""),
        ("value_cents", -1),
        ("probability", -1),
        ("probability", 101),
        ("close_date", "soon"),
        ("stage", "maybe"),
    ):
        r = client.post("/api/deals", json={**base, field: bad})
        assert r.status_code == 422 and r.json()["field"] == field, (field, r.json())
    r = client.post("/api/deals", json={k: v for k, v in base.items() if k != "close_date"})
    assert r.status_code == 422 and r.json()["field"] == "close_date"
    r = client.post("/api/deals", json={**base, "value_cents": 10.5})
    assert r.status_code == 422


def test_a_deal_needs_an_organization(client: TestClient) -> None:
    r = client.post("/api/deals", json={"name": "D", "value_cents": 1, "close_date": "2027-01-01"})
    assert r.status_code == 422 and r.json()["field"] == "organization_id"
    r = client.post(
        "/api/deals", json={"name": "D", "organization_id": 999, "value_cents": 1, "close_date": "2027-01-01"}
    )
    assert r.status_code == 422 and r.json()["field"] == "organization_id"
    d = deal(client, org(client)["id"])
    assert client.patch(f"/api/deals/{d['id']}", json={"organization_id": None}).status_code == 422


def test_main_contact_must_belong_to_the_organization(client: TestClient) -> None:
    acme, globex = org(client, "Acme"), org(client, "Globex")
    jane = contact(client, "Jane", organization_id=acme["id"])
    hank = contact(client, "Hank", organization_id=globex["id"])
    r = client.post(
        "/api/deals",
        json={
            "name": "D",
            "organization_id": acme["id"],
            "main_contact_id": hank["id"],
            "value_cents": 1,
            "close_date": "2027-01-01",
        },
    )
    assert r.status_code == 422 and r.json()["field"] == "main_contact_id"
    assert "doesn't belong" in r.json()["detail"]
    d = deal(client, acme["id"], main_contact_id=jane["id"])
    assert d["main_contact_name"] == "Jane"
    r = client.patch(f"/api/deals/{d['id']}", json={"main_contact_id": hank["id"]})
    assert r.status_code == 422


def test_changing_the_organization_clears_the_main_contact(client: TestClient) -> None:
    acme, globex = org(client, "Acme"), org(client, "Globex")
    jane = contact(client, "Jane", organization_id=acme["id"])
    hank = contact(client, "Hank", organization_id=globex["id"])
    d = deal(client, acme["id"], main_contact_id=jane["id"])
    r = client.patch(f"/api/deals/{d['id']}", json={"organization_id": globex["id"]})
    assert r.status_code == 200 and r.json()["main_contact_id"] is None
    r = client.patch(f"/api/deals/{d['id']}", json={"organization_id": acme["id"], "main_contact_id": jane["id"]})
    assert r.json()["main_contact_id"] == jane["id"]
    r = client.patch(f"/api/deals/{d['id']}", json={"organization_id": globex["id"], "main_contact_id": hank["id"]})
    assert r.json()["main_contact_id"] == hank["id"]


def test_filters_by_organization_main_contact_and_stage(client: TestClient) -> None:
    a, b = org(client, "A"), org(client, "B")
    c = contact(client, "C", organization_id=a["id"])
    deal(client, a["id"], main_contact_id=c["id"])
    deal(client, a["id"], stage="won")
    deal(client, b["id"])
    assert client.get("/api/deals", params={"organization_id": a["id"]}).json()["total"] == 2
    assert client.get("/api/deals", params={"main_contact_id": c["id"]}).json()["total"] == 1
    assert client.get("/api/deals", params={"stage": "won"}).json()["total"] == 1


def test_a_closed_deal_cant_have_a_future_close_date(client: TestClient) -> None:
    o = org(client)
    base = {"name": "Signed", "organization_id": o["id"], "value_cents": 100, "close_date": "2026-12-03"}
    for stage in ("won", "lost"):
        r = client.post("/api/deals", json={**base, "stage": stage})
        assert r.status_code == 422 and r.json()["field"] == "close_date", r.json()
    won = deal(client, o["id"], stage="won", close_date=TODAY.isoformat())
    r = client.patch(f"/api/deals/{won['id']}", json={"close_date": "2026-12-03"})
    assert r.status_code == 422 and r.json()["field"] == "close_date"
    assert client.patch(f"/api/deals/{won['id']}", json={"close_date": "2026-11-20"}).status_code == 200
    # Open deals still take an expected date ahead.
    assert deal(client, o["id"], close_date="2027-03-01")["close_date"] == "2027-03-01"


def test_a_deal_added_as_won_counts_on_the_dashboard(client: TestClient) -> None:
    o = org(client)
    deal(client, o["id"], stage="won", value_cents=500_000, close_date=TODAY.isoformat())
    dash = client.get("/api/dashboard").json()
    assert dash["revenue_won_cents"] == 500_000 and dash["deals_won"] == 1
