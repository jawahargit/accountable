"""Contacts: list (with the status filter), create, read, update, delete, delete-impact and timeline."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from ..db import activities, contacts, deals, organizations
from ..deps import get_conn, get_now, get_today
from ..listing import ListParams, list_params, page_response, run_list
from ..queries import activity_out, activity_select, contact_out, contact_select, full_name, newest_first
from ..rules import RuleError, normalise
from ..schemas import ContactIn, ContactPatch
from ..security import current_user

router = APIRouter(prefix="/contacts", tags=["contacts"], dependencies=[Depends(current_user)])

c = contact_select.selected_columns
SORTS = {
    "name": func.lower(c.name),
    "organization": func.lower(c.organization_name),
    "job_title": func.lower(c.job_title),
    "email": func.lower(c.email),
    "phone": c.phone,
    "status": c.status,
    "created_at": c.created_at,
}
SEARCH = [
    full_name(contacts),
    contacts.c.email,
    contacts.c.phone,
    contacts.c.job_title,
    organizations.c.name,
]


def load(conn: Connection, contact_id: int) -> dict:
    row = conn.execute(contact_select.where(contacts.c.id == contact_id)).mappings().first()
    if not row:
        raise RuleError("This contact doesn't exist. It may have been deleted.", status=404)
    return contact_out(row)


def _check_email(conn: Connection, email: str | None, exclude_id: int | None = None) -> None:
    key = normalise(email)
    if key is None:
        return
    query = select(full_name(contacts)).where(contacts.c.email_key == key)
    if exclude_id is not None:
        query = query.where(contacts.c.id != exclude_id)
    clash = conn.execute(query).scalar()
    if clash:
        raise RuleError(f"Another contact already has this email: {clash}.", field="email")


def _check_org(conn: Connection, org_id: int | None) -> None:
    if org_id is None:
        return
    if conn.execute(select(organizations.c.id).where(organizations.c.id == org_id)).first() is None:
        raise RuleError("Choose an organization that exists.", field="organization_id", status=422)


@router.get("")
def list_contacts(
    params: ListParams = Depends(list_params),
    status: Literal["lead", "qualified", "customer"] | None = Query(default=None),
    organization_id: int | None = Query(default=None),
    conn: Connection = Depends(get_conn),
) -> dict:
    query = contact_select
    if status:
        query = query.where(contacts.c.status == status)
    if organization_id is not None:
        query = query.where(contacts.c.organization_id == organization_id)
    rows, total = run_list(conn, query, params, SORTS, "name", SEARCH, contacts.c.id)
    return page_response([contact_out(r) for r in rows], total, params)


@router.get("/options")
def contact_options(conn: Connection = Depends(get_conn)) -> list[dict]:
    """Every contact's id and name, for the activity form's picker."""
    rows = conn.execute(
        select(contacts.c.id, full_name(contacts).label("name"), organizations.c.name.label("organization_name"))
        .select_from(contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id))
        .order_by(func.lower(full_name(contacts)))
    ).mappings()
    return [dict(r) for r in rows]


@router.post("", status_code=201)
def create_contact(body: ContactIn, conn: Connection = Depends(get_conn), now: datetime = Depends(get_now)) -> dict:
    _check_email(conn, body.email)
    _check_org(conn, body.organization_id)
    try:
        new_id = conn.execute(
            contacts.insert().values(
                **body.model_dump(), email_key=normalise(body.email), created_at=now, updated_at=now
            )
        ).inserted_primary_key[0]
    except IntegrityError:
        raise RuleError("Another contact already has this email.", field="email") from None
    return load(conn, new_id)


@router.get("/{contact_id}")
def get_contact(contact_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return load(conn, contact_id)


@router.patch("/{contact_id}")
def update_contact(
    contact_id: int, body: ContactPatch, conn: Connection = Depends(get_conn), now: datetime = Depends(get_now)
) -> dict:
    current = load(conn, contact_id)
    values = body.model_dump(exclude_unset=True)
    if "email" in values:
        _check_email(conn, values["email"], exclude_id=contact_id)
        values["email_key"] = normalise(values["email"])
    if "organization_id" in values:
        _check_org(conn, values["organization_id"])
        if values["organization_id"] != current["organization_id"]:
            # A deal's main contact must belong to the deal's organization (concern 6).
            detach = deals.update().where(deals.c.main_contact_id == contact_id)
            if values["organization_id"] is not None:
                detach = detach.where(deals.c.organization_id != values["organization_id"])
            conn.execute(detach.values(main_contact_id=None, updated_at=now))
    if values:
        try:
            conn.execute(contacts.update().where(contacts.c.id == contact_id).values(**values, updated_at=now))
        except IntegrityError:
            raise RuleError("Another contact already has this email.", field="email") from None
    return load(conn, contact_id)


def _impact(conn: Connection, contact_id: int) -> dict:
    contact = load(conn, contact_id)
    acts = conn.execute(select(func.count()).where(activities.c.contact_id == contact_id)).scalar_one()
    deal_count = conn.execute(select(func.count()).where(deals.c.main_contact_id == contact_id)).scalar_one()
    parts = [f"Delete {contact['name']}?"]
    if acts:
        parts.append(f"Their {acts} {'activity' if acts == 1 else 'activities'} will be deleted.")
    if deal_count:
        parts.append(
            f"{deal_count} {'deal' if deal_count == 1 else 'deals'} will be kept with no main contact."
        )
    if not acts and not deal_count:
        parts.append("Nothing else is linked to them.")
    return {
        "name": contact["name"],
        "blocked": False,
        "message": " ".join(parts),
        "counts": {"activities": acts, "deals": deal_count},
    }


@router.get("/{contact_id}/delete-impact")
def contact_delete_impact(contact_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return _impact(conn, contact_id)


@router.delete("/{contact_id}", status_code=204)
def delete_contact(contact_id: int, conn: Connection = Depends(get_conn)) -> None:
    load(conn, contact_id)
    conn.execute(contacts.delete().where(contacts.c.id == contact_id))
    return None


@router.get("/{contact_id}/timeline")
def contact_timeline(
    contact_id: int, conn: Connection = Depends(get_conn), today: date = Depends(get_today)
) -> list[dict]:
    load(conn, contact_id)
    their_deals = select(deals.c.id).where(deals.c.main_contact_id == contact_id)
    rows = conn.execute(
        activity_select.where(
            or_(activities.c.contact_id == contact_id, activities.c.deal_id.in_(their_deals))
        ).order_by(*newest_first)
    ).mappings()
    return [activity_out(r, today) for r in rows]
