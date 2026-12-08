from fastapi.testclient import TestClient

from .conftest import activity, contact, deal, org


def build(client: TestClient) -> dict:
    o = org(client)
    ids = {
        "won_jan": deal(client, o["id"], stage="won", value_cents=100_000, close_date="2026-01-15"),
        "won_dec": deal(client, o["id"], stage="won", value_cents=50_000, close_date="2026-12-01"),
        "won_old": deal(client, o["id"], stage="won", value_cents=999_999, close_date="2025-12-15"),
        "lost": deal(client, o["id"], stage="lost", value_cents=70_000, close_date="2026-06-01"),
        "new": deal(client, o["id"], stage="new", value_cents=1_000_000, close_date="2027-01-10"),
        "proposal": deal(client, o["id"], stage="proposal", value_cents=500_000, close_date="2027-01-10"),
        "late": deal(client, o["id"], stage="negotiation", value_cents=200_000, close_date="2026-11-01"),
    }
    return {k: v["id"] for k, v in ids.items()}


def test_every_figure_is_exact(client: TestClient) -> None:
    build(client)
    d = client.get("/api/dashboard").json()
    assert d["today"] == "2026-12-02"
    assert d["revenue_won_cents"] == 150_000
    assert d["deals_won"] == 2 and d["deals_lost"] == 1 and d["win_rate"] == 67
    assert d["open_deals"] == 3 and d["open_value_cents"] == 1_700_000
    assert d["open_expected_cents"] == 100_000 + 200_000 + 120_000
    assert d["late_deals"] == 1
    months = d["months"]
    assert [m["month"] for m in months] == [f"2026-{m:02d}" for m in range(1, 13)]
    assert months[0] == {"month": "2026-01", "revenue_cents": 100_000, "deals_won": 1, "current": False}
    assert months[11] == {"month": "2026-12", "revenue_cents": 50_000, "deals_won": 1, "current": True}
    assert sum(m["deals_won"] for m in months) == 2
    assert d["funnel"] == [
        {"stage": "new", "name": "New", "count": 1, "value_cents": 1_000_000, "expected_cents": 100_000},
        {"stage": "qualified", "name": "Qualified", "count": 0, "value_cents": 0, "expected_cents": 0},
        {"stage": "proposal", "name": "Proposal", "count": 1, "value_cents": 500_000, "expected_cents": 200_000},
        {"stage": "negotiation", "name": "Negotiation", "count": 1, "value_cents": 200_000, "expected_cents": 120_000},
    ]


def test_follow_ups_overdue_oldest_first_then_upcoming_soonest_first(client: TestClient) -> None:
    c = contact(client)
    for date, desc in (
        ("2026-12-10", "up2"),
        ("2026-11-30", "od2"),
        ("2026-12-20", "too far"),
        ("2026-12-02", "up1"),
        ("2026-11-25", "od1"),
    ):
        activity(client, contact_id=c["id"], follow_up_date=date, description=desc)
    done = activity(client, contact_id=c["id"], follow_up_date="2026-11-20", description="done")
    client.patch(f"/api/activities/{done['id']}", json={"done": True})
    d = client.get("/api/dashboard").json()
    assert [f["description"] for f in d["follow_ups"]] == ["od1", "od2", "up1", "up2"]
    assert [f["follow_up_state"] for f in d["follow_ups"]] == ["overdue", "overdue", "upcoming", "upcoming"]
    assert d["overdue_count"] == 2 and d["upcoming_count"] == 2
    first = d["follow_ups"][0]["id"]
    client.patch(f"/api/activities/{first}", json={"done": True})
    assert [f["description"] for f in client.get("/api/dashboard").json()["follow_ups"]] == ["od2", "up1", "up2"]


def test_recent_activity_shows_the_ten_latest_with_stage_changes(client: TestClient) -> None:
    c = contact(client)
    d = deal(client, org(client, "Other")["id"])
    for i in range(12):
        activity(client, contact_id=c["id"], description=f"a{i:02d}", occurred_at=f"2026-11-{i + 1:02d}T09:00:00")
    client.patch(f"/api/deals/{d['id']}", json={"stage": "qualified"})
    recent = client.get("/api/dashboard").json()["recent"]
    assert len(recent) == 10
    assert recent[0]["type"] == "stage_change" and recent[0]["description"] == "Moved from New to Qualified"
    assert [r["description"] for r in recent[1:]] == [f"a{i:02d}" for i in range(11, 2, -1)]


def test_marking_a_deal_won_changes_the_figures_at_once(client: TestClient) -> None:
    ids = build(client)
    client.patch(f"/api/deals/{ids['new']}", json={"stage": "won"})
    d = client.get("/api/dashboard").json()
    assert d["revenue_won_cents"] == 1_150_000
    assert d["deals_won"] == 3 and d["win_rate"] == 75
    assert d["open_deals"] == 2 and d["open_value_cents"] == 700_000
    assert d["months"][11]["revenue_cents"] == 1_050_000 and d["months"][11]["deals_won"] == 2


def test_the_seeded_dashboard_matches_the_seed(seeded: TestClient) -> None:
    d = seeded.get("/api/dashboard").json()
    assert d["late_deals"] == 5 and d["overdue_count"] == 6 and d["upcoming_count"] == 8
    assert all(m["deals_won"] >= 1 for m in d["months"])
    assert d["deals_won"] > d["deals_lost"]
