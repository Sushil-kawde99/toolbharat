"""Phase 1 tests: config, datasets (exams, rates, i18n), SEO sitemap/robots, and core HTML routes."""

from __future__ import annotations

import xml.etree.ElementTree as ET
from fastapi.testclient import TestClient

from app.config import (
    get_exams_data,
    get_i18n_bundle,
    get_rates_config,
    get_tools_catalog,
    settings,
)
from app.main import app

client = TestClient(app)


def test_exams_dataset_validity() -> None:
    exams = get_exams_data()
    assert len(exams) >= 14
    slugs = set()
    for ex in exams:
        assert ex["slug"] and ex["slug"] not in slugs
        slugs.add(ex["slug"])
        p = ex["photo"]
        s = ex["signature"]
        assert p["width_px"] > 0 and p["height_px"] > 0
        assert 1 <= p["min_kb"] <= p["max_kb"]
        assert s["width_px"] > 0 and s["height_px"] > 0
        assert 1 <= s["min_kb"] <= s["max_kb"]
        assert ex["age_relaxation_note"]


def test_rates_and_i18n_consistency() -> None:
    rates = get_rates_config()
    assert "last_updated" in rates
    assert "disclaimer" in rates
    assert rates["gst"]["default_pct"] in rates["gst"]["slabs_pct"]

    en = get_i18n_bundle("en")
    mr = get_i18n_bundle("mr")
    hi = get_i18n_bundle("hi")
    assert set(en.keys()) == set(mr.keys()) == set(hi.keys())


def test_health_and_home_seo_metadata() -> None:
    h = client.get("/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"
    assert h.json()["client_side_privacy"] is True

    home = client.get("/")
    assert home.status_code == 200
    assert settings.site_name in home.text
    assert 'rel="canonical"' in home.text
    assert '"@type": "WebApplication"' in home.text
    assert '"@type": "BreadcrumbList"' in home.text
    assert '"@type": "FAQPage"' in home.text
    # Ensure AdSense scripts do NOT leak when publisher ID is blank
    if not settings.ads_enabled:
        assert "pagead2.googlesyndication.com" not in home.text


def test_dynamic_sitemap_and_robots() -> None:
    rob = client.get("/robots.txt")
    assert rob.status_code == 200
    assert "Sitemap:" in rob.text
    assert "/sitemap.xml" in rob.text

    sm = client.get("/sitemap.xml")
    assert sm.status_code == 200
    assert "application/xml" in sm.headers["content-type"]

    root = ET.fromstring(sm.text)
    ns = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = {el.text for el in root.findall("s:url/s:loc", ns) if el.text}

    catalog = get_tools_catalog()
    exams = get_exams_data()
    assert any(loc.endswith("/") for loc in locs)
    for cat in catalog["categories"]:
        assert any(loc.endswith(f"/{cat['slug']}") for loc in locs)
    for ex in exams:
        assert any(loc.endswith(f"/photo-signature-size/{ex['slug']}") for loc in locs)


def test_category_hubs_static_pages_and_manifest() -> None:
    for path in (
        "/pdf-tools",
        "/image-tools",
        "/exam-tools",
        "/calculators",
        "/resume-tools",
        "/about",
        "/contact",
        "/privacy-policy",
        "/terms",
        "/disclaimer",
        "/photo-signature-size/ssc-cgl",
        "/photo-signature-size/maharashtra-police-bharti",
        "/pdf-tools/pdf-editor",
    ):
        res = client.get(path)
        assert res.status_code == 200, f"Unexpected status {res.status_code} for {path}"

    mf = client.get("/manifest.webmanifest")
    assert mf.status_code == 200
    assert settings.site_name in mf.json()["name"]

    mr_api = client.get("/api/i18n/mr")
    assert mr_api.status_code == 200
    assert mr_api.json()["lang_code"] == "mr"

    missing = client.get("/nonexistent-page-xyz")
    assert missing.status_code == 404
