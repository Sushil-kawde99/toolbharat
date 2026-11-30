import { attachDropzone } from "../core/dropzone.js";
import { showToast } from "../core/helpers.js";
import { openPdfJsDocument, readFileAsUint8Array } from "./pdf_core.js";

const SAMPLE_JDS = {
  python: `We are hiring a Python Backend Developer (0-3 years experience).
Required Skills: Python, FastAPI or Django, REST API design, PostgreSQL, SQL, Redis, Docker, Git, GitHub, Unit Testing (Pytest), Linux, Cloud Deployment (Render or AWS).
Responsibilities: Build scalable backend APIs, optimize database queries, write clean modular code, collaborate with frontend developers on JSON contracts, and deploy microservices.`,
  analyst: `Hiring Business & Data Analyst Fresher / Graduate.
Key Skills: SQL queries, Microsoft Excel (Pivot Tables, VLOOKUP), Python (Pandas), Power BI or Tableau dashboard reporting, Data Cleaning, Statistics, Communication, Documentation.
Experience: Academic projects or internships involving sales forecasting, KPI dashboards, or ETL automation.`,
};

const STOPWORDS = new Set([
  "the","and","for","with","that","this","from","your","you","are","will","have","has","had",
  "our","all","not","but","can","who","their","they","what","when","where","which","were",
  "been","into","more","most","such","than","then","them","these","those","only","other",
  "also","over","under","about","between","through","during","before","after","above","below",
  "using","used","work","working","team","role","skills","required","experience","years","year",
  "responsibilities","strong","good","ability","knowledge","build","create","collaborate","clean",
  "projects","looking","hiring","fresher","candidate","company","india","position","including",
]);

const pdfMetaEl = document.getElementById("atsPdfMeta");
const resumeTextEl = document.getElementById("atsResumeText");
const jdTextEl = document.getElementById("atsJdText");
const analyzeBtn = document.getElementById("atsAnalyzeBtn");
const resultBox = document.getElementById("atsResultBox");

let extractedPages = 0;

document.querySelectorAll(".ats-sample-jd").forEach((btn) => {
  btn.addEventListener("click", () => {
    const key = btn.dataset.jd;
    if (SAMPLE_JDS[key] && jdTextEl) {
      jdTextEl.value = SAMPLE_JDS[key];
      showToast("Sample Job Description loaded.");
    }
  });
});

attachDropzone({
  zoneEl: document.getElementById("atsDropzone"),
  inputEl: document.getElementById("atsInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    try {
      const bytes = await readFileAsUint8Array(file);
      const pdfDoc = await openPdfJsDocument(bytes);
      extractedPages = pdfDoc.numPages;
      const chunks = [];
      for (let i = 1; i <= pdfDoc.numPages; i += 1) {
        const page = await pdfDoc.getPage(i);
        const content = await page.getTextContent();
        chunks.push(content.items.map((it) => it.str).join(" "));
      }
      const fullText = chunks.join("\n").replace(/\s+/g, " ").trim();
      resumeTextEl.value = fullText;
      pdfMetaEl.classList.remove("hidden");
      if (fullText.length < 40) {
        pdfMetaEl.innerHTML = `<span class="text-amber-700 dark:text-amber-300 font-extrabold">⚠️ "${file.name}" (${extractedPages} page) extracted very little text (${fullText.length} chars) — it may be a flat image/Canva scan rather than ATS-readable text PDF!</span>`;
      } else {
        pdfMetaEl.innerHTML = `<span class="text-emerald-700 dark:text-emerald-300 font-extrabold">✅ Extracted ${fullText.split(/\s+/).length} words across ${extractedPages} page(s) from "${file.name}" locally.</span>`;
      }
    } catch (err) {
      showToast("Could not read PDF text locally.", true);
    }
  },
});

