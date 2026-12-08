"""Every figure, series and list on the dashboard, in one response, read fresh from the database."""

from __future__ import annotations

from datetime import date, timedelta
from typing import TypedDict

from fastapi import APIRouter, Depends
from sqlalchemy import and_, func, select
from sqlalchemy.engine import Connection

from .. import rules
from ..db import activities, deals
from ..deps import get_conn, get_today
from ..queries import activity_out, activity_select, expected_expr, is_open_deal, newest_first
from ..security import current_user
from .pipeline import open_totals

router = APIRouter(tags=["dashboard"], dependencies=[Depends(current_user)])

RECENT = 10


class Month(TypedDict):
    month: str
    revenue_cents: int
    deals_won: int
    current: bool


@router.get("/dashboard")
def get_dashboard(conn: Connection = Depends(get_conn), today: date = Depends(get_today)) -> dict:
    starts = rules.month_starts(today)
    since = starts[0]

    closed = conn.execute(
        select(deals.c.stage, deals.c.value_cents, deals.c.close_date).where(
            deals.c.stage.in_(rules.CLOSED_STAGES), deals.c.close_date >= since, deals.c.close_date <= today
        )
    ).all()

    months: list[Month] = [
        {"month": s.strftime("%Y-%m"), "revenue_cents": 0, "deals_won": 0, "current": i == len(starts) - 1}
        for i, s in enumerate(starts)
    ]
    index = {s.strftime("%Y-%m"): i for i, s in enumerate(starts)}
    won = lost = revenue = 0
    for stage, value, close_date in closed:
        if stage == "won":
            won += 1
            revenue += value
            m = months[index[close_date.strftime("%Y-%m")]]
            m["revenue_cents"] += value
            m["deals_won"] += 1
        else:
            lost += 1

    funnel_rows = {
        r.stage: r
        for r in conn.execute(
            select(
                deals.c.stage,
                func.count().label("count"),
                func.coalesce(func.sum(deals.c.value_cents), 0).label("value"),
                func.coalesce(func.sum(expected_expr), 0).label("expected"),
            )
            .where(is_open_deal)
            .group_by(deals.c.stage)
        )
    }
    funnel = [
        {
            "stage": s,
            "name": rules.STAGE_NAMES[s],
            "count": funnel_rows[s].count if s in funnel_rows else 0,
            "value_cents": int(funnel_rows[s].value) if s in funnel_rows else 0,
            "expected_cents": int(funnel_rows[s].expected) if s in funnel_rows else 0,
        }
        for s in rules.OPEN_STAGES
    ]

    late = conn.execute(select(func.count()).where(is_open_deal, deals.c.close_date < today)).scalar_one()

    horizon = today + timedelta(days=rules.UPCOMING_DAYS)
    pending = and_(activities.c.follow_up_date.is_not(None), activities.c.done.is_(False))
    overdue_rows = conn.execute(
        activity_select.where(pending, activities.c.follow_up_date < today).order_by(
            activities.c.follow_up_date, activities.c.id
        )
    ).mappings()
    upcoming_rows = conn.execute(
        activity_select.where(
            pending, activities.c.follow_up_date >= today, activities.c.follow_up_date <= horizon
        ).order_by(activities.c.follow_up_date, activities.c.id)
    ).mappings()
    overdue = [activity_out(r, today) for r in overdue_rows]
    upcoming = [activity_out(r, today) for r in upcoming_rows]

    recent = conn.execute(activity_select.order_by(*newest_first).limit(RECENT)).mappings()

    totals = open_totals(conn)
    return {
        "today": today,
        "revenue_won_cents": revenue,
        "deals_won": won,
        "deals_lost": lost,
        "win_rate": round(100 * won / (won + lost)) if won + lost else 0,
        **totals,
        "late_deals": late,
        "overdue_count": len(overdue),
        "upcoming_count": len(upcoming),
        "months": months,
        "funnel": funnel,
        "follow_ups": overdue + upcoming,
        "recent": [activity_out(r, today) for r in recent],
    }
