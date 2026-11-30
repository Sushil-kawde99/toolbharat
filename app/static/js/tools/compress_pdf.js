import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { canvasToDataUrlBlob, openPdfJsDocument, readFileAsUint8Array, renderPdfJsPageToCanvas } from "./pdf_core.js";

let currentFile = null;
let currentBytes = null;
let pageCount = 0;

const metaEl = document.getElementById("cmpPdfMeta");
const targetInput = document.getElementById("cmpPdfTargetKb");
const scaleSelect = document.getElementById("cmpPdfScaleHint");
const runBtn = document.getElementById("cmpPdfBtn");
const progressWrap = document.getElementById("cmpPdfProgressWrap");
const progressBar = document.getElementById("cmpPdfProgressBar");
const progressLabel = document.getElementById("cmpPdfProgressLabel");
const resultEl = document.getElementById("cmpPdfResult");

document.querySelectorAll(".cmp-pdf-preset").forEach((btn) => {
  btn.addEventListener("click", () => {
    targetInput.value = btn.dataset.kb;
  });
});

attachDropzone({
  zoneEl: document.getElementById("cmpPdfDropzone"),
  inputEl: document.getElementById("cmpPdfInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    resultEl.classList.add("hidden");
    try {
      const bytes = await readFileAsUint8Array(file);
      const doc = await openPdfJsDocument(bytes);
      currentFile = file;
      currentBytes = bytes;
      pageCount = doc.numPages;
      metaEl.classList.remove("hidden");
      metaEl.innerHTML = `<strong>${file.name}</strong> &bull; ${pageCount} page(s) &bull; Original Size: <strong>${formatBytes(file.size)}</strong>`;
    } catch (_) {
      showToast("Could not open PDF locally. Unlock password-protected PDFs first.", true);
    }
  },
});

async function buildPdfAtScaleAndQuality(pdfJsDoc, scale, quality) {
  const outDoc = await window.PDFLib.PDFDocument.create();
  for (let p = 1; p <= pdfJsDoc.numPages; p += 1) {
    const page = await pdfJsDoc.getPage(p);
    const origViewport = page.getViewport({ scale: 1.0 });
    const renderViewport = page.getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));
    const ctx = canvas.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;

    const jpgBlob = await canvasToDataUrlBlob(canvas, "image/jpeg", quality);
    const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
    const jpgImg = await outDoc.embedJpg(jpgBytes);
    const pdfPage = outDoc.addPage([origViewport.width, origViewport.height]);
    pdfPage.drawImage(jpgImg, {
      x: 0,
      y: 0,
      width: origViewport.width,
      height: origViewport.height,
    });
  }
  const bytes = await outDoc.save({ useObjectStreams: true });
  return bytes;
}

runBtn?.addEventListener("click", async () => {
  if (!currentBytes) {
    showToast("Upload a PDF file first.", true);
    return;
  }
  const targetKb = Math.max(25, parseFloat(targetInput.value) || 200);
  const targetBytes = targetKb * 1024;
  runBtn.disabled = true;
  progressWrap.classList.remove("hidden");
  resultEl.classList.add("hidden");

  try {
    const pdfJsDoc = await openPdfJsDocument(currentBytes);
    let baseScale = parseFloat(scaleSelect.value) || 1.2;
    let bestBytes = null;
    const scaleCandidates = [baseScale, Math.min(baseScale, 0.95), 0.72, 0.55];

    for (let sIdx = 0; sIdx < scaleCandidates.length; sIdx += 1) {
      const sc = scaleCandidates[sIdx];
      setProgressBar(progressBar, progressLabel, 15 + sIdx * 20, `Optimizing pages (${Math.round(sc * 72)} DPI pass)...`);
      // Check high quality first, then binary search quality [0.18..0.88]
      let lo = 0.16;
      let hi = 0.86;
      let passBest = null;
      for (let iter = 0; iter < 5; iter += 1) {
        const mid = (lo + hi) / 2;
        const candidate = await buildPdfAtScaleAndQuality(pdfJsDoc, sc, mid);
        if (!bestBytes || candidate.length < bestBytes.length) bestBytes = candidate;
        if (candidate.length <= targetBytes) {
          passBest = candidate;
          bestBytes = candidate;
          lo = mid; // try higher quality
        } else {
          hi = mid;
        }
      }
      if (passBest && passBest.length <= targetBytes) {
        bestBytes = passBest;
        break;
      }
    }

    setProgressBar(progressBar, progressLabel, 100, "Compression complete!");
    const blob = new Blob([bestBytes], { type: "application/pdf" });
    const outName = `${currentFile.name.replace(/\.pdf$/i, "")}-under-${Math.round(targetKb)}kb.pdf`;
    const metTarget = blob.size <= targetBytes;
    const savedPct = Math.max(0, Math.round((1 - blob.size / currentFile.size) * 100));

    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="rounded-xl border ${metTarget ? "border-emerald-500/30 bg-emerald-500/10" : "border-amber-500/30 bg-amber-500/10"} p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div>
          <div class="font-extrabold ${metTarget ? "text-emerald-800 dark:text-emerald-200" : "text-amber-800 dark:text-amber-200"}">
            ${metTarget ? "✅ Target Met:" : "⚠️ Best Compressed Size:"} ${formatBytes(blob.size)} (Reduced ${savedPct}% from ${formatBytes(currentFile.size)})
          </div>
          <div class="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">Pages flattened cleanly inside your browser with zero server transmission.</div>
        </div>
        <button type="button" id="cmpPdfDlBtn" class="rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2 font-extrabold text-white">Download PDF</button>
      </div>`;
    document.getElementById("cmpPdfDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
  } catch (err) {
    showToast(err?.message || "PDF compression failed.", true);
  } finally {
    runBtn.disabled = false;
  }
});
