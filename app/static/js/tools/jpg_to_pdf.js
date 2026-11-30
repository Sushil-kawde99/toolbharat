import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { canvasToDataUrlBlob } from "./pdf_core.js";
import { loadImageFromFile } from "./image_core.js";

const items = []; // { file, thumbUrl, w, h }
const queueEl = document.getElementById("imgPdfQueue");
const sizeEl = document.getElementById("imgPdfPageSize");
const marginEl = document.getElementById("imgPdfMargin");
const qualEl = document.getElementById("imgPdfQuality");
const qualVal = document.getElementById("imgPdfQualityVal");
const runBtn = document.getElementById("imgPdfBtn");
const progressWrap = document.getElementById("imgPdfProgressWrap");
const progressBar = document.getElementById("imgPdfProgressBar");
const progressLabel = document.getElementById("imgPdfProgressLabel");
const resultEl = document.getElementById("imgPdfResult");

qualEl?.addEventListener("input", () => {
  if (qualVal) qualVal.textContent = `${qualEl.value}%`;
});

function renderQueue() {
  if (!items.length) {
    queueEl.classList.add("hidden");
    return;
  }
  queueEl.classList.remove("hidden");
  queueEl.innerHTML = items
    .map(
      (it, idx) => `
    <div class="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-xs">
      <div class="flex items-center gap-3 min-w-0">
        <img src="${it.thumbUrl}" alt="thumb" class="h-10 w-10 rounded object-cover bg-white border border-slate-200 shrink-0" />
        <div class="min-w-0">
          <div class="font-extrabold text-slate-900 dark:text-white truncate">${idx + 1}. ${it.file.name}</div>
          <div class="text-[11px] text-slate-500">${it.w}×${it.h} px &bull; ${formatBytes(it.file.size)}</div>
        </div>
      </div>
      <div class="flex items-center gap-1">
        <button type="button" data-act="up" data-idx="${idx}" ${idx === 0 ? "disabled" : ""} class="rounded border px-2 py-1 font-bold disabled:opacity-40">&uarr;</button>
        <button type="button" data-act="down" data-idx="${idx}" ${idx === items.length - 1 ? "disabled" : ""} class="rounded border px-2 py-1 font-bold disabled:opacity-40">&darr;</button>
        <button type="button" data-act="del" data-idx="${idx}" class="rounded border border-rose-300 text-rose-600 px-2 py-1 font-bold">✕</button>
      </div>
    </div>`
    )
    .join("");

  queueEl.querySelectorAll("button[data-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx, 10);
      const act = btn.dataset.act;
      if (act === "up" && idx > 0) [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
      else if (act === "down" && idx < items.length - 1) [items[idx + 1], items[idx]] = [items[idx], items[idx + 1]];
      else if (act === "del") {
        URL.revokeObjectURL(items[idx].thumbUrl);
        items.splice(idx, 1);
      }
      renderQueue();
    });
  });
}

attachDropzone({
  zoneEl: document.getElementById("imgPdfDropzone"),
  inputEl: document.getElementById("imgPdfInput"),
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  multiple: true,
  async onFiles(files) {
    resultEl.classList.add("hidden");
    for (const file of files) {
      try {
        const img = await loadImageFromFile(file);
        const thumbUrl = URL.createObjectURL(file);
        items.push({ file, thumbUrl, w: img.naturalWidth, h: img.naturalHeight });
      } catch (_) {
        showToast(`Could not load "${file.name}".`, true);
      }
    }
    renderQueue();
  },
});

runBtn?.addEventListener("click", async () => {
  if (!items.length) {
    showToast("Add at least one image first.", true);
    return;
  }
  runBtn.disabled = true;
  progressWrap.classList.remove("hidden");
  resultEl.classList.add("hidden");
  const quality = Math.max(0.4, Math.min(1, parseInt(qualEl.value, 10) / 100));
  const margin = parseInt(marginEl.value, 10) || 0;
  const pagePreset = sizeEl.value;

  try {
    const pdf = await window.PDFLib.PDFDocument.create();
    for (let i = 0; i < items.length; i += 1) {
      setProgressBar(progressBar, progressLabel, Math.round(((i + 0.5) / items.length) * 90), `Embedding image ${i + 1}/${items.length}...`);
      const img = await loadImageFromFile(items[i].file);
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d", { alpha: false });
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0);
      const jpgBlob = await canvasToDataUrlBlob(canvas, "image/jpeg", quality);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await pdf.embedJpg(jpgBytes);

      let pageW = 595.28; // A4 width pt
      let pageH = 841.89; // A4 height pt
      if (pagePreset === "letter") {
        pageW = 612;
        pageH = 792;
      } else if (pagePreset === "fit") {
        pageW = embedded.width;
        pageH = embedded.height;
      } else if (pagePreset === "a4" && img.naturalWidth > img.naturalHeight) {
        [pageW, pageH] = [pageH, pageW]; // Auto-landscape for wide photos
      }

      const page = pdf.addPage([pageW, pageH]);
      const availW = Math.max(10, pageW - margin * 2);
      const availH = Math.max(10, pageH - margin * 2);
      const scale = Math.min(availW / embedded.width, availH / embedded.height);
      const drawW = embedded.width * scale;
      const drawH = embedded.height * scale;
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
    setProgressBar(progressBar, progressLabel, 96, "Generating PDF...");
    const outBytes = await pdf.save();
    const blob = new Blob([outBytes], { type: "application/pdf" });
    setProgressBar(progressBar, progressLabel, 100, "Done!");
    const outName = `toolbharat-images-${items.length}pages.pdf`;
    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
        <div class="font-extrabold text-emerald-800 dark:text-emerald-200">✅ Created ${items.length}-page PDF &bull; ${formatBytes(blob.size)}</div>
        <button type="button" id="imgPdfDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download PDF</button>
      </div>`;
    document.getElementById("imgPdfDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
    downloadBlob(blob, outName);
  } catch (err) {
    showToast(err?.message || "Image to PDF conversion failed.", true);
  } finally {
    runBtn.disabled = false;
  }
});
