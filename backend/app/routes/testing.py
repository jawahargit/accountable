"""POST /api/test/reset: wipes and reseeds the test database.

Only mounted when ACCOUNTABLE_TEST=1, and the app refuses to start with that flag on the real
database (see main.create_app), so this can never touch the salesperson's data.
"""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request

from ..rules import RuleError
from ..security import current_user
from ..seed import reset

router = APIRouter(prefix="/test", tags=["testing"], dependencies=[Depends(current_user)])


@router.post("/reset")
def reset_database(request: Request) -> dict:
    settings = request.app.state.settings
    if not settings.test_mode or settings.is_default_db:  # belt and braces
        raise RuleError("Reset is only available on a test database.", status=403)
    reset(request.app.state.engine, settings.today(), settings.now())
    return {"status": "reset"}
