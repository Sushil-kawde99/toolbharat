"""HTML Page routes for Home, Category Hubs, Legal Static Pages, and Phase 1 Tool Previews."""

from __future__ import annotations

import json
from typing import Any

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse
from fastapi.templating import Jinja2Templates

from app.config import (
    LIVE_MAX_PHASE,
    STATIC_DIR,
    TEMPLATES_DIR,
    get_all_tools_seo,
    get_exams_data,
    get_i18n_bundle,
    get_rates_config,
    get_tools_catalog,
    settings,
)
from app.routers.seo import resolve_base_url

router = APIRouter()
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))
templates.env.auto_reload = settings.debug


STATIC_PAGES_CONTENT: dict[str, dict[str, Any]] = {
    "about": {
        "title": f"About {settings.site_name}",
        "h1": f"About {settings.site_name} — Built for Speed, Privacy & India",
        "description": f"Learn how {settings.site_name} delivers 100% browser-based PDF, Image, Govt Exam and Calculator tools at ₹0 cost with zero file uploads.",
        "sections": [
            {
                "heading": "Why We Built This Platform",
                "paragraphs": [
                    f"{settings.site_name} was created with a simple goal: every Indian student, job aspirant, freelancer, and small business owner deserves fast, trustworthy digital utilities without hidden paywalls, watermarks, or forced signups.",
                    "Applying for government recruitments like SSC CGL, MPSC, IBPS, UPSC, Police Bharti, or NEET/JEE often forces applicants to hunt across ad-heavy websites that demand uploading sensitive identity documents, photos, and signatures to unknown remote servers. We eliminate that risk completely.",
                ],
            },
            {
                "heading": "100% Client-Side Privacy Architecture",
                "paragraphs": [
                    "Every file operation—whether compressing a passport photo to 20 KB, signing a PDF offer letter, converting marksheets to PDF, or checking resume ATS keywords—runs locally inside your own browser using standard Web APIs and open client-side libraries.",
                    "Your PDFs, Aadhaar scans, marksheets, and photographs never leave your phone or computer. Even on slow 3G/4G connections or budget Android smartphones, tools stay snappy because zero large files traverse the network.",
                ],
            },
            {
                "heading": "Connected Career Ecosystem",
                "paragraphs": [
                    f"Alongside utility tools, we maintain our sister portal {settings.jobs_portal_url} (All India Jobs), offering verified Govt & IT job alerts and a free single-page ATS Resume Builder.",
                ],
            },
        ],
    },
    "contact": {
        "title": f"Contact {settings.site_name}",
        "h1": f"Contact & Feedback — {settings.site_name}",
        "description": f"Reach out to the {settings.site_name} engineering team for new exam preset requests, bug reports, or partnership inquiries.",
        "sections": [
            {
                "heading": "Get in Touch",
                "paragraphs": [
                    f"Have a suggestion for a new Maharashtra/All-India exam photo preset, spotted a tax or percentage formula update, or faced an issue on your Android browser? We welcome every message.",
                    f"Email us directly at: {settings.contact_email}",
                ],
            },
            {
                "heading": "Zero-Upload Support Note",
                "paragraphs": [
                    "Because our tools never upload your files to any backend server, we cannot recover lost or accidentally overwritten local files. Always keep an original backup copy of important PDFs and photographs before editing.",
                    f"Looking for verified IT & Government job listings in India? Visit {settings.jobs_portal_url}/jobs.",
                ],
            },
        ],
    },
    "privacy-policy": {
        "title": f"Privacy Policy — {settings.site_name}",
        "h1": "Privacy Policy (Zero File Upload Guarantee)",
        "description": f"Read the {settings.site_name} Privacy Policy: files stay 100% offline on your device, local preference storage, and optional ad disclosure.",
        "sections": [
            {
                "heading": "1. Zero Document & Photo Collection",
                "paragraphs": [
                    f"{settings.site_name} processes all PDFs, images, signatures, and resume texts strictly inside your device's browser memory (JavaScript / HTML5 Canvas). We never upload, store, inspect, log, or transmit your documents to any backend server.",
                ],
            },
            {
                "heading": "2. Local Browser Storage & Cookies",
                "paragraphs": [
                    "We store minimal client preferences—such as Dark Mode state, preferred interface language (English / Marathi / Hindi), and cookie banner acknowledgment—inside your browser's localStorage.",
                ],
            },
            {
                "heading": "3. Analytics & Advertising Disclosure",
                "paragraphs": [
                    "To keep all tools 100% free (₹0), we may display non-intrusive Google AdSense advertisements once enabled. Third-party ad vendors may use cookies to serve relevant ads based on standard web visits, subject to your consent choices and Google's privacy policies.",
                ],
            },
        ],
    },
    "terms": {
        "title": f"Terms of Use — {settings.site_name}",
        "h1": "Terms & Conditions of Use",
        "description": f"Terms governing free use of {settings.site_name} client-side PDF, image, exam preset, and calculator tools.",
        "sections": [
            {
                "heading": "1. Free Utility License",
                "paragraphs": [
                    f"All utilities hosted on {settings.site_name} are provided free of charge for personal, academic, exam-application, and small-business productivity purposes.",
                ],
            },
            {
                "heading": "2. User Verification Responsibility",
                "paragraphs": [
                    "While we carefully curate Indian govt exam dimensions (SSC, IBPS, UPSC, MPSC, Police Bharti, etc.) and financial/tax formulas, official authorities frequently update PDF notifications and statutory tax laws. Users are strictly responsible for verifying final output files against official portals before submission.",
                ],
            },
        ],
    },
    "disclaimer": {
        "title": f"Disclaimer — {settings.site_name}",
        "h1": "Official Verification & Accuracy Disclaimer",
        "description": f"Important legal disclaimer regarding exam size presets, tax slabs, financial calculations, and non-affiliation on {settings.site_name}.",
        "sections": [
            {
                "heading": "No Government Affiliation",
                "paragraphs": [
                    f"{settings.site_name} is an independent productivity utility website and is NOT affiliated with SSC, UPSC, IBPS, SBI, NTA, MPSC, Maharashtra Police, Income Tax Department, or any Government organization.",
                ],
            },
            {
                "heading": "Tax, Financial & Exam Data Accuracy",
                "paragraphs": [
                    "Calculators (Income Tax Old vs New Regime, EMI, SIP, GST, CTC In-Hand) provide educational estimates using public rate configurations. Consult a Chartered Accountant or official government portals (incometaxindia.gov.in, ssc.gov.in, mpsc.gov.in) for authoritative filings.",
                ],
            },
        ],
    },
}


