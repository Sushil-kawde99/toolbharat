"""Automated tests for Phase 1 Performance, Tailwind standalone build, Security Headers & SW."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_compiled_css_served_and_no_tailwind_cdn() -> None:
    # 1. Verify app.min.css is served
    css_res = client.get("/static/css/app.min.css")
    assert css_res.status_code == 200
    assert len(css_res.text) > 10000
    # Must contain essential utility classes
    assert "bg-slate-900" in css_res.text
    assert "dark" in css_res.text

    # 2. Verify cdn.tailwindcss.com is completely removed from HTML pages
    for path in ("/", "/offline", "/pdf-tools/pdf-editor", "/calculators/emi-calculator"):
        page_res = client.get(path)
        assert page_res.status_code == 200
        assert "cdn.tailwindcss.com" not in page_res.text
        assert "app.min.css" in page_res.text


def test_strict_security_headers_present() -> None:
    res = client.get("/")
    assert res.status_code == 200

    headers = res.headers
    assert headers.get("x-content-type-options") == "nosniff"
    assert headers.get("referrer-policy") == "strict-origin-when-cross-origin"
    assert headers.get("x-frame-options") == "SAMEORIGIN"
    assert "camera=(self)" in headers.get("permissions-policy", "")
    assert "microphone=()" in headers.get("permissions-policy", "")

    csp = headers.get("content-security-policy", "")
    assert "default-src 'self'" in csp
    assert "cdn.jsdelivr.net" in csp
    assert "object-src 'none'" in csp


def test_offline_fallback_and_upgraded_service_worker() -> None:
    off_res = client.get("/offline")
    assert off_res.status_code == 200
    assert "offline" in off_res.text.lower()
    assert "toolbharat" in off_res.text.lower()

    sw_res = client.get("/sw.js")
    assert sw_res.status_code == 200
    assert "toolbharat-v4-i18n" in sw_res.text
    assert "PRECACHE_ASSETS" in sw_res.text
    assert "/offline" in sw_res.text
