"""ToolBharat FastAPI Application Entrypoint."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.config import STATIC_DIR, settings
from app.routers import pages, seo

app = FastAPI(
    title=settings.site_name,
    description=settings.site_tagline,
    version="1.0.0",
)

# Compress HTML, JSON, CSS, JS, and XML payloads (~70-80% smaller over 4G / Render free tier)
app.add_middleware(GZipMiddleware, minimum_size=500)


@app.middleware("http")
async def cache_and_security_headers(request: Request, call_next):
    response = await call_next(request)
    path = request.url.path

    # Security & privacy hygiene
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"

    # Strict Content Security Policy
    csp_directives = [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://pagead2.googlesyndication.com https://adservice.google.com",
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net",
        "img-src 'self' data: blob: https://pagead2.googlesyndication.com https://*.google.com https://*.doubleclick.net",
        "font-src 'self' data: https://cdn.jsdelivr.net",
        "connect-src 'self' blob: data: https://cdn.jsdelivr.net",
        "worker-src 'self' blob:",
        "frame-src 'self' https://googleads.g.doubleclick.net https://*.google.com",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
    ]
    response.headers["Content-Security-Policy"] = "; ".join(csp_directives)

    # HSTS if served over HTTPS
    if request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https":
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"

    # Cache strategy: zero stale dev cache locally; fast edge caching on Render free tier
    if settings.debug:
        if path.startswith("/static") or not path.startswith("/api"):
            response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
    else:
        if path.startswith("/static"):
            response.headers["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=3600"
        elif path in {"/sitemap.xml", "/robots.txt"}:
            response.headers["Cache-Control"] = "public, max-age=1800"
        elif not path.startswith("/api"):
            response.headers["Cache-Control"] = "public, max-age=600, stale-while-revalidate=300"

    return response


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/favicon.ico", include_in_schema=False)
async def favicon():
    return FileResponse(STATIC_DIR / "favicon.svg", media_type="image/svg+xml")


@app.get("/sw.js", include_in_schema=False)
async def service_worker():
    return FileResponse(STATIC_DIR / "sw.js", media_type="application/javascript")


@app.api_route("/health", methods=["GET", "HEAD"])
async def health_check():
    return {
        "status": "ok",
        "site": settings.site_name,
        "client_side_privacy": True,
        "ads_enabled": settings.ads_enabled,
        "jobs_portal": settings.jobs_portal_url,
    }


app.include_router(seo.router)
app.include_router(pages.router)


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app.main:app",
        host="127.0.0.1",
        port=settings.port,
        reload=settings.debug,
        reload_includes=["app/*.py", "app/**/*.py", ".env"],
        reload_excludes=["__pycache__/*", ".git/*"],
    )