def _asset_version() -> str:
    asset_files = list((STATIC_DIR / "js").rglob("*.js")) + list((STATIC_DIR / "css").rglob("*.css"))
    if not asset_files:
        return "1"
    return str(max(int(p.stat().st_mtime) for p in asset_files))


def _build_schemas(
    base_url: str,
    page_url: str,
    title: str,
    description: str,
    breadcrumbs: list[tuple[str, str]],
    faqs: list[dict[str, str]] | None = None,
) -> list[str]:
    schemas: list[dict[str, Any]] = [
        {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            "name": settings.site_name,
            "url": page_url,
            "description": description,
            "applicationCategory": "UtilitiesApplication",
            "operatingSystem": "All",
            "offers": {"@type": "Offer", "price": "0", "priceCurrency": "INR"},
        },
        {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
                {
                    "@type": "ListItem",
                    "position": idx,
                    "name": name,
                    "item": f"{base_url}{path}" if path.startswith("/") else path,
                }
                for idx, (name, path) in enumerate(breadcrumbs, start=1)
            ],
        },
    ]
    if faqs:
        schemas.append(
            {
                "@context": "https://schema.org",
                "@type": "FAQPage",
                "mainEntity": [
                    {
                        "@type": "Question",
                        "name": f["q"],
                        "acceptedAnswer": {"@type": "Answer", "text": f["a"]},
                    }
                    for f in faqs
                ],
            }
        )
    return [json.dumps(s, ensure_ascii=False) for s in schemas]


