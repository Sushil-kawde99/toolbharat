"""Centralized configuration and dataset loaders for ToolBharat."""

from __future__ import annotations

import json
import os
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from dotenv import load_dotenv

APP_DIR = Path(__file__).resolve().parent
BASE_DIR = APP_DIR.parent
DATA_DIR = APP_DIR / "data"
TEMPLATES_DIR = APP_DIR / "templates"
STATIC_DIR = APP_DIR / "static"

load_dotenv(BASE_DIR / ".env", override=True)


@dataclass(frozen=True)
class Settings:
    site_name: str = os.getenv("SITE_NAME", "ToolBharat").strip() or "ToolBharat"
    site_tagline: str = (
        os.getenv("SITE_TAGLINE", "Free Client-Side PDF, Image, Govt Exam & Calculator Tools for India").strip()
    )
    site_url: str = os.getenv("SITE_URL", "http://127.0.0.1:8000").strip().rstrip("/")
    jobs_portal_url: str = (
        os.getenv("JOBS_PORTAL_URL", "https://naukri-jobs-india.onrender.com").strip().rstrip("/")
    )
    contact_email: str = os.getenv("CONTACT_EMAIL", "support@toolbharat.in").strip()
    adsense_publisher_id: str = os.getenv("ADSENSE_PUBLISHER_ID", "").strip()
    google_site_verification: str = os.getenv("GOOGLE_SITE_VERIFICATION", "").strip()
    turso_database_url: str = os.getenv("TURSO_DATABASE_URL", "").strip()
    turso_auth_token: str = os.getenv("TURSO_AUTH_TOKEN", "").strip()
    debug: bool = os.getenv("DEBUG", "false").strip().lower() in {"1", "true", "yes", "on"}
    port: int = int(os.getenv("PORT", "8000"))

    @property
    def ads_enabled(self) -> bool:
        return self.adsense_publisher_id.startswith("ca-pub-")

    @property
    def turso_enabled(self) -> bool:
        return bool(self.turso_database_url and self.turso_auth_token)


settings = Settings()


@lru_cache(maxsize=16)
def _load_json(path_str: str) -> Any:
    path = Path(path_str)
    with path.open("r", encoding="utf-8") as f:
        return json.load(f)


def get_tools_catalog() -> dict[str, Any]:
    """Return categories and all tool definitions."""
    return _load_json(str(DATA_DIR / "tools_catalog.json"))


def get_exams_data() -> list[dict[str, Any]]:
    """Return Indian competitive & govt exam photo/signature presets."""
    return _load_json(str(DATA_DIR / "exams.json"))


def get_rates_config() -> dict[str, Any]:
    """Return financial, GST, and Income Tax slab rates."""
    return _load_json(str(DATA_DIR / "rates.json"))


def get_i18n_bundle(lang: str = "en") -> dict[str, str]:
    """Return UI translations for 'en', 'mr', or 'hi'."""
    safe_lang = lang if lang in {"en", "mr", "hi"} else "en"
    return _load_json(str(DATA_DIR / "i18n" / f"{safe_lang}.json"))


def get_phase2_seo() -> dict[str, Any]:
    """Return SEO articles, steps, FAQs, and related links for Phase 2 tools."""
    return _load_json(str(DATA_DIR / "phase2_seo.json"))


def get_all_tools_seo() -> dict[str, Any]:
    """Return merged SEO articles, steps, FAQs, and related links for all tools."""
    merged: dict[str, Any] = {}
    merged.update(get_phase2_seo())
    merged.update(_load_json(str(DATA_DIR / "tools_seo_more.json")))
    return merged


LIVE_MAX_PHASE = 6
