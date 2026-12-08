"""Settings read from the environment, and the one place the backend learns what day it is."""

from __future__ import annotations

import os
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DB = ROOT / "data" / "accountable.db"


def _now() -> datetime:
    return datetime.now().replace(microsecond=0)


@dataclass(frozen=True)
class Settings:
    db_path: Path = DEFAULT_DB
    test_mode: bool = False
    port: int = 8000
    frontend_port: int = 5173
    now: Callable[[], datetime] = field(default=_now)

    @classmethod
    def from_env(cls) -> Settings:
        db = os.environ.get("ACCOUNTABLE_DB")
        db_path = Path(db) if db else DEFAULT_DB
        if not db_path.is_absolute():
            db_path = ROOT / db_path
        return cls(
            db_path=db_path,
            test_mode=os.environ.get("ACCOUNTABLE_TEST") == "1",
            port=int(os.environ.get("ACCOUNTABLE_PORT", "8000")),
            frontend_port=int(os.environ.get("ACCOUNTABLE_FRONTEND_PORT", "5173")),
        )

    def today(self) -> date:
        return self.now().date()

    @property
    def is_default_db(self) -> bool:
        return self.db_path.resolve() == DEFAULT_DB.resolve()

    @property
    def allowed_hosts(self) -> set[str]:
        return {f"127.0.0.1:{self.port}", f"localhost:{self.port}"}

    @property
    def allowed_origins(self) -> set[str]:
        origins = set()
        for port in (self.port, self.frontend_port):
            origins.add(f"http://127.0.0.1:{port}")
            origins.add(f"http://localhost:{port}")
        return origins