def _base_context(
    request: Request,
    *,
    title: str,
    description: str,
    canonical_path: str,
    breadcrumbs: list[tuple[str, str]],
    faqs: list[dict[str, str]] | None = None,
) -> dict[str, Any]:
    lang = request.cookies.get("tb_lang", "en")
    if lang not in {"en", "mr", "hi"}:
        lang = "en"
    base_url = resolve_base_url(request)
    canonical_url = f"{base_url}{canonical_path}"
    catalog = get_tools_catalog()

    active_nav = ""
    if canonical_path == "/":
        active_nav = "home"
    elif canonical_path.startswith("/exam-tools") or canonical_path.startswith("/photo-signature-size"):
        active_nav = "exam-tools"
    else:
        for nav_slug in ("pdf-tools", "image-tools", "calculators", "text-tools", "resume-tools"):
            if canonical_path.startswith(f"/{nav_slug}"):
                active_nav = nav_slug
                break

    return {
        "settings": settings,
        "catalog": catalog,
        "i18n": get_i18n_bundle(lang),
        "current_lang": lang,
        "active_nav": active_nav,
        "page_title": title,
        "meta_description": description,
        "canonical_url": canonical_url,
        "base_url": base_url,
        "asset_v": _asset_version(),
        "live_max_phase": LIVE_MAX_PHASE,
        "breadcrumbs": breadcrumbs,
        "faqs": faqs or [],
        "schemas_json": _build_schemas(base_url, canonical_url, title, description, breadcrumbs, faqs),
    }


TOOL_TEMPLATE_MAP: dict[str, str] = {
    # Image Tools
    "compress-to-kb": "tools/image_compress.html",
    "image-resizer": "tools/image_resizer.html",
    "crop-rotate-flip": "tools/image_crop.html",
    "image-converter": "tools/image_converter.html",
    "passport-photo-maker": "tools/passport_photo.html",
    "photo-signature-joiner": "tools/photo_sign_joiner.html",
    # Govt Exam Tools
    "exam-photo-resizer": "tools/exam_resizer.html",
    "exam-presets-directory": "tools/exam_directory.html",
    "exam-age-calculator": "tools/exam_age.html",
    # PDF Tools
    "merge-pdf": "tools/merge_pdf.html",
    "split-pdf": "tools/split_pdf.html",
    "compress-pdf": "tools/compress_pdf.html",
    "jpg-to-pdf": "tools/jpg_to_pdf.html",
    "pdf-to-jpg": "tools/pdf_to_jpg.html",
    "organize-pdf": "tools/organize_pdf.html",
    "watermark-page-numbers": "tools/watermark_pdf.html",
    "protect-unlock-pdf": "tools/protect_unlock_pdf.html",
    "pdf-editor": "tools/pdf_editor.html",
    # Indian Calculators
    "emi-calculator": "tools/calc_emi.html",
    "sip-calculator": "tools/calc_sip.html",
    "fd-rd-calculator": "tools/calc_fdrd.html",
    "gst-calculator": "tools/calc_gst.html",
    "percentage-cgpa-calculator": "tools/calc_cgpa.html",
    "ctc-inhand-salary": "tools/calc_salary.html",
    "income-tax-calculator": "tools/calc_tax.html",
    # Resume & Career Tools
    "ats-resume-checker": "tools/resume_ats.html",
    # Text & Language Tools (New Indian Utilities)
    "kruti-dev-converter": "tools/kruti_converter.html",
    "number-to-words": "tools/num_to_words.html",
    "typing-test": "tools/typing_test.html",
    "gst-invoice-generator": "tools/gst_invoice.html",
    "hr-calculators": "tools/hr_calcs.html",
    "pdf-to-text": "tools/pdf_to_text.html",
    "image-to-text": "tools/image_ocr.html",
    "word-counter": "tools/text_tools.html",
}


def _resolve_related_tools(tool_slug: str, seo_doc: dict[str, Any], catalog: dict[str, Any]) -> list[dict[str, Any]]:
    by_id = {t["id"]: t for t in catalog.get("tools", [])}
    out = [by_id[rid] for rid in seo_doc.get("related", []) if rid in by_id]
    if not out:
        out = [t for t in catalog.get("tools", []) if t["id"] != tool_slug][:4]
    return out[:4]


