from fastapi.testclient import TestClient
from sqlalchemy import select

from backend.app.db import activities, contacts, deals

from .conftest import activity, contact, deal, org


def db_rows(client: TestClient, query) -> list:
    with client.app.state.engine.connect() as conn:
        return conn.execute(query).all()


def test_an_organization_with_deals_cant_be_deleted(client: TestClient) -> None:
    o = org(client, "Acme Ltd")
    for _ in range(4):
        deal(client, o["id"])
    impact = client.get(f"/api/organizations/{o['id']}/delete-impact").json()
    assert impact["blocked"] is True
    assert impact["message"] == "Acme Ltd has 4 deals. Move or delete them first."
    r = client.delete(f"/api/organizations/{o['id']}")
    assert r.status_code == 409 and r.json()["detail"] == "Acme Ltd has 4 deals. Move or delete them first."
    assert client.get(f"/api/organizations/{o['id']}").status_code == 200


def test_deleting_an_organization_keeps_its_contacts(client: TestClient) -> None:
    o = org(client, "Acme Ltd")
    c1 = contact(client, "A", organization_id=o["id"])
    contact(client, "B", organization_id=o["id"])
    impact = client.get(f"/api/organizations/{o['id']}/delete-impact").json()
    assert impact == {
        "name": "Acme Ltd",
        "blocked": False,
        "message": "Delete Acme Ltd? Its 2 contacts will be kept with no organization.",
        "counts": {"deals": 0, "contacts": 2},
    }
    assert client.delete(f"/api/organizations/{o['id']}").status_code == 204
    rows = db_rows(client, select(contacts.c.id, contacts.c.organization_id))
    assert len(rows) == 2 and all(r.organization_id is None for r in rows)
    assert client.get(f"/api/contacts/{c1['id']}").json()["organization_name"] is None


def test_deleting_a_contact_deletes_its_activities_and_keeps_its_deals(client: TestClient) -> None:
    o = org(client)
    jane = contact(client, "Jane", last_name="Cho", organization_id=o["id"])
    d1 = deal(client, o["id"], main_contact_id=jane["id"])
    deal(client, o["id"], main_contact_id=jane["id"])
    for _ in range(6):
        activity(client, contact_id=jane["id"])
    on_deal = activity(client, deal_id=d1["id"])
    impact = client.get(f"/api/contacts/{jane['id']}/delete-impact").json()
    assert (
        impact["message"]
        == "Delete Jane Cho? Their 6 activities will be deleted. 2 deals will be kept with no main contact."
    )
    assert impact["counts"] == {"activities": 6, "deals": 2}
    assert client.delete(f"/api/contacts/{jane['id']}").status_code == 204
    assert db_rows(client, select(activities.c.id).where(activities.c.contact_id == jane["id"])) == []
    rows = db_rows(client, select(deals.c.main_contact_id))
    assert len(rows) == 2 and all(r.main_contact_id is None for r in rows)
    # The deal's own activity stays
    assert db_rows(client, select(activities.c.id).where(activities.c.id == on_deal["id"]))


def test_deleting_a_deal_deletes_its_activities_including_stage_changes(client: TestClient) -> None:
    o = org(client)
    d = deal(client, o["id"], name="Big deal")
    activity(client, deal_id=d["id"])
    client.patch(f"/api/deals/{d['id']}", json={"stage": "qualified"})
    impact = client.get(f"/api/deals/{d['id']}/delete-impact").json()
    assert impact["counts"] == {"activities": 2}
    assert impact["message"] == "Delete Big deal? Its 2 timeline entries will be deleted too."
    assert client.delete(f"/api/deals/{d['id']}").status_code == 204
    assert db_rows(client, select(activities.c.id)) == []


def test_foreign_keys_are_enforced_by_the_database(client: TestClient) -> None:
    from sqlalchemy.exc import IntegrityError

    from backend.app.db import organizations

    o = org(client)
    deal(client, o["id"])
    with client.app.state.engine.connect() as conn:
        try:
            conn.execute(organizations.delete().where(organizations.c.id == o["id"]))
            conn.commit()
            raised = False
        except IntegrityError:
            raised = True
    assert raised, "ON DELETE RESTRICT must stop the organization being deleted"


def test_impact_for_records_with_nothing_linked(client: TestClient) -> None:
    o = org(client, "Solo")
    assert (
        client.get(f"/api/organizations/{o['id']}/delete-impact").json()["message"]
        == "Delete Solo? Nothing else is linked to it."
    )
    c = contact(client, "Ann")
    assert (
        client.get(f"/api/contacts/{c['id']}/delete-impact").json()["message"]
        == "Delete Ann? Nothing else is linked to them."
    )
    assert client.get("/api/contacts/999/delete-impact").status_code == 404
