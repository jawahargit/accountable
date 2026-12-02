"""The FastAPI app: routers under /api, clear error messages, and a database that seeds itself."""

from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import db
from .config import Settings
from .rules import RuleError
from .security import SecurityMiddleware, current_user

FRIENDLY = {
    "missing": "This field is required.",
    "extra_forbidden": "This field is not allowed.",
    "string_too_short": "This field is required.",
    "value_error": None,  # use the validator's own message
    "date_from_datetime_parsing": "Enter a valid date.",
    "date_parsing": "Enter a valid date.",
    "date_type": "Enter a valid date.",
    "datetime_parsing": "Enter a valid date and time.",
    "datetime_from_date_parsing": "Enter a valid date and time.",
    "datetime_type": "Enter a valid date and time.",
    "int_parsing": "Enter a whole number.",
    "int_type": "Enter a whole number.",
    "int_from_float": "Enter a whole number.",
    "bool_type": "Enter yes or no.",
    "bool_parsing": "Enter yes or no.",
    "json_invalid": "The request is not valid JSON.",
    "model_attributes_type": "The request must be a JSON object.",
    "dict_type": "The request must be a JSON object.",
}


def _message(error: dict) -> str:
    kind = error.get("type", "")
    ctx = error.get("ctx") or {}
    if kind in ("string_too_long", "too_long"):
        return f"Must be at most {ctx.get('max_length')} characters."
    if kind in ("greater_than_equal", "greater_than"):
        return f"Must be at least {ctx.get('ge', ctx.get('gt'))}."
    if kind in ("less_than_equal", "less_than"):
        return f"Must be at most {ctx.get('le', ctx.get('lt'))}."
    if kind in ("literal_error", "enum"):
        return f"Choose one of: {ctx.get('expected')}."
    friendly = FRIENDLY.get(kind)
    if friendly:
        return friendly
    msg = str(error.get("msg", "This value is not valid."))
    return msg.removeprefix("Value error, ")


def _field(error: dict) -> str | None:
    loc = [str(p) for p in error.get("loc", ()) if p not in ("body", "query", "path")]
    return ".".join(loc) or None


def _install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(RequestValidationError)
    async def validation(_req: Request, exc: RequestValidationError) -> JSONResponse:
        errors = [{"field": _field(e), "message": _message(e)} for e in exc.errors()]
        first = errors[0] if errors else {"field": None, "message": "The request is not valid."}
        detail = first["message"]
        if first["field"] and first["field"] not in ("",):
            detail = f"{first['field'].replace('_', ' ').capitalize()}: {first['message']}"
        return JSONResponse(
            status_code=422, content={"detail": detail, "field": first["field"], "errors": errors}
        )

    @app.exception_handler(RuleError)
    async def rule(_req: Request, exc: RuleError) -> JSONResponse:
        return JSONResponse(status_code=exc.status, content={"detail": exc.message, "field": exc.field})

    @app.exception_handler(StarletteHTTPException)
    async def http(_req: Request, exc: StarletteHTTPException) -> JSONResponse:
        detail = exc.detail if isinstance(exc.detail, str) else "The request could not be completed."
        if exc.status_code == 404 and detail == "Not Found":
            detail = "Not found."
        if exc.status_code == 405:
            detail = "That action is not allowed here."
        return JSONResponse(status_code=exc.status_code, content={"detail": detail, "field": None})


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    if settings.test_mode and settings.is_default_db:
        raise RuntimeError(
            "ACCOUNTABLE_TEST=1 is set on the real database. Point ACCOUNTABLE_DB at a test database."
        )

    engine = db.make_engine(settings.db_path)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        if not db.has_tables(engine):
            db.create_all(engine)
            from .seed import seed

            with engine.begin() as conn:
                seed(conn, settings.today(), settings.now())
        yield
        engine.dispose()

    app = FastAPI(
        title="Accountable",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.state.settings = settings
    app.state.engine = engine

    _install_error_handlers(app)

    health = APIRouter(dependencies=[Depends(current_user)])

    @health.get("/health")
    def get_health() -> dict:
        return {"status": "ok"}

    app.include_router(health, prefix="/api")

    from .routes import activities, contacts, dashboard, deals, organizations, pipeline

    for module in (organizations, contacts, deals, activities, pipeline, dashboard):
        app.include_router(module.router, prefix="/api")

    if settings.test_mode:
        from .routes import testing

        app.include_router(testing.router, prefix="/api")

    app.add_middleware(SecurityMiddleware, settings=settings)
    return app


app = create_app()
