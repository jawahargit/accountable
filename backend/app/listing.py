"""Shared search, sort and paging for the list endpoints."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from typing import Any

from fastapi import Query
from sqlalchemy import ColumnElement, Select, func, or_, select
from sqlalchemy.engine import Connection

from .rules import RuleError

DEFAULT_PAGE_SIZE = 25
MAX_PAGE_SIZE = 100
MAX_SEARCH = 200


@dataclass
class ListParams:
    q: str | None
    sort: str | None
    order: str
    page: int
    page_size: int


def list_params(
    q: str | None = Query(default=None, max_length=MAX_SEARCH),
    sort: str | None = Query(default=None, max_length=50),
    order: str = Query(default="asc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1, le=100_000),
    page_size: int = Query(default=DEFAULT_PAGE_SIZE, ge=1, le=MAX_PAGE_SIZE),
) -> ListParams:
    return ListParams(q=q, sort=sort, order=order, page=page, page_size=page_size)


def escape_like(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def search_clause(columns: Sequence[ColumnElement], q: str | None) -> ColumnElement | None:
    """Every word must appear in at least one of the columns, ignoring capitals."""
    if not q or not q.strip():
        return None
    clauses = []
    for word in q.strip().lower().split():
        pattern = f"%{escape_like(word)}%"
        clauses.append(or_(*[func.lower(func.coalesce(c, "")).like(pattern, escape="\\") for c in columns]))
    from sqlalchemy import and_

    return and_(*clauses)


def run_list(
    conn: Connection,
    query: Select,
    params: ListParams,
    sort_columns: dict[str, ColumnElement],
    default_sort: str,
    search_columns: Sequence[ColumnElement],
    tiebreak: ColumnElement,
) -> tuple[list[Any], int]:
    sort = params.sort or default_sort
    if sort not in sort_columns:
        raise RuleError(
            f"Can't sort by '{sort}'. Choose one of: {', '.join(sorted(sort_columns))}.",
            field="sort",
            status=422,
        )
    where = search_clause(search_columns, params.q)
    if where is not None:
        query = query.where(where)

    total = conn.execute(select(func.count()).select_from(query.order_by(None).subquery())).scalar_one()

    column = sort_columns[sort]
    ordered = column.desc() if params.order == "desc" else column.asc()
    tie = tiebreak.desc() if params.order == "desc" else tiebreak.asc()
    rows = (
        conn.execute(
            query.order_by(ordered.nulls_last(), tie)
            .limit(params.page_size)
            .offset((params.page - 1) * params.page_size)
        )
        .mappings()
        .all()
    )
    return list(rows), total


def page_response(items: list, total: int, params: ListParams) -> dict:
    return {"items": items, "total": total, "page": params.page, "page_size": params.page_size}
