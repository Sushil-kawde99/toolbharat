# ToolBharat — Free Client-Side Utility Tools for India (₹0)

Complete, production-ready **100% client-side** PDF, Image, Govt Exam, Indian Calculator & Resume ATS platform built with **FastAPI + Jinja2 + Tailwind CSS + Vanilla ES Modules**.

- **All 26+ Tools Live:** PDF Editor, Merge, Split, Compress PDF to KB, JPG↔PDF, Rotate/Reorder, Watermark, Protect/Unlock PDF, Image Compressor to Exact KB, Resizer, Crop/Rotate, Converter, Passport Photo & A4 Sheet, Photo+Signature Joiner, 1-Click Exam Resizer, 15 Programmatic Exam SEO Pages, Exam Age Calculator, EMI, SIP, FD/RD, GST, Percentage/CGPA, CTC In-Hand Salary, Income Tax Old vs New, and Client-Side PDF Resume ATS Checker.
- **Zero Server File Uploads:** Every file operation runs locally inside the user's browser.
- **₹0 Running Cost & Fast Loading:** GZip compression, edge caching headers, PWA Service Worker caching, and Render Free Tier (`render.yaml`) support.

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

## Run Complete Automated Tests
```bash
python -m pytest -v
```

## Fast Deploy / Host on Render (₹0 Free Tier)
1. Push this folder to a **GitHub** repository (e.g. `toolbharat`).
2. Go to [render.com](https://render.com) &rarr; **New +** &rarr; **Blueprint** (or **Web Service**) and connect your GitHub repo (`render.yaml` is already pre-configured!).
3. Render automatically builds & serves:
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"`
   - Health Check: `/health`
4. Optional Environment Variables on Render Dashboard:
   - `SITE_NAME`: Change brand name in 1 place (default `ToolBharat`)
   - `SITE_URL`: Set your live URL (`https://toolbharat.onrender.com` or your custom domain)
   - `JOBS_PORTAL_URL`: Linked jobs portal (`https://naukri-jobs-india.onrender.com`)
   - `ADSENSE_PUBLISHER_ID`: `ca-pub-xxxxxxxxxxxxxxxx` (reserve slots unlock cleanly once set)
   - `GOOGLE_SITE_VERIFICATION`: Search Console meta tag token
5. **Tip to prevent Free Tier Cold Sleep:** Connect a free monitor (e.g., UptimeRobot / BetterStack) to ping `HEAD https://your-site.onrender.com/health` every 10 minutes!
