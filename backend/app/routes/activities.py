"""Activities: log, edit (including marking a follow-up done) and delete. Stage-change entries are locked."""

from __future__ import annotations

from datetime import date, datetime

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.engine import Connection, RowMapping

from .. import rules
from ..db import activities, contacts, deals, insert_id
from ..deps import get_conn, get_now, get_today
from ..queries import get_activity
from ..rules import RuleError
from ..schemas import ActivityIn, ActivityPatch
from ..security import current_user

router = APIRouter(prefix="/activities", tags=["activities"], dependencies=[Depends(current_user)])

LOCKED = "Stage changes are part of the deal's history and can't be edited or deleted."


NOT_FOUND = "This activity doesn't exist. It may have been deleted."


def _raw(conn: Connection, activity_id: int) -> RowMapping:
    row = conn.execute(select(activities).where(activities.c.id == activity_id)).mappings().first()
    if not row:
        raise RuleError(NOT_FOUND, status=404)
    return row


def _load(conn: Connection, activity_id: int, today: date) -> dict:
    activity = get_activity(conn, activity_id, today)
    if activity is None:
        raise RuleError(NOT_FOUND, status=404)
    return activity


@router.post("", status_code=201)
def create_activity(
    body: ActivityIn,
    conn: Connection = Depends(get_conn),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
) -> dict:
    if (
        body.contact_id is not None
        and conn.execute(select(contacts.c.id).where(contacts.c.id == body.contact_id)).first() is None
    ):
        raise RuleError("Choose a contact that exists.", field="contact_id", status=422)
    if body.deal_id is not None and conn.execute(select(deals.c.id).where(deals.c.id == body.deal_id)).first() is None:
        raise RuleError("Choose a deal that exists.", field="deal_id", status=422)
    values = body.model_dump()
    values["occurred_at"] = values["occurred_at"] or now
    if values["follow_up_date"] is None:
        values["done"] = False
    new_id = insert_id(conn, activities.insert().values(**values, created_at=now, updated_at=now))
    return _load(conn, new_id, today)


@router.patch("/{activity_id}")
def update_activity(
    activity_id: int,
    body: ActivityPatch,
    conn: Connection = Depends(get_conn),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
) -> dict:
    current = _raw(conn, activity_id)
    if current["type"] == rules.STAGE_CHANGE:
        raise RuleError(LOCKED)
    values = body.model_dump(exclude_unset=True)
    follow_up = values.get("follow_up_date", current["follow_up_date"])
    if follow_up is None:
        values["done"] = False
    if values:
        conn.execute(activities.update().where(activities.c.id == activity_id).values(**values, updated_at=now))
    return _load(conn, activity_id, today)


@router.delete("/{activity_id}", status_code=204)
def delete_activity(activity_id: int, conn: Connection = Depends(get_conn)) -> None:
    current = _raw(conn, activity_id)
    if current["type"] == rules.STAGE_CHANGE:
        raise RuleError(LOCKED)
    conn.execute(activities.delete().where(activities.c.id == activity_id))