function extractKeywords(text) {
  const rawTokens = (text || "").toLowerCase().match(/[a-z][a-z0-9+#.\-/]{1,24}/g) || [];
  const freq = new Map();
  for (const raw of rawTokens) {
    const clean = raw.replace(/^[./-]+|[.,;:/-]+$/g, "");
    if (clean.length < 2 || STOPWORDS.has(clean)) continue;
    freq.set(clean, (freq.get(clean) || 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 28)
    .map(([word]) => word);
}

function analyzeResume() {
  const resumeRaw = (resumeTextEl?.value || "").trim();
  const jdRaw = (jdTextEl?.value || "").trim();

  if (resumeRaw.length < 30) {
    showToast("Upload a readable PDF resume or paste your resume text first.", true);
    return;
  }
  if (jdRaw.length < 20) {
    showToast("Paste the target Job Description (or click Load Sample JD).", true);
    return;
  }

  const resLower = resumeRaw.toLowerCase();
  const jdKeywords = extractKeywords(jdRaw);
  const matched = [];
  const missing = [];

  for (const kw of jdKeywords) {
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i");
    if (regex.test(resLower)) matched.push(kw);
    else missing.push(kw);
  }

  const kwPct = jdKeywords.length ? (matched.length / jdKeywords.length) * 100 : 0;

  // Section & quality checks
  const hasEmail = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(resumeRaw);
  const hasPhone = /(\+91[-\s]?)?[6-9]\d{9}/.test(resumeRaw.replace(/\s+/g, ""));
  const hasSkills = /\b(skills|technologies|technical|stack|tools)\b/i.test(resumeRaw);
  const hasEdu = /\b(education|b\.?tech|b\.?e\.?|b\.?sc|mca|mba|degree|university|college)\b/i.test(resumeRaw);
  const hasExp = /\b(experience|internship|project|projects|built|developed|led)\b/i.test(resumeRaw);
  const hasMetrics = /\d+\s*(%|x|\+|ms|kb|mb|crore|lakh|users|requests)/i.test(resumeRaw);

  const checks = [
    ["Email Contact Present", hasEmail],
    ["Phone Number Present", hasPhone],
    ["Skills Section Detected", hasSkills],
    ["Education Details Found", hasEdu],
    ["Projects / Experience Action Words", hasExp],
    ["Quantified Impact / Metrics", hasMetrics],
  ];
  const passedChecks = checks.filter((c) => c[1]).length;
  const sectionPct = (passedChecks / checks.length) * 100;

  const wordCount = resumeRaw.split(/\s+/).filter(Boolean).length;
  const lengthOk = wordCount >= 180 && wordCount <= 1050;
  const lengthScore = lengthOk ? 100 : wordCount >= 100 ? 60 : 25;

  const overall = Math.round(kwPct * 0.65 + sectionPct * 0.2 + lengthScore * 0.15);
  const badgeColor = overall >= 75 ? "text-emerald-600" : overall >= 50 ? "text-amber-600" : "text-rose-600";

  resultBox.classList.remove("hidden");
  resultBox.innerHTML = `
    <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <div class="text-xs font-bold text-slate-500">Estimated Client-Side ATS Match Score</div>
          <div class="text-4xl font-extrabold ${badgeColor} mt-1">${overall}%</div>
          <div class="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Keywords Matched: <strong>${matched.length}/${jdKeywords.length}</strong> &bull; Words: <strong>${wordCount}</strong>${extractedPages ? ` &bull; Pages: <strong>${extractedPages}</strong>` : ""}
          </div>
        </div>
        <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1">
          <div class="font-extrabold">Score Breakdown</div>
          <div>JD Keywords (65%): <strong>${Math.round(kwPct)}%</strong></div>
          <div>Resume Sections (20%): <strong>${Math.round(sectionPct)}%</strong></div>
          <div>Scannable Length (15%): <strong>${lengthScore}%</strong></div>
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div>
          <h3 class="font-extrabold text-emerald-700 dark:text-emerald-300 mb-2">✅ Matched Keywords (${matched.length})</h3>
          <div class="flex flex-wrap gap-1.5">
            ${matched.length ? matched.map((k) => `<span class="rounded-full bg-emerald-500/15 border border-emerald-500/25 px-2.5 py-0.5 font-bold text-emerald-800 dark:text-emerald-200">${k}</span>`).join("") : `<span class="text-slate-500">No strong JD keyword matches yet.</span>`}
          </div>
        </div>
        <div>
          <h3 class="font-extrabold text-rose-700 dark:text-rose-300 mb-2">⚠️ Missing JD Keywords (${missing.length})</h3>
          <div class="flex flex-wrap gap-1.5">
            ${missing.length ? missing.map((k) => `<span class="rounded-full bg-rose-500/10 border border-rose-500/25 px-2.5 py-0.5 font-bold text-rose-700 dark:text-rose-300">${k}</span>`).join("") : `<span class="text-emerald-600 font-bold">Awesome! All extracted JD keywords covered.</span>`}
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
        ${checks.map(([lbl, ok]) => `
          <div class="rounded-xl border ${ok ? "border-emerald-500/25 bg-emerald-500/10" : "border-amber-500/25 bg-amber-500/10"} px-3 py-2 font-bold">
            ${ok ? "✅" : "⚠️"} ${lbl}
          </div>`).join("")}
      </div>
    </div>`;
}

analyzeBtn?.addEventListener("click", analyzeResume);
