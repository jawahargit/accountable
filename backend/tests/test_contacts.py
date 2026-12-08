from fastapi.testclient import TestClient

from .conftest import contact, deal, org


def test_create_read_update_delete(client: TestClient) -> None:
    o = org(client)
    c = contact(
        client,
        "Jane",
        last_name="Cho",
        email="Jane.Cho@Example.com",
        phone="+1 555",
        job_title="CFO",
        organization_id=o["id"],
    )
    assert c["name"] == "Jane Cho" and c["status"] == "lead" and c["organization_name"] == "Acme Ltd"
    assert c["email"] == "Jane.Cho@example.com"  # the domain is normalised by the email validator
    r = client.patch(f"/api/contacts/{c['id']}", json={"status": "customer", "phone": ""})
    assert r.json()["status"] == "customer" and r.json()["phone"] is None
    assert client.delete(f"/api/contacts/{c['id']}").status_code == 204
    assert client.get(f"/api/contacts/{c['id']}").status_code == 404


def test_search_by_each_column_ignoring_capitals(client: TestClient) -> None:
    o = org(client, "Meridian Health")
    contact(
        client,
        "Priya",
        last_name="Natarajan",
        email="priya@meridian.example",
        phone="555 0101",
        job_title="Practice Manager",
        organization_id=o["id"],
    )
    contact(client, "Tom", last_name="Brennan")
    for q in ("PRIYA", "natarajan", "priya natarajan", "meridian.example", "0101", "practice", "meridian health"):
        names = [c["name"] for c in client.get("/api/contacts", params={"q": q}).json()["items"]]
        assert names == ["Priya Natarajan"], q


def test_each_column_sorts_both_ways(client: TestClient) -> None:
    a, b = org(client, "Alpha"), org(client, "Bravo")
    contact(client, "anna", email="z@x.example", phone="1", job_title="Z", organization_id=b["id"], status="qualified")
    contact(client, "Ben", email="a@x.example", phone="2", job_title="A", organization_id=a["id"], status="customer")
    for sort in ("name", "organization", "job_title", "email", "phone", "status"):
        asc = [c["first_name"] for c in client.get("/api/contacts", params={"sort": sort}).json()["items"]]
        desc = [
            c["first_name"] for c in client.get("/api/contacts", params={"sort": sort, "order": "desc"}).json()["items"]
        ]
        assert asc == list(reversed(desc)), sort
    assert [c["first_name"] for c in client.get("/api/contacts").json()["items"]] == ["anna", "Ben"]
    assert client.get("/api/contacts", params={"sort": "password"}).status_code == 422


def test_paging(client: TestClient) -> None:
    for i in range(27):
        contact(client, f"P{i:02d}")
    page = client.get("/api/contacts", params={"page": 2}).json()
    assert page["total"] == 27 and len(page["items"]) == 2
    assert client.get("/api/contacts", params={"page_size": 100}).json()["page_size"] == 100


def test_filter_by_status(client: TestClient) -> None:
    contact(client, "Lead1")
    contact(client, "Qual1", status="qualified")
    contact(client, "Cust1", status="customer")
    contact(client, "Cust2", status="customer")
    for status, expected in (("lead", 1), ("qualified", 1), ("customer", 2)):
        items = client.get("/api/contacts", params={"status": status}).json()["items"]
        assert len(items) == expected and {c["status"] for c in items} == {status}
    assert client.get("/api/contacts", params={"status": "vip"}).status_code == 422
    assert client.get("/api/contacts", params={"status": "customer", "q": "cust2"}).json()["total"] == 1


def test_field_rules(client: TestClient) -> None:
    r = client.post("/api/contacts", json={"first_name": ""})
    assert r.status_code == 422 and r.json()["field"] == "first_name"
    r = client.post("/api/contacts", json={"first_name": "A", "email": "not-an-email"})
    assert r.status_code == 422 and r.json()["field"] == "email"
    assert "valid email" in r.json()["detail"]
    r = client.post("/api/contacts", json={"first_name": "A", "status": "boss"})
    assert r.status_code == 422 and r.json()["field"] == "status"
    r = client.post("/api/contacts", json={"first_name": "A", "organization_id": 999})
    assert r.status_code == 422 and r.json()["field"] == "organization_id"
    # Email is optional, and two contacts may both have none
    contact(client, "No", email="")
    contact(client, "Email")


def test_duplicate_email_refused_ignoring_capitals_and_spaces(client: TestClient) -> None:
    contact(client, "Jane", last_name="Cho", email="jane@acme.example")
    r = client.post("/api/contacts", json={"first_name": "J", "email": "  JANE@ACME.example "})
    assert r.status_code == 409
    assert r.json() == {"detail": "Another contact already has this email: Jane Cho.", "field": "email"}
    other = contact(client, "Other", email="other@acme.example")
    r = client.patch(f"/api/contacts/{other['id']}", json={"email": "Jane@Acme.example"})
    assert r.status_code == 409 and r.json()["field"] == "email"


def test_moving_a_contact_to_another_organization_clears_it_from_old_deals(client: TestClient) -> None:
    a, b = org(client, "A"), org(client, "B")
    c = contact(client, "Jane", organization_id=a["id"])
    d = deal(client, a["id"], main_contact_id=c["id"])
    client.patch(f"/api/contacts/{c['id']}", json={"organization_id": b["id"]})
    assert client.get(f"/api/deals/{d['id']}").json()["main_contact_id"] is None
