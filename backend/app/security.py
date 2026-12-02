"""The security baseline from the spec.

One ASGI middleware wraps the whole app, so every route added later is covered without anyone
remembering to: the Host check (against DNS rebinding), the Origin check, JSON-only writes, the
1 MB body limit, security headers on every response, and a last-resort error handler that never
sends a stack trace. `current_user` is the one dependency that sign-in will replace later.
"""

from __future__ import annotations

import json
import logging
from dataclasses import dataclass

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from .config import Settings

log = logging.getLogger("accountable")

MAX_BODY = 1024 * 1024
WRITE_METHODS = {"POST", "PUT", "PATCH", "DELETE"}

SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"cache-control", b"no-store"),
    (b"content-security-policy", b"default-src 'none'; frame-ancestors 'none'"),
]
_SECURITY_NAMES = {name for name, _ in SECURITY_HEADERS}


@dataclass(frozen=True)
class User:
    id: int
    name: str


LOCAL_USER = User(id=1, name="Local salesperson")


def current_user() -> User:
    """The signed-in user. Until sign-in arrives, the single local user."""
    return LOCAL_USER


class BodyTooLarge(Exception):
    pass


def _json_body(status: int, detail: str) -> tuple[int, bytes]:
    return status, json.dumps({"detail": detail, "field": None}).encode()


class SecurityMiddleware:
    def __init__(self, app: ASGIApp, settings: Settings) -> None:
        self.app = app
        self.settings = settings

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        headers = {k.decode("latin-1").lower(): v.decode("latin-1") for k, v in scope["headers"]}
        method = scope["method"].upper()

        refusal = self._check(headers, method)
        if refusal:
            await self._send_json(send, *refusal)
            return

        received = 0

        async def limited_receive() -> Message:
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > MAX_BODY:
                    raise BodyTooLarge()
            return message

        started = False

        async def secure_send(message: Message) -> None:
            nonlocal started
            if message["type"] == "http.response.start":
                started = True
                kept = [
                    (k, v)
                    for k, v in message.get("headers", [])
                    if k.lower() not in _SECURITY_NAMES and not k.lower().startswith(b"access-control-")
                ]
                message = {**message, "headers": kept + SECURITY_HEADERS}
            await send(message)

        try:
            await self.app(scope, limited_receive, secure_send)
        except BodyTooLarge:
            if not started:
                await self._send_json(send, *_json_body(413, "The request is too large. The limit is 1 MB."))
        except Exception:  # noqa: BLE001 - the last line of defence: log it here, never send it
            log.exception("Unhandled error on %s %s", method, scope.get("path"))
            if not started:
                await self._send_json(send, *_json_body(500, "Something went wrong on the server. Please try again."))

    def _check(self, headers: dict[str, str], method: str) -> tuple[int, bytes] | None:
        host = headers.get("host", "")
        if host not in self.settings.allowed_hosts:
            return _json_body(400, "This server only answers requests made on this computer.")

        origin = headers.get("origin")
        if origin is not None and origin not in self.settings.allowed_origins:
            return _json_body(403, "Requests from other websites are not allowed.")

        if method in WRITE_METHODS:
            content_type = headers.get("content-type", "").split(";")[0].strip().lower()
            if content_type != "application/json":
                return _json_body(415, "Changes must be sent as JSON.")

        length = headers.get("content-length")
        if length is not None:
            try:
                if int(length) > MAX_BODY:
                    return _json_body(413, "The request is too large. The limit is 1 MB.")
            except ValueError:
                return _json_body(400, "The request has an invalid length.")
        return None

    @staticmethod
    async def _send_json(send: Send, status: int, body: bytes) -> None:
        await send(
            {
                "type": "http.response.start",
                "status": status,
                "headers": [
                    (b"content-type", b"application/json"),
                    (b"content-length", str(len(body)).encode()),
                    *SECURITY_HEADERS,
                ],
            }
        )
        await send({"type": "http.response.body", "body": body})
