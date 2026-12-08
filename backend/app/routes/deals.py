"""Deals: list, create, read, update, delete, delete-impact, move and timeline.

Every stage change, whether from PATCH, from a move on the board or from the deal page's selector,
goes through `change_stage`, so the probability rule, the close date, final stages and the timeline
entry are applied in one place.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.engine import Connection

from .. import rules
from ..db import activities, contacts, deals, insert_id, organizations
from ..deps import get_conn, get_now, get_today
from ..listing import ListParams, list_params, page_response, run_list
from ..queries import (
    activity_out,
    activity_select,
    deal_out,
    deal_select,
    full_name,
    get_deal,
    main_contact,
    newest_first,
    stage_order,
)
from ..rules import RuleError
from ..schemas import DealIn, DealMove, DealPatch
from ..security import current_user

router = APIRouter(prefix="/deals", tags=["deals"], dependencies=[Depends(current_user)])

d = deal_select.selected_columns
SORTS = {
    "name": func.lower(d.name),
    "organization": func.lower(d.organization_name),
    "main_contact": func.lower(d.main_contact_name),
    "stage": stage_order(d.stage),
    "value": d.value_cents,
    "probability": d.probability,
    "expected": d.expected_cents,
    "close_date": d.close_date,
    "created_at": d.created_at,
}
SEARCH = [deals.c.name, organizations.c.name, full_name(main_contact)]

FINAL_MESSAGE = "Won and Lost are final, so this deal can't change stage. Add a new deal to revive the sale."


def _raw(conn: Connection, deal_id: int) -> Any:
    row = conn.execute(select(deals).where(deals.c.id == deal_id)).mappings().first()
    if not row:
        raise RuleError("This deal doesn't exist. It may have been deleted.", status=404)
    return row


def _load(conn: Connection, deal_id: int, today: date) -> dict:
    deal = get_deal(conn, deal_id, today)
    if deal is None:
        raise RuleError("This deal doesn't exist. It may have been deleted.", status=404)
    return deal


def _bottom_position(conn: Connection, stage: str, exclude_id: int | None = None) -> float:
    query = select(func.max(deals.c.position)).where(deals.c.stage == stage)
    if exclude_id is not None:
        query = query.where(deals.c.id != exclude_id)
    top = conn.execute(query).scalar()
    return rules.position_between(top, None)


def _check_org(conn: Connection, org_id: int) -> None:
    if conn.execute(select(organizations.c.id).where(organizations.c.id == org_id)).first() is None:
        raise RuleError("Choose an organization that exists.", field="organization_id", status=422)


def _check_main_contact(conn: Connection, contact_id: int | None, org_id: int) -> None:
    if contact_id is None:
        return
    row = conn.execute(
        select(contacts.c.organization_id, full_name(contacts).label("name")).where(contacts.c.id == contact_id)
    ).first()
    if row is None:
        raise RuleError("Choose a main contact that exists.", field="main_contact_id", status=422)
    if row.organization_id != org_id:
        raise RuleError(
            f"{row.name} doesn't belong to this deal's organization. Choose one of its contacts.",
            field="main_contact_id",
            status=422,
        )


def _check_closed_date(stage: str, close_date: date, today: date) -> None:
    """A Won or Lost deal's close date is the day it actually closed, so it can't be in the future."""
    if not rules.is_open(stage) and close_date > today:
        raise RuleError(
            f"A {rules.STAGE_NAMES[stage]} deal's close date is the day it closed, so it can't be in the future.",
            field="close_date",
            status=422,
        )


def change_stage(
    conn: Connection,
    deal: Any,
    new_stage: str,
    today: date,
    now: datetime,
    position: float | None = None,
) -> None:
    """The one place a deal changes stage."""
    old_stage = deal["stage"]
    if new_stage == old_stage:
        return
    if not rules.is_open(old_stage):
        raise RuleError(FINAL_MESSAGE, field="stage")
    values: dict[str, Any] = {
        "stage": new_stage,
        "probability": rules.usual_probability(new_stage),
        "position": position if position is not None else _bottom_position(conn, new_stage, deal["id"]),
        "updated_at": now,
    }
    if not rules.is_open(new_stage):
        values["close_date"] = today
    conn.execute(deals.update().where(deals.c.id == deal["id"]).values(**values))
    conn.execute(
        activities.insert().values(
            type=rules.STAGE_CHANGE,
            deal_id=deal["id"],
            description=rules.stage_change_text(old_stage, new_stage),
            occurred_at=now,
            done=False,
            created_at=now,
            updated_at=now,
        )
    )


@router.get("")
def list_deals(
    params: ListParams = Depends(list_params),
    stage: Literal["new", "qualified", "proposal", "negotiation", "won", "lost"] | None = Query(default=None),
    organization_id: int | None = Query(default=None),
    main_contact_id: int | None = Query(default=None),
    conn: Connection = Depends(get_conn),
    today: date = Depends(get_today),
) -> dict:
    query = deal_select
    if stage:
        query = query.where(deals.c.stage == stage)
    if organization_id is not None:
        query = query.where(deals.c.organization_id == organization_id)
    if main_contact_id is not None:
        query = query.where(deals.c.main_contact_id == main_contact_id)
    rows, total = run_list(conn, query, params, SORTS, "close_date", SEARCH, deals.c.id)
    return page_response([deal_out(r, today) for r in rows], total, params)


@router.get("/options")
def deal_options(conn: Connection = Depends(get_conn)) -> list[dict]:
    """Every open deal's id and name, for the activity form's picker."""
    rows = conn.execute(
        select(deals.c.id, deals.c.name, organizations.c.name.label("organization_name"))
        .select_from(deals.join(organizations, deals.c.organization_id == organizations.c.id))
        .where(deals.c.stage.in_(rules.OPEN_STAGES))
        .order_by(func.lower(deals.c.name))
    ).mappings()
    return [dict(r) for r in rows]


@router.post("", status_code=201)
def create_deal(
    body: DealIn,
    conn: Connection = Depends(get_conn),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
) -> dict:
    _check_org(conn, body.organization_id)
    _check_main_contact(conn, body.main_contact_id, body.organization_id)
    _check_closed_date(body.stage, body.close_date, today)
    values = body.model_dump()
    if not rules.is_open(body.stage) or values["probability"] is None:
        values["probability"] = rules.usual_probability(body.stage)
    new_id = insert_id(
        conn,
        deals.insert().values(**values, position=_bottom_position(conn, body.stage), created_at=now, updated_at=now),
    )
    return _load(conn, new_id, today)


@router.get("/{deal_id}")
def get_one(deal_id: int, conn: Connection = Depends(get_conn), today: date = Depends(get_today)) -> dict:
    return _load(conn, deal_id, today)


@router.patch("/{deal_id}")
def update_deal(
    deal_id: int,
    body: DealPatch,
    conn: Connection = Depends(get_conn),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
) -> dict:
    current = _raw(conn, deal_id)
    values = body.model_dump(exclude_unset=True)
    new_stage = values.pop("stage", current["stage"])
    closed = not rules.is_open(current["stage"])

    if closed and new_stage != current["stage"]:
        raise RuleError(FINAL_MESSAGE, field="stage")

    probability = values.pop("probability", None)
    if closed and probability is not None and probability != current["probability"]:
        raise RuleError(
            f"A {rules.STAGE_NAMES[current['stage']]} deal's probability stays at {current['probability']}%.",
            field="probability",
        )

    org_id = values.get("organization_id", current["organization_id"])
    if org_id != current["organization_id"]:
        _check_org(conn, org_id)
        if "main_contact_id" not in values:
            values["main_contact_id"] = None  # concern 6: changing the organization clears the main contact
    if "main_contact_id" in values:
        _check_main_contact(conn, values["main_contact_id"], org_id)

    if new_stage != current["stage"]:
        change_stage(conn, current, new_stage, today, now)
        if not rules.is_open(new_stage):
            values.pop("close_date", None)  # the close date becomes today
        elif probability is not None and probability != current["probability"]:
            values["probability"] = probability  # changed by hand in the same edit
    elif probability is not None:
        values["probability"] = probability

    if "close_date" in values:
        _check_closed_date(new_stage, values["close_date"], today)

    if values:
        conn.execute(deals.update().where(deals.c.id == deal_id).values(**values, updated_at=now))
    return _load(conn, deal_id, today)


@router.post("/{deal_id}/move")
def move_deal(
    deal_id: int,
    body: DealMove,
    conn: Connection = Depends(get_conn),
    today: date = Depends(get_today),
    now: datetime = Depends(get_now),
) -> dict:
    deal = _raw(conn, deal_id)
    if not rules.is_open(deal["stage"]) and body.stage != deal["stage"]:
        raise RuleError(FINAL_MESSAGE, field="stage")

    def neighbour(nid: int | None, label: str) -> float | None:
        if nid is None:
            return None
        if nid == deal_id:
            raise RuleError("A card can't be placed next to itself.", field=label, status=422)
        row = conn.execute(select(deals.c.stage, deals.c.position).where(deals.c.id == nid)).first()
        if row is None or row.stage != body.stage:
            raise RuleError("The card next to the drop point isn't in that column.", field=label, status=422)
        return row.position

    above, below = neighbour(body.above_id, "above_id"), neighbour(body.below_id, "below_id")
    if above is not None and below is not None and above > below:
        raise RuleError("The cards around the drop point are out of order.", status=422)

    if rules.needs_renumber(above, below):
        _renumber(conn, body.stage, exclude_id=deal_id)
        above, below = neighbour(body.above_id, "above_id"), neighbour(body.below_id, "below_id")

    if above is None and below is None:
        position = _bottom_position(conn, body.stage, exclude_id=deal_id)
    else:
        position = rules.position_between(above, below)

    if body.stage != deal["stage"]:
        change_stage(conn, deal, body.stage, today, now, position=position)
    else:
        conn.execute(deals.update().where(deals.c.id == deal_id).values(position=position, updated_at=now))
    return _load(conn, deal_id, today)


def _renumber(conn: Connection, stage: str, exclude_id: int) -> None:
    ids = (
        conn.execute(
            select(deals.c.id)
            .where(deals.c.stage == stage, deals.c.id != exclude_id)
            .order_by(deals.c.position, deals.c.id)
        )
        .scalars()
        .all()
    )  # read them all first: updating while the cursor is open would revisit rows
    for i, did in enumerate(ids, start=1):
        conn.execute(deals.update().where(deals.c.id == did).values(position=i * rules.POSITION_STEP))


def _impact(conn: Connection, deal_id: int) -> dict:
    deal = _raw(conn, deal_id)
    acts = conn.execute(select(func.count()).where(activities.c.deal_id == deal_id)).scalar_one()
    message = f"Delete {deal['name']}?"
    message += (
        f" Its {acts} timeline {'entry' if acts == 1 else 'entries'} will be deleted too."
        if acts
        else " Nothing else is linked to it."
    )
    return {"name": deal["name"], "blocked": False, "message": message, "counts": {"activities": acts}}


@router.get("/{deal_id}/delete-impact")
def deal_delete_impact(deal_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return _impact(conn, deal_id)


@router.delete("/{deal_id}", status_code=204)
def delete_deal(deal_id: int, conn: Connection = Depends(get_conn)) -> None:
    _raw(conn, deal_id)
    conn.execute(deals.delete().where(deals.c.id == deal_id))


@router.get("/{deal_id}/timeline")
def deal_timeline(deal_id: int, conn: Connection = Depends(get_conn), today: date = Depends(get_today)) -> list[dict]:
    _raw(conn, deal_id)
    rows = conn.execute(activity_select.where(activities.c.deal_id == deal_id).order_by(*newest_first)).mappings()
    return [activity_out(r, today) for r in rows]
