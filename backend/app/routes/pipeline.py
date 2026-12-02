"""The board: each column's cards in order, with counts, totals and expected revenue."""

from __future__ import annotations

from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import and_, func, or_, select
from sqlalchemy.engine import Connection

from .. import rules
from ..db import deals
from ..deps import get_conn, get_today
from ..queries import deal_out, deal_select, expected_expr, is_open_deal
from ..security import current_user

router = APIRouter(tags=["pipeline"], dependencies=[Depends(current_user)])


def open_totals(conn: Connection) -> dict:
    row = conn.execute(
        select(
            func.count(),
            func.coalesce(func.sum(deals.c.value_cents), 0),
            func.coalesce(func.sum(expected_expr), 0),
        ).where(is_open_deal)
    ).one()
    return {"open_deals": row[0], "open_value_cents": int(row[1]), "open_expected_cents": int(row[2])}


@router.get("/pipeline")
def get_pipeline(conn: Connection = Depends(get_conn), today: date = Depends(get_today)) -> dict:
    since = today - timedelta(days=rules.BOARD_CLOSED_DAYS)
    rows = conn.execute(
        deal_select.where(or_(is_open_deal, and_(~is_open_deal, deals.c.close_date >= since))).order_by(
            deals.c.position, deals.c.id
        )
    ).mappings()
    by_stage: dict[str, list[dict]] = {s: [] for s in rules.STAGES}
    for row in rows:
        by_stage[row["stage"]].append(deal_out(row, today))

    columns = []
    for stage in rules.STAGES:
        cards = by_stage[stage]
        columns.append(
            {
                "stage": stage,
                "name": rules.STAGE_NAMES[stage],
                "count": len(cards),
                "total_cents": sum(c["value_cents"] for c in cards),
                "expected_cents": sum(c["expected_cents"] for c in cards),
                "cards": cards,
            }
        )
    return {"columns": columns, **open_totals(conn), "closed_since": since}


@router.get("/summary")
def get_summary(conn: Connection = Depends(get_conn)) -> dict:
    """The open pipeline figures the sidebar shows on every page."""
    return open_totals(conn)
