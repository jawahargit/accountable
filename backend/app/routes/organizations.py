"""Organizations: list, create, read, update, delete and delete-impact."""

from __future__ import annotations

from datetime import datetime

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.engine import Connection
from sqlalchemy.exc import IntegrityError

from ..db import organizations
from ..deps import get_conn, get_now
from ..listing import ListParams, list_params, page_response, run_list
from ..queries import organization_out, organization_select
from ..rules import RuleError, normalise
from ..schemas import OrganizationIn, OrganizationPatch
from ..security import current_user

router = APIRouter(prefix="/organizations", tags=["organizations"], dependencies=[Depends(current_user)])

o = organization_select.selected_columns
SORTS = {
    "name": func.lower(o.name),
    "industry": func.lower(o.industry),
    "website": func.lower(o.website),
    "contacts": o.contact_count,
    "open_deals": o.open_deal_count,
    "open_value": o.open_value_cents,
    "created_at": o.created_at,
}
SEARCH = [organizations.c.name, organizations.c.industry, organizations.c.website, organizations.c.notes]


def load(conn: Connection, org_id: int) -> dict:
    row = conn.execute(organization_select.where(organizations.c.id == org_id)).mappings().first()
    if not row:
        raise RuleError("This organization doesn't exist. It may have been deleted.", status=404)
    return organization_out(row)


def _check_unique(conn: Connection, name: str, exclude_id: int | None = None) -> None:
    query = select(organizations.c.name).where(organizations.c.name_key == normalise(name))
    if exclude_id is not None:
        query = query.where(organizations.c.id != exclude_id)
    clash = conn.execute(query).scalar()
    if clash:
        raise RuleError(f"Another organization already has this name: {clash}.", field="name")


@router.get("")
def list_organizations(params: ListParams = Depends(list_params), conn: Connection = Depends(get_conn)) -> dict:
    rows, total = run_list(conn, organization_select, params, SORTS, "name", SEARCH, organizations.c.id)
    return page_response([organization_out(r) for r in rows], total, params)


@router.get("/options")
def organization_options(conn: Connection = Depends(get_conn)) -> list[dict]:
    """Every organization's id and name, for the pickers in the contact and deal forms."""
    rows = conn.execute(
        select(organizations.c.id, organizations.c.name).order_by(func.lower(organizations.c.name))
    ).mappings()
    return [dict(r) for r in rows]


@router.post("", status_code=201)
def create_organization(
    body: OrganizationIn, conn: Connection = Depends(get_conn), now: datetime = Depends(get_now)
) -> dict:
    _check_unique(conn, body.name)
    values = body.model_dump()
    try:
        new_id = conn.execute(
            organizations.insert().values(
                **values, name_key=normalise(body.name), created_at=now, updated_at=now
            )
        ).inserted_primary_key[0]
    except IntegrityError:
        raise RuleError("Another organization already has this name.", field="name") from None
    return load(conn, new_id)


@router.get("/{org_id}")
def get_organization(org_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return load(conn, org_id)


@router.patch("/{org_id}")
def update_organization(
    org_id: int, body: OrganizationPatch, conn: Connection = Depends(get_conn), now: datetime = Depends(get_now)
) -> dict:
    load(conn, org_id)
    values = body.model_dump(exclude_unset=True)
    if "name" in values:
        _check_unique(conn, values["name"], exclude_id=org_id)
        values["name_key"] = normalise(values["name"])
    if values:
        conn.execute(organizations.update().where(organizations.c.id == org_id).values(**values, updated_at=now))
    return load(conn, org_id)


def _impact(conn: Connection, org_id: int) -> dict:
    org = load(conn, org_id)
    deal_count = org["deal_count"]
    contact_count = org["contact_count"]
    if deal_count:
        noun = "deal" if deal_count == 1 else "deals"
        message = f"{org['name']} has {deal_count} {noun}. Move or delete them first."
    elif contact_count:
        noun = "contact" if contact_count == 1 else "contacts"
        message = f"Delete {org['name']}? Its {contact_count} {noun} will be kept with no organization."
    else:
        message = f"Delete {org['name']}? Nothing else is linked to it."
    return {
        "name": org["name"],
        "blocked": deal_count > 0,
        "message": message,
        "counts": {"deals": deal_count, "contacts": contact_count},
    }


@router.get("/{org_id}/delete-impact")
def organization_delete_impact(org_id: int, conn: Connection = Depends(get_conn)) -> dict:
    return _impact(conn, org_id)


@router.delete("/{org_id}", status_code=204)
def delete_organization(org_id: int, conn: Connection = Depends(get_conn)) -> None:
    impact = _impact(conn, org_id)
    if impact["blocked"]:
        raise RuleError(impact["message"])
    conn.execute(organizations.delete().where(organizations.c.id == org_id))
    return None


# Used by the deals routes to check an organization exists.
def exists(conn: Connection, org_id: int) -> bool:
    return conn.execute(select(organizations.c.id).where(organizations.c.id == org_id)).first() is not None

