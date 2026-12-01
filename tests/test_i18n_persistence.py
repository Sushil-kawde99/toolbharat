"""Verify multi-language (EN/MR/HI) persistence, headers, Service Worker, and Marathi/Hindi template rendering."""

from __future__ import annotations

from typing import Any

from app.config import STATIC_DIR, get_i18n_bundle
from app.main import app


def _run_coro_sync(coro: Any) -> Any:
    """Drive a non-blocking ASGI coroutine to completion without creating a socketpair event loop."""
    try:
        while True:
            coro.send(None)
    except StopIteration as exc:
        return exc.value


def _asgi_get_sync(path: str, cookie: str = "") -> tuple[int, dict[str, str], str]:
    headers = [(b"host", b"127.0.0.1:8000")]
    if cookie:
        headers.append((b"cookie", cookie.encode("latin-1")))
    scope = {
        "type": "http",
        "asgi": {"version": "3.0"},
        "http_version": "1.1",
        "method": "GET",
        "scheme": "http",
        "path": path,
        "raw_path": path.encode("ascii"),
        "query_string": b"",
        "headers": headers,
        "client": ("127.0.0.1", 12345),
        "server": ("127.0.0.1", 8000),
    }
    sent: list[dict] = []

    async def receive() -> dict:
        return {"type": "http.request", "body": b"", "more_body": False}

    async def send(msg: dict) -> None:
        sent.append(msg)

    _run_coro_sync(app(scope, receive, send))
    status = next(m["status"] for m in sent if m["type"] == "http.response.start")
    resp_headers = {
        k.decode("latin-1").lower(): v.decode("latin-1")
        for m in sent
        if m["type"] == "http.response.start"
        for k, v in m["headers"]
    }
    body = b"".join(m.get("body", b"") for m in sent if m["type"] == "http.response.body").decode("utf-8")
    return status, resp_headers, body


def test_i18n_bundles_have_consistent_keys() -> None:
    en = get_i18n_bundle("en")
    mr = get_i18n_bundle("mr")
    hi = get_i18n_bundle("hi")
    missing_mr = set(en.keys()) - set(mr.keys())
    missing_hi = set(en.keys()) - set(hi.keys())
    assert not missing_mr, f"Missing keys in mr.json: {missing_mr}"
    assert not missing_hi, f"Missing keys in hi.json: {missing_hi}"


def test_language_cookie_persists_across_pdf_pages_without_stale_cache() -> None:
    for path in (
        "/",
        "/pdf-tools",
        "/pdf-tools/pdf-editor",
        "/pdf-tools/merge-pdf",
        "/pdf-tools/split-pdf",
        "/pdf-tools/compress-pdf",
    ):
        s_en, h_en, b_en = _asgi_get_sync(path)
        s_mr, h_mr, b_mr = _asgi_get_sync(path, "tb_lang=mr")
        s_hi, h_hi, b_hi = _asgi_get_sync(path, "tb_lang=hi")

        assert s_en == 200 and s_mr == 200 and s_hi == 200
        assert "Cookie" in h_mr.get("vary", "")
        assert "no-cache" in h_mr.get("cache-control", "")

        assert 'data-rendered-lang="en"' in b_en
        assert "100% Client-Side" in b_en

        assert 'data-rendered-lang="mr"' in b_mr
        assert "PDF टूल्स" in b_mr
        assert '<option value="mr" selected>' in b_mr

        assert 'data-rendered-lang="hi"' in b_hi
        assert "इमेज टूल्स" in b_hi
        assert '<option value="hi" selected>' in b_hi


def test_service_worker_and_client_js_persist_language() -> None:
    sw_text = (STATIC_DIR / "sw.js").read_text(encoding="utf-8")
    assert "toolbharat-v4-i18n" in sw_text
    assert "CLEAR_HTML_CACHE" in sw_text
    assert "/api/i18n/mr" in sw_text

    app_js = (STATIC_DIR / "js" / "core" / "app.js").read_text(encoding="utf-8")
    assert "localStorage.setItem(\"tb_lang\"" in app_js
    assert "pageshow" in app_js
    assert "clearCachedHtmlPages" in app_js


def test_active_navigation_tab_highlighted_per_route() -> None:
    expected = [
        ("/pdf-tools", "/pdf-tools"),
        ("/pdf-tools/pdf-editor", "/pdf-tools"),
        ("/image-tools", "/image-tools"),
        ("/exam-tools", "/exam-tools"),
        ("/photo-signature-size/ssc-cgl", "/exam-tools"),
        ("/calculators", "/calculators"),
        ("/text-tools", "/text-tools"),
        ("/resume-tools", "/resume-tools"),
    ]
    for path, active_href in expected:
        status, _, body = _asgi_get_sync(path)
        assert status == 200
        assert f'href="{active_href}"' in body
        assert 'aria-current="page"' in body
        assert "bg-indigo-600 text-white" in body
        assert "Active</span>" in body


def test_passport_photo_studio_camera_pdf_and_turso_config() -> None:
    status, headers, body = _asgi_get_sync("/image-tools/passport-photo-maker")
    assert status == 200
    assert "camera=(self)" in headers.get("permissions-policy", "")
    assert "Option 1: Upload Any Photo" in body
    assert "Option 2: Click Live Photo (Camera)" in body
    assert "ppSnapNowBtn" in body
    assert "downloadSinglePdfBtn" in body
    assert "downloadSheetPdfBtn" in body
    assert "jspdf@2.5.1" in body

    from app.turso_db import _http_endpoint, settings
    assert settings.turso_enabled is False
    assert _http_endpoint() == "/v2/pipeline"


def test_vercel_deployment_files_valid() -> None:
    import json
    from pathlib import Path
    from api.index import app as vercel_app

    assert vercel_app is app
    root = Path(__file__).resolve().parent.parent
    vj = json.loads((root / "vercel.json").read_text(encoding="utf-8"))
    assert vj["functions"]["api/index.py"]["includeFiles"] == "app/**"
    assert vj["rewrites"][0]["destination"] == "/api/index.py"
    vi = (root / ".vercelignore").read_text(encoding="utf-8")
    assert "tailwindcss.exe" in vi



