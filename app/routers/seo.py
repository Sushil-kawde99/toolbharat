"""SEO, Sitemap, Robots, PWA Manifest, and i18n API endpoints."""

from __future__ import annotations

from datetime import date
from xml.sax.saxutils import escape

from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse, PlainTextResponse, Response

from app.config import get_exams_data, get_i18n_bundle, get_tools_catalog, settings

router = APIRouter()


def resolve_base_url(request: Request) -> str:
    """Resolve canonical public base URL safely for localhost or production."""
    if not settings.debug and settings.site_url.startswith("https://"):
        return settings.site_url
    host = request.headers.get("x-forwarded-host") or request.headers.get("host")
    proto = request.headers.get("x-forwarded-proto") or request.url.scheme or "http"
    if host:
        return f"{proto}://{host}".rstrip("/")
    return settings.site_url


@router.get("/robots.txt", response_class=PlainTextResponse, include_in_schema=False)
async def robots_txt(request: Request) -> str:
    base = resolve_base_url(request)
    return (
        "User-agent: *\n"
        "Allow: /\n"
        "Disallow: /api/\n\n"
        f"Sitemap: {base}/sitemap.xml\n"
    )


@router.get("/ads.txt", response_class=PlainTextResponse, include_in_schema=False)
async def ads_txt() -> str:
    if settings.adsense_publisher_id:
        clean_pub = settings.adsense_publisher_id.replace("ca-", "")
        return f"google.com, {clean_pub}, DIRECT, f08c47fec0942fa0\n"
    return "# google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0\n"


@router.get("/sitemap.xml", include_in_schema=False)
async def sitemap_xml(request: Request) -> Response:
    base = resolve_base_url(request)
    today = date.today().isoformat()
    catalog = get_tools_catalog()
    exams = get_exams_data()

    urls: list[tuple[str, str, str]] = [
        (f"{base}/", "weekly", "1.0"),
    ]

    for cat in catalog.get("categories", []):
        urls.append((f"{base}/{cat['slug']}", "weekly", "0.9"))

    for tool in catalog.get("tools", []):
        if tool.get("external"):
            continue
        urls.append((f"{base}{tool['url']}", "weekly", "0.85"))

    for exam in exams:
        urls.append((f"{base}/photo-signature-size/{exam['slug']}", "monthly", "0.85"))

    for static_slug in ("about", "contact", "privacy-policy", "terms", "disclaimer"):
        urls.append((f"{base}/{static_slug}", "monthly", "0.5"))

    entries = [
        (
            "  <url>\n"
            f"    <loc>{escape(loc)}</loc>\n"
            f"    <lastmod>{today}</lastmod>\n"
            f"    <changefreq>{freq}</changefreq>\n"
            f"    <priority>{prio}</priority>\n"
            "  </url>"
        )
        for loc, freq, prio in urls
    ]
    xml_doc = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(entries)
        + "\n</urlset>\n"
    )
    return Response(content=xml_doc, media_type="application/xml; charset=utf-8")


@router.get("/manifest.webmanifest", include_in_schema=False)
async def pwa_manifest() -> JSONResponse:
    manifest = {
        "name": f"{settings.site_name} — Free Privacy-First Utility Tools",
        "short_name": settings.site_name,
        "start_url": "/",
        "display": "standalone",
        "background_color": "#0f172a",
        "theme_color": "#0f172a",
        "description": settings.site_tagline,
        "icons": [
            {
                "src": "/static/favicon.svg",
                "sizes": "any",
                "type": "image/svg+xml",
                "purpose": "any maskable",
            }
        ],
    }
    return JSONResponse(content=manifest, media_type="application/manifest+json")


@router.get("/api/i18n/{lang}")
async def i18n_json(lang: str) -> JSONResponse:
    return JSONResponse(content=get_i18n_bundle(lang))
