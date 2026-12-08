from fastapi.testclient import TestClient

from .conftest import deal, org


def test_create_read_update_delete(client: TestClient) -> None:
    o = org(client, "Acme Ltd", website="https://acme.example", industry="Software", notes="Big customer")
    assert o["name"] == "Acme Ltd" and o["industry"] == "Software" and o["contact_count"] == 0
    assert client.get(f"/api/organizations/{o['id']}").json()["notes"] == "Big customer"
    r = client.patch(f"/api/organizations/{o['id']}", json={"name": "Acme Limited", "industry": None})
    assert r.status_code == 200
    assert r.json()["name"] == "Acme Limited" and r.json()["industry"] is None
    assert r.json()["website"] == "https://acme.example"  # untouched
    assert client.delete(f"/api/organizations/{o['id']}").status_code == 204
    assert client.get(f"/api/organizations/{o['id']}").status_code == 404


def test_search_by_each_column_ignoring_capitals(client: TestClient) -> None:
    org(client, "Harbor Logistics", industry="Logistics", website="https://harbor.example", notes="Prefers calls")
    org(client, "Pinecrest Dental", industry="Healthcare")
    for q in ("HARBOR", "logistics", "harbor.example", "prefers CALLS"):
        names = [o["name"] for o in client.get("/api/organizations", params={"q": q}).json()["items"]]
        assert names == ["Harbor Logistics"], q


def test_each_column_sorts_both_ways(client: TestClient) -> None:
    a = org(client, "alpha", industry="Software", website="https://b.example")
    b = org(client, "Bravo", industry="Retail", website="https://a.example")
    deal(client, b["id"], value_cents=500)
    for sort in ("name", "industry", "website", "contacts", "open_deals", "open_value", "created_at"):
        asc = [o["id"] for o in client.get("/api/organizations", params={"sort": sort, "order": "asc"}).json()["items"]]
        desc = [
            o["id"] for o in client.get("/api/organizations", params={"sort": sort, "order": "desc"}).json()["items"]
        ]
        assert sorted(asc) == sorted(desc) == sorted([a["id"], b["id"]])
        if sort not in ("contacts", "created_at"):
            assert asc == list(reversed(desc)), sort
    names = [o["name"] for o in client.get("/api/organizations", params={"sort": "name"}).json()["items"]]
    assert names == ["alpha", "Bravo"]  # capitals ignored
    r = client.get("/api/organizations", params={"sort": "name; drop table"})
    assert r.status_code == 422


def test_paging_returns_25_rows_and_the_total(client: TestClient) -> None:
    for i in range(30):
        org(client, f"Org {i:02d}")
    first = client.get("/api/organizations").json()
    assert len(first["items"]) == 25 and first["total"] == 30 and first["page"] == 1
    second = client.get("/api/organizations", params={"page": 2}).json()
    assert len(second["items"]) == 5 and second["items"][0]["name"] == "Org 25"


def test_required_fields_and_rules_have_clear_messages(client: TestClient) -> None:
    r = client.post("/api/organizations", json={"name": "   "})
    assert r.status_code == 422 and r.json()["field"] == "name"
    r = client.post("/api/organizations", json={})
    assert r.status_code == 422 and r.json()["detail"] == "Name: This field is required."
    r = client.post("/api/organizations", json={"name": "x" * 201})
    assert r.status_code == 422 and "200 characters" in r.json()["detail"]
    r = client.post("/api/organizations", json={"name": "X", "industry": "Space mining"})
    assert r.status_code == 422 and r.json()["field"] == "industry"
    r = client.post("/api/organizations", json={"name": "X", "notes": "n" * 5001})
    assert r.status_code == 422 and r.json()["field"] == "notes"
    o = org(client)
    r = client.patch(f"/api/organizations/{o['id']}", json={"name": None})
    assert r.status_code == 422


def test_duplicate_names_are_refused_ignoring_capitals_and_spaces(client: TestClient) -> None:
    org(client, "Acme Ltd")
    r = client.post("/api/organizations", json={"name": "  acme LTD "})
    assert r.status_code == 409
    assert r.json() == {"detail": "Another organization already has this name: Acme Ltd.", "field": "name"}
    other = org(client, "Globex")
    r = client.patch(f"/api/organizations/{other['id']}", json={"name": "ACME ltd"})
    assert r.status_code == 409
    # Renaming to its own name in other capitals is fine
    assert client.patch(f"/api/organizations/{other['id']}", json={"name": "GLOBEX"}).status_code == 200


def test_counts_and_open_value(client: TestClient) -> None:
    o = org(client)
    client.post("/api/contacts", json={"first_name": "A", "organization_id": o["id"]})
    deal(client, o["id"], value_cents=1000)
    deal(client, o["id"], value_cents=2000, stage="won")
    got = client.get(f"/api/organizations/{o['id']}").json()
    assert got["contact_count"] == 1 and got["deal_count"] == 2 and got["open_deal_count"] == 1
    assert got["open_value_cents"] == 1000


def test_options_list_every_organization_by_name(client: TestClient) -> None:
    for name in ("b", "A", "c"):
        org(client, name)
    assert [o["name"] for o in client.get("/api/organizations/options").json()] == ["A", "b", "c"]
