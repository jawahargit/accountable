from fastapi.testclient import TestClient

from .conftest import TODAY, deal, org


def entries(client: TestClient, deal_id: int) -> list[dict]:
    return [a for a in client.get(f"/api/deals/{deal_id}/timeline").json() if a["type"] == "stage_change"]


def test_a_stage_change_sets_the_usual_probability_replacing_a_hand_set_one(client: TestClient) -> None:
    d = deal(client, org(client)["id"], probability=35)
    assert d["probability"] == 35  # set by hand on create
    r = client.patch(f"/api/deals/{d['id']}", json={"stage": "proposal"})
    assert r.json()["probability"] == 40
    r = client.post(f"/api/deals/{d['id']}/move", json={"stage": "negotiation"})
    assert r.json()["probability"] == 60


def test_changing_the_probability_by_hand_keeps_the_stage(client: TestClient) -> None:
    d = deal(client, org(client)["id"], stage="qualified")
    r = client.patch(f"/api/deals/{d['id']}", json={"probability": 55})
    assert r.json()["stage"] == "qualified" and r.json()["probability"] == 55
    assert entries(client, d["id"]) == []


def test_moving_to_won_or_lost_sets_today_and_100_or_0(client: TestClient) -> None:
    o = org(client)
    won = deal(client, o["id"], close_date="2027-03-01")
    lost = deal(client, o["id"], close_date="2027-03-01")
    r = client.patch(f"/api/deals/{won['id']}", json={"stage": "won"})
    assert r.json()["close_date"] == TODAY.isoformat() and r.json()["probability"] == 100
    assert r.json()["expected_cents"] == 0
    r = client.post(f"/api/deals/{lost['id']}/move", json={"stage": "lost"})
    assert r.json()["close_date"] == TODAY.isoformat() and r.json()["probability"] == 0
    # The close date can be corrected afterwards
    r = client.patch(f"/api/deals/{won['id']}", json={"close_date": "2026-11-30"})
    assert r.status_code == 200 and r.json()["close_date"] == "2026-11-30"


def test_won_and_lost_are_final_but_can_be_reordered(client: TestClient) -> None:
    o = org(client)
    a = deal(client, o["id"], stage="won")
    b = deal(client, o["id"], stage="won")
    lost = deal(client, o["id"], stage="lost")
    for body in ({"stage": "negotiation"}, {"stage": "lost"}):
        r = client.patch(f"/api/deals/{a['id']}", json=body)
        assert r.status_code == 409 and "final" in r.json()["detail"]
        r = client.post(f"/api/deals/{a['id']}/move", json=body)
        assert r.status_code == 409
    assert client.patch(f"/api/deals/{lost['id']}", json={"stage": "won"}).status_code == 409
    assert client.patch(f"/api/deals/{a['id']}", json={"probability": 50}).status_code == 409
    # Same stage, and other fields, are fine
    assert (
        client.patch(f"/api/deals/{a['id']}", json={"stage": "won", "probability": 100, "value_cents": 5}).status_code
        == 200
    )
    r = client.post(f"/api/deals/{a['id']}/move", json={"stage": "won", "above_id": b["id"]})
    assert r.status_code == 200
    board = client.get("/api/pipeline").json()
    won_ids = [c["id"] for c in board["columns"][4]["cards"]]
    assert won_ids == [b["id"], a["id"]]


def test_each_stage_change_adds_one_entry_that_cant_be_edited_or_deleted(client: TestClient) -> None:
    d = deal(client, org(client)["id"])
    client.patch(f"/api/deals/{d['id']}", json={"stage": "proposal"})
    client.post(f"/api/deals/{d['id']}/move", json={"stage": "negotiation"})
    client.patch(f"/api/deals/{d['id']}", json={"stage": "negotiation"})  # no change, no entry
    client.patch(f"/api/deals/{d['id']}", json={"stage": "won"})
    texts = [e["description"] for e in entries(client, d["id"])]
    assert texts == [
        "Moved from Negotiation to Won",
        "Moved from Proposal to Negotiation",
        "Moved from New to Proposal",
    ]
    entry = entries(client, d["id"])[0]
    r = client.patch(f"/api/activities/{entry['id']}", json={"description": "Changed"})
    assert r.status_code == 409 and "history" in r.json()["detail"]
    assert client.delete(f"/api/activities/{entry['id']}").status_code == 409
    r = client.post("/api/activities", json={"type": "stage_change", "deal_id": d["id"], "description": "Fake"})
    assert r.status_code == 422
