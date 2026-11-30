# ToolBharat — Free Client-Side Utility Tools for India (₹0)

Privacy-first, client-side PDF, Image, Indian Govt Exam, Calculator & Resume ATS platform built with **FastAPI + Jinja2 + Tailwind CSS + Vanilla ES Modules**.

- **Zero Server File Uploads:** All PDF & image operations execute inside the user's browser.
- **₹0 Running Cost:** Built to run smoothly on Render Free Tier (`render.yaml` included).
- **Multi-Language:** English, Marathi (`मराठी`), and Hindi (`हिन्दी`) UI bundles via JSON.

## Project Structure
```text
├── app/
│   ├── main.py
│   ├── config.py
│   ├── data/
│   │   ├── exams.json
│   │   ├── rates.json
│   │   ├── tools_catalog.json
│   │   └── i18n/ (en.json, mr.json, hi.json)
│   ├── routers/ (pages.py, seo.py)
│   ├── static/
│   │   ├── favicon.svg
│   │   ├── sw.js
│   │   ├── css/app.css
│   │   └── js/core/ (app.js, dropzone.js, helpers.js)
│   └── templates/
│       ├── base.html, home.html, category_hub.html, static_page.html, tool_placeholder.html
│       └── partials/ (header.html, footer.html, ad_slot.html, cookie_banner.html, schema_jsonld.html)
├── tests/test_phase1.py
├── render.yaml
├── requirements.txt
└── run.bat
```

## Local Development Run
1. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Start server (`run.bat` on Windows or command below):
   ```bash
   python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
   ```
3. Open **http://127.0.0.1:8000**

## Run Tests
```bash
pytest -v
```

## Deploy to Render (Free Tier)
1. Push repository to GitHub.
2. Create **New Web Service** on Render connected to the repo (or deploy via `render.yaml`).
3. Build command: `pip install -r requirements.txt`
4. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
5. Set optional environment variables (`SITE_NAME`, `SITE_URL`, `GOOGLE_SITE_VERIFICATION`, `ADSENSE_PUBLISHER_ID`).
