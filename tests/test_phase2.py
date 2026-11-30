"""Phase 2 tests: all 8 Image & Govt Exam routes, programmatic Exam SEO pages, FAQ JSON-LD, and SEO word counts."""

from __future__ import annotations

from fastapi.testclient import TestClient

from app.config import get_exams_data, get_phase2_seo
from app.main import app

client = TestClient(app)

PHASE2_TOOL_URLS = [
    "/image-tools/compress-to-kb",
    "/image-tools/image-resizer",
    "/image-tools/crop-rotate-flip",
    "/image-tools/image-converter",
    "/image-tools/passport-photo-maker",
    "/image-tools/photo-signature-joiner",
    "/exam-tools/exam-photo-resizer",
    "/exam-tools/exam-presets-directory",
]


def test_phase2_seo_json_loaded_and_word_counts() -> None:
    seo_map = get_phase2_seo()
    assert len(seo_map) == 8
    for slug, doc in seo_map.items():
        assert len(doc["steps"]) >= 3, f"Steps too short for {slug}"
        assert len(doc["faqs"]) >= 2, f"Missing FAQs for {slug}"
        words = " ".join(doc["article_paragraphs"]).split()
        assert len(words) >= 300, f"Article content thin ({len(words)} words) for {slug}"


def test_all_phase2_image_and_exam_routes() -> None:
    for url in PHASE2_TOOL_URLS:
        res = client.get(url)
        assert res.status_code == 200, f"Failed {url} with {res.status_code}"
        assert '"@type": "FAQPage"' in res.text, f"Missing FAQPage schema on {url}"
        assert '"@type": "BreadcrumbList"' in res.text, f"Missing BreadcrumbList on {url}"
        assert "100% Client-Side" in res.text


def test_all_programmatic_exam_seo_pages() -> None:
    exams = get_exams_data()
    assert len(exams) == 15
    for ex in exams:
        url = f"/photo-signature-size/{ex['slug']}"
        res = client.get(url)
        assert res.status_code == 200, f"Exam page failed: {url}"
        assert ex["name"] in res.text
        assert f"{ex['photo']['min_kb']}–{ex['photo']['max_kb']} KB" in res.text
        assert '"@type": "FAQPage"' in res.text
        assert f'value="{ex["slug"]}" selected' in res.text