@router.get("/", response_class=HTMLResponse)
async def home_page(request: Request):
    catalog = get_tools_catalog()
    exams = get_exams_data()
    popular_tools = [t for t in catalog["tools"] if t.get("popular")]
    home_faqs = [
        {
            "q": f"Are my PDFs and photos uploaded to {settings.site_name} servers?",
            "a": "No. Every PDF edit, merge, compression, photo resize, and ATS resume scan runs 100% client-side inside your browser. Nothing is uploaded or saved remotely.",
        },
        {
            "q": f"Is {settings.site_name} completely free to use?",
            "a": "Yes! All tools—including PDF Editor, Exact KB Compressor, India Govt Exam presets, and Financial Calculators—are ₹0 free without daily file caps or watermarks.",
        },
        {
            "q": "Which Indian competitive exams are supported in Exam Photo Resizer?",
            "a": "Presets cover SSC CGL, CHSL, GD, IBPS PO/Clerk, SBI, RRB NTPC, UPSC, MPSC, Maharashtra Police Bharti, Talathi, NEET, JEE, GATE, and CTET.",
        },
    ]
    ctx = _base_context(
        request,
        title=f"{settings.site_name} — Free Client-Side PDF, Image, Exam & Calculator Tools for India",
        description=settings.site_tagline,
        canonical_path="/",
        breadcrumbs=[("Home", "/")],
        faqs=home_faqs,
    )
    ctx.update({"popular_tools": popular_tools, "exams_preview": exams[:8]})
    return templates.TemplateResponse(request=request, name="home.html", context=ctx)


@router.get("/offline", response_class=HTMLResponse)
async def offline_page(request: Request):
    ctx = _base_context(
        request,
        title=f"Offline Mode — {settings.site_name}",
        description="You are currently offline. Visited tools continue to work locally in your browser.",
        canonical_path="/offline",
        breadcrumbs=[("Home", "/"), ("Offline", "/offline")],
    )
    return templates.TemplateResponse(request=request, name="offline.html", context=ctx)


@router.get("/sitemap.html", response_class=HTMLResponse)
async def sitemap_html_page(request: Request):
    catalog = get_tools_catalog()
    exams = get_exams_data()
    ctx = _base_context(
        request,
        title=f"HTML Sitemap — Complete Directory of All Tools & Exams | {settings.site_name}",
        description=f"Browse all 34 client-side utility tools, 15 Indian competitive exam photo/signature resizers, categories, and legal pages on {settings.site_name}.",
        canonical_path="/sitemap.html",
        breadcrumbs=[("Home", "/"), ("HTML Sitemap", "/sitemap.html")],
    )
    ctx.update({
        "categories": catalog.get("categories", []),
        "tools": [t for t in catalog.get("tools", []) if not t.get("external")],
        "exams": exams,
    })
    return templates.TemplateResponse(request=request, name="sitemap_html.html", context=ctx)


@router.get("/{static_slug}", response_class=HTMLResponse)
async def static_or_category_page(request: Request, static_slug: str):
    if static_slug in STATIC_PAGES_CONTENT:
        doc = STATIC_PAGES_CONTENT[static_slug]
        ctx = _base_context(
            request,
            title=doc["title"],
            description=doc["description"],
            canonical_path=f"/{static_slug}",
            breadcrumbs=[("Home", "/"), (doc["title"], f"/{static_slug}")],
        )
        ctx["page_doc"] = doc
        return templates.TemplateResponse(request=request, name="static_page.html", context=ctx)

    catalog = get_tools_catalog()
    category = next((c for c in catalog["categories"] if c["slug"] == static_slug), None)
    if category:
        cat_tools = [t for t in catalog["tools"] if t["category_slug"] == category["slug"]]
        cat_faqs = [
            {
                "q": f"Do {category['name']} work offline on Android phones?",
                "a": f"Yes. Because all {category['name']} execute locally in JavaScript inside your browser without uploading files, they work smoothly on budget Android phones and slow networks.",
            },
            {
                "q": "Do you add watermarks or require signup?",
                "a": f"Never. {settings.site_name} creates clean downloads with zero watermarks and zero signup.",
            },
        ]
        ctx = _base_context(
            request,
            title=category["seo_title"],
            description=category["seo_description"],
            canonical_path=f"/{category['slug']}",
            breadcrumbs=[("Home", "/"), (category["name"], f"/{category['slug']}")],
            faqs=cat_faqs,
        )
        ctx.update({"category": category, "cat_tools": cat_tools})
        return templates.TemplateResponse(request=request, name="category_hub.html", context=ctx)

    raise HTTPException(status_code=404, detail="Page not found")


