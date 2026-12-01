"""ToolBharat FastAPI Application Entrypoint."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from starlette.datastructures import MutableHeaders
from starlette.types import ASGIApp, Receive, Scope, Send

from app.config import STATIC_DIR, settings
from app.routers import pages, seo

app = FastAPI(
    title=settings.site_name,
    description=settings.site_tagline,
    version="1.0.0",
)


class SecurityHeadersMiddleware:
    """Pure ASGI middleware for zero-overhead, non-blocking security headers and caching."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        scheme = scope.get("scheme", "http")

        async def send_wrapper(message: dict) -> None:
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
                headers["X-Frame-Options"] = "SAMEORIGIN"
                headers["Permissions-Policy"] = "camera=(self), microphone=(), geolocation=()"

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
                headers["Content-Security-Policy"] = "; ".join(csp_directives)

                # Check HSTS for HTTPS or reverse proxy (Render)
                raw_headers = dict(scope.get("headers", []))
                proto = raw_headers.get(b"x-forwarded-proto", b"").decode("latin-1")
                if scheme == "https" or proto == "https":
                    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains; preload"

                # Cache control
                is_html_page = (
                    not path.startswith("/static")
                    and not path.startswith("/api")
                    and path not in {"/sitemap.xml", "/robots.txt", "/ads.txt", "/manifest.webmanifest", "/sw.js"}
                )
                if is_html_page:
                    existing_vary = headers.get("Vary", "")
                    vary_parts = [v.strip() for v in existing_vary.split(",") if v.strip()]
                    if "Cookie" not in vary_parts:
                        vary_parts.append("Cookie")
                    headers["Vary"] = ", ".join(vary_parts)

                if path == "/sw.js":
                    headers["Cache-Control"] = "no-cache, must-revalidate"
                elif settings.debug:
                    if path.startswith("/static") or not path.startswith("/api"):
                        headers["Cache-Control"] = "no-store, no-cache, must-revalidate"
                else:
                    if path.startswith("/static"):
                        headers["Cache-Control"] = "public, max-age=86400, stale-while-revalidate=3600"
                    elif path in {"/sitemap.xml", "/robots.txt", "/ads.txt"}:
                        headers["Cache-Control"] = "public, max-age=1800"
                    elif is_html_page:
                        headers["Cache-Control"] = "private, no-cache, must-revalidate"

            await send(message)

        await self.app(scope, receive, send_wrapper)


# Middlewares: GZip compression inside, Security/Cache/Vary headers outside
app.add_middleware(GZipMiddleware, minimum_size=500)
app.add_middleware(SecurityHeadersMiddleware)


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
        "turso_configured": settings.turso_enabled,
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
