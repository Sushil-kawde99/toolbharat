"""Optional Turso (libSQL HTTP API) helper for non-file metadata (anonymous usage counters & feedback).

User files (PDFs, photos, signatures) NEVER leave the browser and are NEVER stored in Turso.
When TURSO_DATABASE_URL and TURSO_AUTH_TOKEN are unset, all helpers safely no-op at Rs 0 cost.
"""

from __future__ import annotations

from typing import Any

import httpx

from app.config import settings


def _http_endpoint() -> str:
    url = settings.turso_database_url.rstrip("/")
    if url.startswith("libsql://"):
        url = "https://" + url[len("libsql://"):]
    elif url.startswith("ws://"):
        url = "http://" + url[len("ws://"):]
    elif url.startswith("wss://"):
        url = "https://" + url[len("wss://"):]
    return f"{url}/v2/pipeline"


async def turso_execute(sql: str, args: list[Any] | None = None) -> dict[str, Any] | None:
    """Execute a single parameterized SQL statement via Turso's v2 HTTP pipeline."""
    if not settings.turso_enabled:
        return None

    formatted_args = []
    for val in args or []:
        if val is None:
            formatted_args.append({"type": "null"})
        elif isinstance(val, int):
            formatted_args.append({"type": "integer", "value": str(val)})
        elif isinstance(val, float):
            formatted_args.append({"type": "float", "value": val})
        else:
            formatted_args.append({"type": "text", "value": str(val)})

    payload = {
        "requests": [
            {"type": "execute", "stmt": {"sql": sql, "args": formatted_args}},
            {"type": "close"},
        ]
    }
    headers = {
        "Authorization": f"Bearer {settings.turso_auth_token}",
        "Content-Type": "application/json",
    }

    async with httpx.AsyncClient(timeout=5.0) as client:
        resp = await client.post(_http_endpoint(), json=payload, headers=headers)
        resp.raise_for_status()
        return resp.json()


async def init_turso_schema() -> None:
    """Create lightweight non-PII tables if Turso is configured."""
    if not settings.turso_enabled:
        return
    await turso_execute(
        "CREATE TABLE IF NOT EXISTS tool_usage (slug TEXT PRIMARY KEY, hits INTEGER NOT NULL DEFAULT 0, updated_at TEXT DEFAULT CURRENT_TIMESTAMP)"
    )
    await turso_execute(
        "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, email TEXT, message TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP)"
    )


async def record_tool_hit(slug: str) -> None:
    """Increment anonymous counter for a tool slug (no user data)."""
    if not settings.turso_enabled or not slug:
        return
    await turso_execute(
        "INSERT INTO tool_usage (slug, hits, updated_at) VALUES (?, 1, CURRENT_TIMESTAMP) "
        "ON CONFLICT(slug) DO UPDATE SET hits = hits + 1, updated_at = CURRENT_TIMESTAMP",
        [slug[:80]],
    )