@router.get("/photo-signature-size/{exam_slug}", response_class=HTMLResponse)
async def exam_preset_page(request: Request, exam_slug: str):
    exams = get_exams_data()
    exam = next((e for e in exams if e["slug"] == exam_slug), None)
    if not exam:
        raise HTTPException(status_code=404, detail="Exam preset not found")

    catalog = get_tools_catalog()
    seo_map = get_all_tools_seo()
    base_seo = seo_map.get("exam-photo-resizer", {})
    p = exam["photo"]
    s = exam["signature"]

    exam_faqs = [
        {
            "q": f"What is the exact photo size for {exam['name']}?",
            "a": f"{exam['full_name']} requires photograph size between {p['min_kb']} KB and {p['max_kb']} KB in {p['format']} format around {p['width_px']}×{p['height_px']} px ({p['cm_hint']}). {p['bg_note']}.",
        },
        {
            "q": f"What is the signature KB limit for {exam['name']}?",
            "a": f"Scanned signature must be {s['min_kb']}–{s['max_kb']} KB in {s['format']} format ({s['width_px']}×{s['height_px']} px). {s['ink_note']}.",
        },
        {
            "q": f"Are my {exam['name']} documents uploaded to your server?",
            "a": "No! ToolBharat resizes and compresses your photo, signature, and thumb impression 100% locally inside your browser with zero file uploads.",
        },
    ]

    exam_seo_doc = {
        "steps": [
            f"Verify {exam['name']} requirements above (Photo {p['min_kb']}–{p['max_kb']} KB, Sign {s['min_kb']}–{s['max_kb']} KB).",
            "Upload your Photograph and Signature inside the above-the-fold dropzones.",
            "Optionally enter your Name & DOP if required by the notification banner.",
            f"Click 'Auto-Resize & Compress' to generate {exam['name']}-compliant files and download locally.",
        ],
        "article_paragraphs": [
            f"Candidates applying for {exam['full_name']} ({exam['authority']}) frequently run into frustrating portal validation errors when uploading raw smartphone photographs or uncropped white-paper signature scans. Most modern Android and iPhone cameras capture photos weighing 3 MB to 8 MB at 3000×4000 pixels, whereas recruitment websites strictly mandate lightweight {p['format']} uploads measuring {p['width_px']}×{p['height_px']} pixels ({p['cm_hint']}) within an exact window of {p['min_kb']} KB to {p['max_kb']} KB for photograph and {s['width_px']}×{s['height_px']} pixels ({s['min_kb']}–{s['max_kb']} KB) for handwritten signature.",
            f"Visiting cyber cafes simply to resize and compress a single passport photograph and signature costs both extra fees and repeated last-minute rush on exam deadline nights. Even worse, random free compressor apps on the web transmit your sensitive face photo, signature, and left thumb impression to remote cloud servers without privacy guarantees.",
            f"ToolBharat solves this completely with our dedicated {exam['name']} 1-Click Browser Resizer. Everything executes strictly inside your device memory using HTML5 Canvas rendering—zero files ever leave your phone or laptop. When you drop your photograph, signature, or thumb scan above, the tool automatically crops to exact exam aspect ratio, applies pure white paper background cleanup behind black or blue ink signatures when enabled, and executes a 12-iteration binary search on JPEG compression quality to hit your safe middle target (~{p['target_kb']} KB photo and ~{s['target_kb']} KB signature).",
            f"After processing, always look for the green 'PASS' size verification pill confirming your output bytes sit comfortably inside the {exam['name']} portal limits before saving. You can also optionally add a crisp bottom Name & Date of Photograph (DOP) strip whenever required by the official notification. Regarding age eligibility: {exam['age_relaxation_note']} Additional practical tip: {exam['tips']} Always double-check the latest official {exam['authority']} PDF circular and keep backup originals safely stored on your device.",
        ],
        "related": base_seo.get("related", []),
    }

    ctx = _base_context(
        request,
        title=f"Resize Photo & Signature for {exam['name']} ({p['min_kb']}–{p['max_kb']} KB) — {settings.site_name}",
        description=f"1-Click browser resizer & verified size guide for {exam['full_name']}: Photo {p['width_px']}×{p['height_px']} px ({p['min_kb']}–{p['max_kb']} KB), Signature {s['min_kb']}–{s['max_kb']} KB.",
        canonical_path=f"/photo-signature-size/{exam_slug}",
        breadcrumbs=[("Home", "/"), ("Govt Exams", "/exam-tools"), (exam["name"], f"/photo-signature-size/{exam_slug}")],
        faqs=exam_faqs,
    )
    ctx.update(
        {
            "exams": exams,
            "selected_exam": exam,
            "seo_doc": exam_seo_doc,
            "related_tools": _resolve_related_tools("exam-photo-resizer", exam_seo_doc, catalog),
            "tool": {
                "name": f"Resize Photo & Signature for {exam['name']}",
                "description": f"Pre-configured {exam['full_name']} ({p['min_kb']}–{p['max_kb']} KB photo, {s['min_kb']}–{s['max_kb']} KB sign) — 100% browser client-side.",
                "phase": 2,
                "category_slug": "exam-tools",
                "category_name": "Govt Exam Tools",
            },
        }
    )
    return templates.TemplateResponse(request=request, name="tools/exam_resizer.html", context=ctx)


