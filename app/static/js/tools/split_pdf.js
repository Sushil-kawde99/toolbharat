import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { parsePageRangeExpression, readFileAsUint8Array } from "./pdf_core.js";

let currentFile = null;
let currentBytes = null;
let totalPages = 0;

const infoEl = document.getElementById("splitFileInfo");
const rangeWrap = document.getElementById("splitRangeWrap");
const rangeInput = document.getElementById("splitRangeInput");
const modeRange = document.getElementById("splitModeRange");
const modeAll = document.getElementById("splitModeAll");
const splitBtn = document.getElementById("splitBtn");
const progressWrap = document.getElementById("splitProgressWrap");
const progressBar = document.getElementById("splitProgressBar");
const progressLabel = document.getElementById("splitProgressLabel");
const resultEl = document.getElementById("splitResult");

function syncMode() {
  if (modeAll?.checked) rangeWrap?.classList.add("hidden");
  else rangeWrap?.classList.remove("hidden");
}
modeRange?.addEventListener("change", syncMode);
modeAll?.addEventListener("change", syncMode);

attachDropzone({
  zoneEl: document.getElementById("splitDropzone"),
  inputEl: document.getElementById("splitInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    resultEl.classList.add("hidden");
    try {
      const bytes = await readFileAsUint8Array(file);
      const doc = await window.PDFLib.PDFDocument.load(bytes);
      currentFile = file;
      currentBytes = bytes;
      totalPages = doc.getPageCount();
      infoEl.classList.remove("hidden");
      infoEl.innerHTML = `<span class="font-extrabold">${file.name}</span> &bull; <strong>${totalPages} pages</strong> &bull; ${formatBytes(file.size)}`;
      rangeInput.value = totalPages > 1 ? `1-${Math.min(2, totalPages)}` : "1";
    } catch (_) {
      showToast("Failed to read PDF. Ensure it is not password-encrypted.", true);
    }
  },
});

splitBtn?.addEventListener("click", async () => {
  if (!currentBytes) {
    showToast("Please drop a PDF file first.", true);
    return;
  }
  splitBtn.disabled = true;
  progressWrap.classList.remove("hidden");
  resultEl.classList.add("hidden");
  const baseName = currentFile.name.replace(/\.pdf$/i, "");

  try {
    const src = await window.PDFLib.PDFDocument.load(currentBytes);
    if (modeAll?.checked) {
      const zip = new window.JSZip();
      for (let i = 0; i < totalPages; i += 1) {
        setProgressBar(progressBar, progressLabel, Math.round(((i + 1) / totalPages) * 90), `Extracting page ${i + 1}/${totalPages}...`);
        const singleDoc = await window.PDFLib.PDFDocument.create();
        const [copied] = await singleDoc.copyPages(src, [i]);
        singleDoc.addPage(copied);
        const out = await singleDoc.save();
        zip.file(`${baseName}-page-${String(i + 1).padStart(3, "0")}.pdf`, out);
      }
      setProgressBar(progressBar, progressLabel, 95, "Building ZIP archive...");
      const zipBlob = await zip.generateAsync({ type: "blob" });
      setProgressBar(progressBar, progressLabel, 100, "Ready!");
      resultEl.classList.remove("hidden");
      resultEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
          <div>
            <div class="font-extrabold text-emerald-800 dark:text-emerald-200">✅ Split all ${totalPages} pages into ZIP (${formatBytes(zipBlob.size)})</div>
          </div>
          <button type="button" id="splitZipDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download ZIP</button>
        </div>`;
      document.getElementById("splitZipDlBtn")?.addEventListener("click", () => downloadBlob(zipBlob, `${baseName}-split-pages.zip`));
      downloadBlob(zipBlob, `${baseName}-split-pages.zip`);
    } else {
      const pickedPages = parsePageRangeExpression(rangeInput.value, totalPages);
      if (!pickedPages.length) throw new Error("Enter at least one valid page number (e.g. 1-3, 5).");
      setProgressBar(progressBar, progressLabel, 50, `Extracting ${pickedPages.length} pages...`);
      const outDoc = await window.PDFLib.PDFDocument.create();
      const copied = await outDoc.copyPages(src, pickedPages.map((n) => n - 1));
      copied.forEach((p) => outDoc.addPage(p));
      const outBytes = await outDoc.save();
      const blob = new Blob([outBytes], { type: "application/pdf" });
      setProgressBar(progressBar, progressLabel, 100, "Done!");
      const outName = `${baseName}-pages-${pickedPages.length}.pdf`;
      resultEl.classList.remove("hidden");
      resultEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs">
          <div>
            <div class="font-extrabold text-emerald-800 dark:text-emerald-200">✅ Extracted pages [${pickedPages.join(", ")}] &bull; ${formatBytes(blob.size)}</div>
          </div>
          <button type="button" id="splitPdfDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download Extracted PDF</button>
        </div>`;
      document.getElementById("splitPdfDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
      downloadBlob(blob, outName);
    }
  } catch (err) {
    showToast(err?.message || "Split operation failed.", true);
  } finally {
    splitBtn.disabled = false;
  }
});
