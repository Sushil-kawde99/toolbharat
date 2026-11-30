"""Comprehensive offline verification test for ToolBharat (All 34 tools, 15 Exams, Templates, SEO & Schemas)."""

from __future__ import annotations

from pathlib import Path
from app.config import (
    TEMPLATES_DIR,
    STATIC_DIR,
    get_all_tools_seo,
    get_exams_data,
    get_tools_catalog,
)
from app.routers.pages import TOOL_TEMPLATE_MAP, templates


def test_catalog_and_categories_structure() -> None:
    catalog = get_tools_catalog()
    assert len(catalog["categories"]) == 6
    cat_slugs = {c["slug"] for c in catalog["categories"]}
    assert cat_slugs == {"pdf-tools", "image-tools", "exam-tools", "calculators", "resume-tools", "text-tools"}

    internal_tools = [t for t in catalog["tools"] if not t.get("external")]
    assert len(internal_tools) == 34, f"Expected 34 internal tools, got {len(internal_tools)}"

    for tool in internal_tools:
        assert tool["slug"] in TOOL_TEMPLATE_MAP, f"Tool {tool['slug']} missing from TOOL_TEMPLATE_MAP"
        tpl_path = TEMPLATES_DIR / TOOL_TEMPLATE_MAP[tool["slug"]]
        assert tpl_path.exists(), f"Template missing on disk: {tpl_path}"


def test_all_34_tools_seo_depth_over_300_words() -> None:
    catalog = get_tools_catalog()
    seo_map = get_all_tools_seo()
    internal_tools = [t for t in catalog["tools"] if not t.get("external")]

    for tool in internal_tools:
        slug = tool["slug"]
        assert slug in seo_map, f"Missing SEO article for {slug}"
        doc = seo_map[slug]
        assert len(doc["steps"]) >= 3, f"Steps missing for {slug}"
        assert len(doc["faqs"]) >= 2, f"FAQs missing for {slug}"
        for faq in doc["faqs"]:
            assert "q" in faq and "a" in faq, f"Malformed FAQ in {slug}"
        wc = len(" ".join(doc["article_paragraphs"]).split())
        assert wc >= 300, f"SEO content thin ({wc} words) for {slug}"


def test_all_15_govt_exam_presets() -> None:
    exams = get_exams_data()
    assert len(exams) == 15, f"Expected 15 exam presets, got {len(exams)}"
    for ex in exams:
        assert "slug" in ex and "name" in ex and "full_name" in ex and "authority" in ex
        assert "photo" in ex and "signature" in ex
        p = ex["photo"]
        s = ex["signature"]
        assert p["min_kb"] > 0 and p["max_kb"] >= p["min_kb"]
        assert s["min_kb"] > 0 and s["max_kb"] >= s["min_kb"]


def test_all_templates_compile_cleanly() -> None:
    catalog = get_tools_catalog()
    for slug, tpl_name in TOOL_TEMPLATE_MAP.items():
        tpl = templates.get_template(tpl_name)
        assert tpl is not None, f"Failed to parse Jinja2 template {tpl_name} for {slug}"

    # Verify sitemap_html.html and home.html
    assert templates.get_template("sitemap_html.html") is not None
    assert templates.get_template("home.html") is not None
    assert templates.get_template("offline.html") is not None


def test_compiled_css_and_pwa_files() -> None:
    css_file = STATIC_DIR / "css" / "app.min.css"
    assert css_file.exists()
    assert css_file.stat().st_size > 15000

    sw_file = STATIC_DIR / "sw.js"
    assert sw_file.exists()
    content = sw_file.read_text(encoding="utf-8")
    assert "toolbharat-v3-phase1" in content
    assert "/offline" in content
