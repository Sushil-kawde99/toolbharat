import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { openPdfJsDocument, readFileAsUint8Array, renderPdfJsPageToCanvas } from "./pdf_core.js";

let currentFile = null;
let currentBytes = null;
let cards = []; // { origIndex, rotDeg, thumbUrl }
let origPageCount = 0;

const metaEl = document.getElementById("orgMeta");
const toolbarEl = document.getElementById("orgToolbar");
const gridEl = document.getElementById("orgGrid");
const resetBtn = document.getElementById("orgResetBtn");
const saveBtn = document.getElementById("orgSaveBtn");
const progressWrap = document.getElementById("orgProgressWrap");
const progressBar = document.getElementById("orgProgressBar");
const progressLabel = document.getElementById("orgProgressLabel");
const resultEl = document.getElementById("orgResult");

function resetOrder(thumbs) {
  cards = thumbs.map((url, idx) => ({ origIndex: idx, rotDeg: 0, thumbUrl: url }));
  renderGrid();
}

function renderGrid() {
  if (!cards.length) {
    gridEl.innerHTML = `<div class="col-span-full text-center text-xs text-rose-600 p-4">No pages left. Click Reset All Pages.</div>`;
    return;
  }
  gridEl.innerHTML = cards
    .map(
      (c, i) => `
    <div class="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col gap-2 text-xs">
      <div class="flex items-center justify-between font-bold text-slate-700 dark:text-slate-200">
        <span>New #${i + 1} (Orig P${c.origIndex + 1})</span>
        <span class="rounded bg-indigo-500/10 text-indigo-600 px-1.5 py-0.5 text-[10px]">${c.rotDeg}°</span>
      </div>
      <div class="h-40 flex items-center justify-center bg-white rounded border border-slate-200 overflow-hidden p-1">
        <img src="${c.thumbUrl}" alt="Page ${c.origIndex + 1}" style="transform: rotate(${c.rotDeg}deg);" class="max-h-36 max-w-full object-contain transition-transform" />
      </div>
      <div class="grid grid-cols-5 gap-1 text-[11px]">
        <button type="button" data-act="rotL" data-i="${i}" title="Rotate Left" class="rounded border border-slate-300 dark:border-slate-700 py-1 font-bold hover:bg-slate-200 dark:hover:bg-slate-800">↺</button>
        <button type="button" data-act="rotR" data-i="${i}" title="Rotate Right" class="rounded border border-slate-300 dark:border-slate-700 py-1 font-bold hover:bg-slate-200 dark:hover:bg-slate-800">↻</button>
        <button type="button" data-act="left" data-i="${i}" ${i === 0 ? "disabled" : ""} title="Move Back" class="rounded border border-slate-300 dark:border-slate-700 py-1 font-bold disabled:opacity-40">&larr;</button>
        <button type="button" data-act="right" data-i="${i}" ${i === cards.length - 1 ? "disabled" : ""} title="Move Forward" class="rounded border border-slate-300 dark:border-slate-700 py-1 font-bold disabled:opacity-40">&rarr;</button>
        <button type="button" data-act="del" data-i="${i}" title="Delete" class="rounded border border-rose-300 text-rose-600 py-1 font-bold hover:bg-rose-50">✕</button>
      </div>
    </div>`
    )
    .join("");

  gridEl.querySelectorAll("button[data-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.i, 10);
      const act = btn.dataset.act;
      if (act === "rotL") cards[idx].rotDeg = (cards[idx].rotDeg + 270) % 360;
      else if (act === "rotR") cards[idx].rotDeg = (cards[idx].rotDeg + 90) % 360;
      else if (act === "left" && idx > 0) [cards[idx - 1], cards[idx]] = [cards[idx], cards[idx - 1]];
      else if (act === "right" && idx < cards.length - 1) [cards[idx + 1], cards[idx]] = [cards[idx], cards[idx + 1]];
      else if (act === "del") cards.splice(idx, 1);
      renderGrid();
    });
  });
}

let cachedThumbs = [];

attachDropzone({
  zoneEl: document.getElementById("orgDropzone"),
  inputEl: document.getElementById("orgInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    resultEl.classList.add("hidden");
    cachedThumbs = [];
    progressWrap.classList.remove("hidden");
    try {
      const bytes = await readFileAsUint8Array(file);
      const pdfDoc = await openPdfJsDocument(bytes);
      currentFile = file;
      currentBytes = bytes;
      origPageCount = pdfDoc.numPages;
      metaEl.classList.remove("hidden");
      metaEl.innerHTML = `<strong>${file.name}</strong> &bull; ${origPageCount} page(s) &bull; ${formatBytes(file.size)}`;
      for (let i = 1; i <= origPageCount; i += 1) {
        setProgressBar(progressBar, progressLabel, Math.round((i / origPageCount) * 100), `Rendering thumbnail ${i}/${origPageCount}...`);
        const { canvas } = await renderPdfJsPageToCanvas(pdfDoc, i, 0.45);
        cachedThumbs.push(canvas.toDataURL("image/jpeg", 0.72));
      }
      toolbarEl.classList.remove("hidden");
      resetOrder(cachedThumbs);
    } catch (_) {
      showToast("Could not render PDF locally.", true);
    } finally {
      progressWrap.classList.add("hidden");
    }
  },
});

resetBtn?.addEventListener("click", () => {
  if (cachedThumbs.length) resetOrder(cachedThumbs);
});

saveBtn?.addEventListener("click", async () => {
  if (!currentBytes || !cards.length) {
    showToast("Keep at least 1 page before saving.", true);
    return;
  }
  saveBtn.disabled = true;
  try {
    const src = await window.PDFLib.PDFDocument.load(currentBytes);
    const out = await window.PDFLib.PDFDocument.create();
    const { degrees } = window.PDFLib;
    for (const c of cards) {
      const [copied] = await out.copyPages(src, [c.origIndex]);
      if (c.rotDeg !== 0) {
        const curRot = copied.getRotation().angle || 0;
        copied.setRotation(degrees((curRot + c.rotDeg) % 360));
      }
      out.addPage(copied);
    }
    const outBytes = await out.save();
    const blob = new Blob([outBytes], { type: "application/pdf" });
    const outName = `${currentFile.name.replace(/\.pdf$/i, "")}-organized.pdf`;
    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="font-extrabold text-emerald-800 dark:text-emerald-200">✅ Saved Organized PDF (${cards.length} pages) &bull; ${formatBytes(blob.size)}</div>
        <button type="button" id="orgDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download PDF</button>
      </div>`;
    document.getElementById("orgDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
    downloadBlob(blob, outName);
  } catch (err) {
    showToast(err?.message || "Failed saving PDF.", true);
  } finally {
    saveBtn.disabled = false;
  }
});