@router.get("/{category_slug}/{tool_slug}", response_class=HTMLResponse)
async def tool_route_handler(request: Request, category_slug: str, tool_slug: str):
    catalog = get_tools_catalog()
    tool = next(
        (t for t in catalog["tools"] if not t.get("external") and t["category_slug"] == category_slug and t["slug"] == tool_slug),
        None,
    )
    if not tool:
        raise HTTPException(status_code=404, detail="Tool not found")
    cat = next((c for c in catalog["categories"] if c["slug"] == category_slug), None)
    cat_name = cat["name"] if cat else category_slug

    template_name = TOOL_TEMPLATE_MAP.get(tool_slug)
    if template_name:
        seo_map = get_all_tools_seo()
        seo_doc = seo_map.get(tool_slug, {})
        faqs = seo_doc.get("faqs", [])
        ctx = _base_context(
            request,
            title=f"{tool['name']} Free Online (Client-Side) — {settings.site_name}",
            description=tool["description"],
            canonical_path=tool["url"],
            breadcrumbs=[("Home", "/"), (cat_name, f"/{category_slug}"), (tool["name"], tool["url"])],
            faqs=faqs,
        )
        exams = get_exams_data()
        ctx.update(
            {
                "tool": {**tool, "category_name": cat_name},
                "seo_doc": seo_doc,
                "related_tools": _resolve_related_tools(tool_slug, seo_doc, catalog),
                "exams": exams,
                "rates": get_rates_config(),
                "selected_exam": None,
            }
        )
        return templates.TemplateResponse(request=request, name=template_name, context=ctx)

    ctx = _base_context(
        request,
        title=f"{tool['name']} Free Online (Client-Side) — {settings.site_name}",
        description=tool["description"],
        canonical_path=tool["url"],
        breadcrumbs=[("Home", "/"), (cat_name, f"/{category_slug}"), (tool["name"], tool["url"])],
    )
    ctx.update({"tool": {**tool, "category_name": cat_name}, "exam": None})
    return templates.TemplateResponse(request=request, name="tool_placeholder.html", context=ctx)
