"""Request dependencies: a database connection in a transaction, the settings and today's date."""

from __future__ import annotations

from collections.abc import Iterator
from datetime import date, datetime

from fastapi import Request
from sqlalchemy.engine import Connection

from .config import Settings


def get_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_conn(request: Request) -> Iterator[Connection]:
    with request.app.state.engine.begin() as conn:
        yield conn


def get_today(request: Request) -> date:
    return request.app.state.settings.today()


def get_now(request: Request) -> datetime:
    return request.app.state.settings.now()
