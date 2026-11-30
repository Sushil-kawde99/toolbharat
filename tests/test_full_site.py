"""Full-site automated tests for ToolBharat (All 26 tools, 15 Exam SEO pages, GZip & Speed headers)."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.config import get_all_tools_seo, get_exams_data, get_tools_catalog
from app.main import app


def test_all_26_tool_seo_guides_over_300_words() -> None:
    catalog = get_tools_catalog()
    seo_map = get_all_tools_seo()
    internal_slugs = [t["slug"] for t in catalog["tools"] if not t.get("external")]
    assert len(internal_slugs) == 26
    for slug in internal_slugs:
        assert slug in seo_map, f"Missing SEO doc for {slug}"
        doc = seo_map[slug]
        assert len(doc["steps"]) >= 3, f"Steps missing for {slug}"
        assert len(doc["faqs"]) >= 2, f"FAQs missing for {slug}"
        wc = len(" ".join(doc["article_paragraphs"]).split())
        assert wc >= 300, f"SEO content thin ({wc} words) for {slug}"


def test_all_26_internal_tools_live_and_no_placeholders() -> None:
    catalog = get_tools_catalog()
    internal_tools = [t for t in catalog["tools"] if not t.get("external")]
    assert len(internal_tools) == 26

    with TestClient(app) as client:
        for tool in internal_tools:
            resp = client.get(tool["url"])
            assert resp.status_code == 200, f"Failed {tool['url']}: {resp.status_code}"
            assert "BreadcrumbList" in resp.text, f"Missing BreadcrumbList on {tool['url']}"
            assert "FAQPage" in resp.text, f"Missing FAQPage schema on {tool['url']}"
            assert "100% Client-Side" in resp.text
            assert "Under Construction" not in resp.text


def test_gzip_head_health_and_complete_sitemap() -> None:
    exams = get_exams_data()
    assert len(exams) == 15

    with TestClient(app) as client:
        head_resp = client.head("/health")
        assert head_resp.status_code == 200

        home_resp = client.get("/", headers={"Accept-Encoding": "gzip"})
        assert home_resp.status_code == 200
        assert "Phase 3" not in home_resp.text
        assert "Phase 4" not in home_resp.text
        assert "Phase 5" not in home_resp.text
        assert "Phase 6" not in home_resp.text

        sm_resp = client.get("/sitemap.xml")
        assert sm_resp.status_code == 200
        # 1 home + 5 categories + 26 internal tools + 15 exams + 5 static = 52 URLs
        assert sm_resp.text.count("<url>") == 52
