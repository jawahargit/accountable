from datetime import timedelta

from fastapi.testclient import TestClient

from .conftest import TODAY, deal, org


def column(client: TestClient, stage: str) -> dict:
    return next(c for c in client.get("/api/pipeline").json()["columns"] if c["stage"] == stage)


def ids(client: TestClient, stage: str) -> list[int]:
    return [c["id"] for c in column(client, stage)["cards"]]


def test_columns_in_stage_order_with_cards_in_position_order(client: TestClient) -> None:
    o = org(client)
    a, b, c = (deal(client, o["id"], name=n) for n in "abc")
    board = client.get("/api/pipeline").json()
    assert [col["stage"] for col in board["columns"]] == ["new", "qualified", "proposal", "negotiation", "won", "lost"]
    assert [col["name"] for col in board["columns"]][3] == "Negotiation"
    assert ids(client, "new") == [a["id"], b["id"], c["id"]]


def test_figures_match_the_cards(client: TestClient) -> None:
    o = org(client)
    deal(client, o["id"], value_cents=1_000_000)
    deal(client, o["id"], value_cents=333)
    deal(client, o["id"], value_cents=5_000_000, stage="proposal")
    deal(client, o["id"], value_cents=7_000_000, stage="won")
    board = client.get("/api/pipeline").json()
    new = board["columns"][0]
    assert new["count"] == 2 and new["total_cents"] == 1_000_333 and new["expected_cents"] == 100_000 + 33
    assert board["columns"][2]["expected_cents"] == 2_000_000
    assert board["columns"][4]["total_cents"] == 7_000_000 and board["columns"][4]["expected_cents"] == 0
    assert board["open_deals"] == 3
    assert board["open_value_cents"] == 6_000_333
    assert board["open_expected_cents"] == 2_100_033
    assert client.get("/api/summary").json() == {
        "open_deals": 3,
        "open_value_cents": 6_000_333,
        "open_expected_cents": 2_100_033,
    }


def test_won_and_lost_hold_only_the_last_90_days(client: TestClient) -> None:
    o = org(client)
    recent = deal(client, o["id"], stage="won", close_date=(TODAY - timedelta(days=90)).isoformat())
    deal(client, o["id"], stage="won", close_date=(TODAY - timedelta(days=91)).isoformat())
    deal(client, o["id"], stage="lost", close_date=(TODAY - timedelta(days=200)).isoformat())
    old_open = deal(client, o["id"], close_date=(TODAY - timedelta(days=300)).isoformat())
    assert ids(client, "won") == [recent["id"]]
    assert ids(client, "lost") == []
    assert ids(client, "new") == [old_open["id"]]  # open deals always show, however late


def test_a_move_lands_exactly_between_its_neighbours_and_stays(client: TestClient) -> None:
    o = org(client)
    n1, n2 = deal(client, o["id"], name="n1"), deal(client, o["id"], name="n2")
    q1, q2, q3 = (deal(client, o["id"], name=f"q{i}", stage="qualified") for i in range(3))
    # Middle of another column
    r = client.post(
        f"/api/deals/{n1['id']}/move", json={"stage": "qualified", "above_id": q1["id"], "below_id": q2["id"]}
    )
    assert r.status_code == 200 and r.json()["stage"] == "qualified" and r.json()["probability"] == 20
    assert ids(client, "qualified") == [q1["id"], n1["id"], q2["id"], q3["id"]]
    # Top and bottom of a column
    client.post(f"/api/deals/{q3['id']}/move", json={"stage": "qualified", "below_id": q1["id"]})
    assert ids(client, "qualified") == [q3["id"], q1["id"], n1["id"], q2["id"]]
    client.post(f"/api/deals/{q3['id']}/move", json={"stage": "qualified", "above_id": q2["id"]})
    assert ids(client, "qualified") == [q1["id"], n1["id"], q2["id"], q3["id"]]
    # Into an empty column
    client.post(f"/api/deals/{n2['id']}/move", json={"stage": "negotiation"})
    assert ids(client, "negotiation") == [n2["id"]]
    assert ids(client, "new") == []
    # Still there on the next read
    assert ids(client, "qualified") == [q1["id"], n1["id"], q2["id"], q3["id"]]


def test_many_moves_into_the_same_gap_renumber_the_column(client: TestClient) -> None:
    o = org(client)
    top, bottom = deal(client, o["id"], name="top"), deal(client, o["id"], name="bottom")
    movers = [deal(client, o["id"], name=f"m{i}", stage="qualified") for i in range(60)]
    for m in movers:  # each one goes straight under "top", halving the gap every time
        r = client.post(
            f"/api/deals/{m['id']}/move",
            json={"stage": "new", "above_id": top["id"], "below_id": ids(client, "new")[1]},
        )
        assert r.status_code == 200
    order = ids(client, "new")
    assert order[0] == top["id"] and order[-1] == bottom["id"]
    assert order[1:-1] == [m["id"] for m in reversed(movers)]


def test_bad_neighbours_are_refused(client: TestClient) -> None:
    o = org(client)
    a, b = deal(client, o["id"]), deal(client, o["id"], stage="proposal")
    r = client.post(f"/api/deals/{a['id']}/move", json={"stage": "new", "above_id": b["id"]})
    assert r.status_code == 422
    r = client.post(f"/api/deals/{a['id']}/move", json={"stage": "new", "above_id": a["id"]})
    assert r.status_code == 422
    assert client.post("/api/deals/999/move", json={"stage": "new"}).status_code == 404


def test_a_new_deal_goes_to_the_foot_of_its_column(client: TestClient) -> None:
    o = org(client)
    first = deal(client, o["id"], stage="proposal")
    second = deal(client, o["id"], stage="proposal")
    client.post(f"/api/deals/{second['id']}/move", json={"stage": "proposal", "below_id": first["id"]})
    third = deal(client, o["id"], stage="proposal")
    assert third["stage"] == "proposal" and third["probability"] == 40
    assert ids(client, "proposal") == [second["id"], first["id"], third["id"]]


def test_a_stage_change_by_patch_goes_to_the_foot_of_the_new_column(client: TestClient) -> None:
    o = org(client)
    q = deal(client, o["id"], stage="qualified")
    n = deal(client, o["id"])
    client.patch(f"/api/deals/{n['id']}", json={"stage": "qualified"})
    assert ids(client, "qualified") == [q["id"], n["id"]]
