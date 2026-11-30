import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { readFileAsUint8Array } from "./pdf_core.js";

const queue = []; // { id, file, bytes, pageCount }
let seq = 0;

const queueEl = document.getElementById("mergeQueue");
const actionsEl = document.getElementById("mergeActions");
const mergeBtn = document.getElementById("mergeBtn");
const progressWrap = document.getElementById("mergeProgressWrap");
const progressBar = document.getElementById("mergeProgressBar");
const progressLabel = document.getElementById("mergeProgressLabel");
const resultEl = document.getElementById("mergeResult");

function renderQueue() {
  if (!queue.length) {
    queueEl.classList.add("hidden");
    actionsEl.classList.add("hidden");
    return;
  }
  queueEl.classList.remove("hidden");
  actionsEl.classList.remove("hidden");
  const totalPages = queue.reduce((s, item) => s + item.pageCount, 0);
  queueEl.innerHTML =
    `<div class="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300 mb-2">
      <span>${queue.length} PDF file(s) queued &bull; ${totalPages} total page(s)</span>
      <button type="button" id="mergeClearBtn" class="text-rose-600 hover:underline">Clear All</button>
    </div>` +
    queue
      .map(
        (item, idx) => `
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs">
        <div class="min-w-0 flex-1">
          <div class="font-extrabold text-slate-900 dark:text-white truncate">${idx + 1}. ${item.file.name}</div>
          <div class="text-[11px] text-slate-500 dark:text-slate-400">${item.pageCount} page(s) &bull; ${formatBytes(item.file.size)}</div>
        </div>
        <div class="flex items-center gap-1.5">
          <button type="button" data-act="up" data-idx="${idx}" ${idx === 0 ? "disabled" : ""} class="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 font-bold disabled:opacity-40">&uarr;</button>
          <button type="button" data-act="down" data-idx="${idx}" ${idx === queue.length - 1 ? "disabled" : ""} class="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 font-bold disabled:opacity-40">&darr;</button>
          <button type="button" data-act="del" data-idx="${idx}" class="rounded-lg border border-rose-300 text-rose-600 px-2 py-1 font-bold">✕</button>
        </div>
      </div>`
      )
      .join("");

  document.getElementById("mergeClearBtn")?.addEventListener("click", () => {
    queue.length = 0;
    resultEl.classList.add("hidden");
    renderQueue();
  });

  queueEl.querySelectorAll("button[data-act]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = parseInt(btn.dataset.idx, 10);
      const act = btn.dataset.act;
      if (act === "up" && idx > 0) {
        [queue[idx - 1], queue[idx]] = [queue[idx], queue[idx - 1]];
      } else if (act === "down" && idx < queue.length - 1) {
        [queue[idx + 1], queue[idx]] = [queue[idx], queue[idx + 1]];
      } else if (act === "del") {
        queue.splice(idx, 1);
      }
      renderQueue();
    });
  });
}

attachDropzone({
  zoneEl: document.getElementById("mergeDropzone"),
  inputEl: document.getElementById("mergeInput"),
  acceptExtensions: [".pdf"],
  multiple: true,
  async onFiles(files) {
    resultEl.classList.add("hidden");
    for (const file of files) {
      try {
        const bytes = await readFileAsUint8Array(file);
        const doc = await window.PDFLib.PDFDocument.load(bytes);
        queue.push({ id: ++seq, file, bytes, pageCount: doc.getPageCount() });
      } catch (err) {
        showToast(`Could not load "${file.name}" (it may be password locked or corrupted).`, true);
      }
    }
    renderQueue();
  },
});

mergeBtn?.addEventListener("click", async () => {
  if (queue.length < 2) {
    showToast("Add at least 2 PDF files to merge.", true);
    return;
  }
  mergeBtn.disabled = true;
  progressWrap.classList.remove("hidden");
  resultEl.classList.add("hidden");
  try {
    const merged = await window.PDFLib.PDFDocument.create();
    for (let i = 0; i < queue.length; i += 1) {
      setProgressBar(progressBar, progressLabel, Math.round(((i + 0.3) / queue.length) * 100), `Copying ${queue[i].file.name}...`);
      const src = await window.PDFLib.PDFDocument.load(queue[i].bytes);
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    }
    setProgressBar(progressBar, progressLabel, 95, "Finalizing merged PDF...");
    const outBytes = await merged.save();
    setProgressBar(progressBar, progressLabel, 100, "Done!");
    const blob = new Blob([outBytes], { type: "application/pdf" });
    const outName = `toolbharat-merged-${merged.getPageCount()}pages.pdf`;
    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
        <div class="text-xs">
          <div class="font-extrabold text-emerald-800 dark:text-emerald-200">✅ Merged ${queue.length} PDFs (${merged.getPageCount()} pages) &bull; ${formatBytes(blob.size)}</div>
          <div class="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">100% assembled in browser memory — zero files uploaded.</div>
        </div>
        <button type="button" id="mergeDownloadBtn" class="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-xs font-extrabold text-white transition">Download Merged PDF</button>
      </div>`;
    document.getElementById("mergeDownloadBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
    downloadBlob(blob, outName);
  } catch (err) {
    showToast(err?.message || "Failed to merge PDFs.", true);
  } finally {
    mergeBtn.disabled = false;
  }
});
