from fastapi.testclient import TestClient

from .conftest import NOW, activity, contact, deal, org


def test_activities_relate_to_exactly_one_contact_or_deal(client: TestClient) -> None:
    o = org(client)
    c = contact(client, "Jane", organization_id=o["id"])
    d = deal(client, o["id"])
    assert activity(client, contact_id=c["id"])["contact_name"] == "Jane"
    a = activity(client, deal_id=d["id"], type="call")
    assert a["deal_name"] == "Big deal" and a["organization_name"] == "Acme Ltd"
    for body in ({}, {"contact_id": c["id"], "deal_id": d["id"]}):
        r = client.post("/api/activities", json={"type": "note", "description": "x", **body})
        assert r.status_code == 422 and "exactly one" in r.json()["detail"]
    r = client.post("/api/activities", json={"type": "note", "description": "x", "contact_id": 999})
    assert r.status_code == 422
    r = client.post("/api/activities", json={"type": "lunch", "description": "x", "contact_id": c["id"]})
    assert r.status_code == 422 and r.json()["field"] == "type"
    r = client.post("/api/activities", json={"type": "note", "description": "  ", "contact_id": c["id"]})
    assert r.status_code == 422 and r.json()["field"] == "description"


def test_when_defaults_to_now(client: TestClient) -> None:
    c = contact(client)
    a = activity(client, contact_id=c["id"])
    assert a["occurred_at"] == NOW.isoformat()
    b = activity(client, contact_id=c["id"], occurred_at="2026-11-03T15:00:00")
    assert b["occurred_at"] == "2026-11-03T15:00:00"


def test_edit_mark_done_and_delete(client: TestClient) -> None:
    c = contact(client)
    a = activity(client, contact_id=c["id"], follow_up_date="2026-12-01")
    assert a["follow_up_state"] == "overdue" and a["done"] is False
    r = client.patch(f"/api/activities/{a['id']}", json={"description": "Called back", "type": "call"})
    assert r.json()["description"] == "Called back" and r.json()["type"] == "call"
    r = client.patch(f"/api/activities/{a['id']}", json={"done": True})
    assert r.json()["done"] is True and r.json()["follow_up_state"] is None
    r = client.patch(f"/api/activities/{a['id']}", json={"contact_id": 5})
    assert r.status_code == 422  # can't move to another record
    assert client.delete(f"/api/activities/{a['id']}").status_code == 204
    assert client.patch(f"/api/activities/{a['id']}", json={"done": True}).status_code == 404


def test_done_only_applies_with_a_follow_up_date(client: TestClient) -> None:
    c = contact(client)
    a = activity(client, contact_id=c["id"], done=True)
    assert a["done"] is False
    b = activity(client, contact_id=c["id"], follow_up_date="2026-12-10", done=True)
    r = client.patch(f"/api/activities/{b['id']}", json={"follow_up_date": None})
    assert r.json()["done"] is False


def test_a_contacts_timeline_includes_its_deals_newest_first(client: TestClient) -> None:
    o = org(client)
    jane = contact(client, "Jane", organization_id=o["id"])
    other = contact(client, "Other", organization_id=o["id"])
    d = deal(client, o["id"], main_contact_id=jane["id"], name="Jane's deal")
    not_hers = deal(client, o["id"], main_contact_id=other["id"])
    activity(client, contact_id=jane["id"], description="old", occurred_at="2026-10-01T09:00:00")
    activity(client, deal_id=d["id"], description="on deal", occurred_at="2026-11-01T09:00:00")
    activity(client, contact_id=jane["id"], description="newest", occurred_at="2026-11-30T09:00:00")
    activity(client, deal_id=not_hers["id"], description="not hers")
    activity(client, contact_id=other["id"], description="also not hers")
    timeline = client.get(f"/api/contacts/{jane['id']}/timeline").json()
    assert [a["description"] for a in timeline] == ["newest", "on deal", "old"]
    assert timeline[1]["deal_name"] == "Jane's deal"


def test_a_deals_timeline_lists_activities_and_stage_changes_newest_first(client: TestClient) -> None:
    d = deal(client, org(client)["id"])
    activity(client, deal_id=d["id"], description="before", occurred_at="2026-11-01T09:00:00")
    client.patch(f"/api/deals/{d['id']}", json={"stage": "proposal"})  # happens NOW
    timeline = client.get(f"/api/deals/{d['id']}/timeline").json()
    assert [a["description"] for a in timeline] == ["Moved from New to Proposal", "before"]
    assert timeline[0]["type"] == "stage_change"
    assert client.get("/api/deals/999/timeline").status_code == 404
