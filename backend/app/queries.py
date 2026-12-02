"""Queries shared by several routes: how a row of each kind is read and turned into a response."""

from __future__ import annotations

from datetime import date
from typing import Any

from sqlalchemy import and_, case, func, literal, select
from sqlalchemy.engine import Connection

from . import rules
from .db import activities, contacts, deals, organizations

main_contact = contacts.alias("main_contact")
act_contact = contacts.alias("act_contact")
act_deal = deals.alias("act_deal")
act_deal_org = organizations.alias("act_deal_org")
act_contact_org = organizations.alias("act_contact_org")


def full_name(table) -> Any:  # noqa: ANN001
    return func.trim(table.c.first_name + literal(" ") + func.coalesce(table.c.last_name, ""))


def stage_order(column) -> Any:  # noqa: ANN001
    return case({s: i for i, s in enumerate(rules.STAGES)}, value=column)


is_open_deal = deals.c.stage.in_(rules.OPEN_STAGES)
expected_expr = case(
    (is_open_deal, func.round(deals.c.value_cents * deals.c.probability / 100.0)), else_=0
)


# Organizations

_contact_count = (
    select(func.count()).where(contacts.c.organization_id == organizations.c.id).scalar_subquery()
)
_deal_count = select(func.count()).where(deals.c.organization_id == organizations.c.id).scalar_subquery()
_open_deal_count = (
    select(func.count())
    .where(and_(deals.c.organization_id == organizations.c.id, is_open_deal))
    .scalar_subquery()
)
_open_value = (
    select(func.coalesce(func.sum(deals.c.value_cents), 0))
    .where(and_(deals.c.organization_id == organizations.c.id, is_open_deal))
    .scalar_subquery()
)

organization_select = select(
    organizations.c.id,
    organizations.c.name,
    organizations.c.website,
    organizations.c.industry,
    organizations.c.notes,
    organizations.c.created_at,
    organizations.c.updated_at,
    _contact_count.label("contact_count"),
    _deal_count.label("deal_count"),
    _open_deal_count.label("open_deal_count"),
    _open_value.label("open_value_cents"),
)


def organization_out(row: Any) -> dict:
    return dict(row)


# Contacts

contact_select = select(
    contacts.c.id,
    contacts.c.first_name,
    contacts.c.last_name,
    full_name(contacts).label("name"),
    contacts.c.email,
    contacts.c.phone,
    contacts.c.job_title,
    contacts.c.organization_id,
    organizations.c.name.label("organization_name"),
    contacts.c.status,
    contacts.c.created_at,
    contacts.c.updated_at,
).select_from(contacts.outerjoin(organizations, contacts.c.organization_id == organizations.c.id))


def contact_out(row: Any) -> dict:
    return dict(row)


# Deals

deal_select = select(
    deals.c.id,
    deals.c.name,
    deals.c.organization_id,
    organizations.c.name.label("organization_name"),
    deals.c.main_contact_id,
    full_name(main_contact).label("main_contact_name"),
    deals.c.stage,
    deals.c.value_cents,
    deals.c.probability,
    expected_expr.label("expected_cents"),
    deals.c.close_date,
    deals.c.position,
    deals.c.created_at,
    deals.c.updated_at,
).select_from(
    deals.join(organizations, deals.c.organization_id == organizations.c.id).outerjoin(
        main_contact, deals.c.main_contact_id == main_contact.c.id
    )
)


def deal_out(row: Any, today: date) -> dict:
    d = dict(row)
    d["expected_cents"] = int(d["expected_cents"] or 0)
    d["late"] = rules.is_late(d["stage"], d["close_date"], today)
    return d


def get_deal(conn: Connection, deal_id: int, today: date) -> dict | None:
    row = conn.execute(deal_select.where(deals.c.id == deal_id)).mappings().first()
    return deal_out(row, today) if row else None


# Activities

activity_select = select(
    activities.c.id,
    activities.c.type,
    activities.c.contact_id,
    full_name(act_contact).label("contact_name"),
    activities.c.deal_id,
    act_deal.c.name.label("deal_name"),
    func.coalesce(act_deal_org.c.name, act_contact_org.c.name).label("organization_name"),
    activities.c.description,
    activities.c.occurred_at,
    activities.c.follow_up_date,
    activities.c.done,
    activities.c.created_at,
    activities.c.updated_at,
).select_from(
    activities.outerjoin(act_contact, activities.c.contact_id == act_contact.c.id)
    .outerjoin(act_deal, activities.c.deal_id == act_deal.c.id)
    .outerjoin(act_deal_org, act_deal.c.organization_id == act_deal_org.c.id)
    .outerjoin(act_contact_org, act_contact.c.organization_id == act_contact_org.c.id)
)

newest_first = (activities.c.occurred_at.desc(), activities.c.id.desc())


def activity_out(row: Any, today: date) -> dict:
    d = dict(row)
    d["done"] = bool(d["done"])
    d["follow_up_state"] = rules.follow_up_state(d["follow_up_date"], d["done"], today)
    return d


def get_activity(conn: Connection, activity_id: int, today: date) -> dict | None:
    row = conn.execute(activity_select.where(activities.c.id == activity_id)).mappings().first()
    return activity_out(row, today) if row else None
