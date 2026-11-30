import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { canvasToDataUrlBlob, openPdfJsDocument, readFileAsUint8Array, renderPdfJsPageToCanvas } from "./pdf_core.js";

let currentFile = null;
let currentBytes = null;
let renderedPages = []; // { pageNum, blob, ext, w, h, url }

const metaEl = document.getElementById("p2jMeta");
const formatEl = document.getElementById("p2jFormat");
const dpiEl = document.getElementById("p2jDpi");
const qualEl = document.getElementById("p2jQuality");
const qualVal = document.getElementById("p2jQualityVal");
const runBtn = document.getElementById("p2jBtn");
const zipBtn = document.getElementById("p2jZipBtn");
const progressWrap = document.getElementById("p2jProgressWrap");
const progressBar = document.getElementById("p2jProgressBar");
const progressLabel = document.getElementById("p2jProgressLabel");
const galleryEl = document.getElementById("p2jGallery");

qualEl?.addEventListener("input", () => {
  if (qualVal) qualVal.textContent = `${qualEl.value}%`;
});

function clearGallery() {
  renderedPages.forEach((p) => URL.revokeObjectURL(p.url));
  renderedPages = [];
  galleryEl.innerHTML = "";
  zipBtn?.classList.add("hidden");
}

attachDropzone({
  zoneEl: document.getElementById("p2jDropzone"),
  inputEl: document.getElementById("p2jInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    clearGallery();
    try {
      const bytes = await readFileAsUint8Array(file);
      const doc = await openPdfJsDocument(bytes);
      currentFile = file;
      currentBytes = bytes;
      metaEl.classList.remove("hidden");
      metaEl.innerHTML = `<strong>${file.name}</strong> &bull; ${doc.numPages} page(s) &bull; ${formatBytes(file.size)}`;
    } catch (_) {
      showToast("Failed to read PDF locally.", true);
    }
  },
});

runBtn?.addEventListener("click", async () => {
  if (!currentBytes) {
    showToast("Please select a PDF first.", true);
    return;
  }
  clearGallery();
  runBtn.disabled = true;
  progressWrap.classList.remove("hidden");
  const isPng = formatEl.value === "png";
  const mime = isPng ? "image/png" : "image/jpeg";
  const ext = isPng ? "png" : "jpg";
  const scale = (parseInt(dpiEl.value, 10) || 150) / 72;
  const quality = Math.max(0.4, Math.min(1, parseInt(qualEl.value, 10) / 100));
  const baseName = currentFile.name.replace(/\.pdf$/i, "");

  try {
    const doc = await openPdfJsDocument(currentBytes);
    for (let i = 1; i <= doc.numPages; i += 1) {
      setProgressBar(progressBar, progressLabel, Math.round((i / doc.numPages) * 100), `Rendering page ${i}/${doc.numPages}...`);
      const { canvas } = await renderPdfJsPageToCanvas(doc, i, scale);
      const blob = await canvasToDataUrlBlob(canvas, mime, quality);
      const url = URL.createObjectURL(blob);
      const item = { pageNum: i, blob, ext, w: canvas.width, h: canvas.height, url };
      renderedPages.push(item);

      const card = document.createElement("div");
      card.className = "rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex flex-col justify-between gap-2";
      card.innerHTML = `
        <img src="${url}" alt="Page ${i}" class="w-full h-44 object-contain bg-white rounded border border-slate-200" />
        <div class="text-[11px] flex items-center justify-between text-slate-600 dark:text-slate-300">
          <span class="font-extrabold">Page ${i}</span>
          <span>${canvas.width}×${canvas.height} &bull; ${formatBytes(blob.size)}</span>
        </div>
        <button type="button" class="p2j-one-dl w-full rounded-lg bg-indigo-600 hover:bg-indigo-500 py-1.5 text-xs font-bold text-white">Download Page ${i}.${ext}</button>`;
      card.querySelector(".p2j-one-dl").addEventListener("click", () => {
        downloadBlob(blob, `${baseName}-page-${i}.${ext}`);
      });
      galleryEl.appendChild(card);
    }
    zipBtn?.classList.remove("hidden");
  } catch (err) {
    showToast(err?.message || "Failed converting PDF pages.", true);
  } finally {
    runBtn.disabled = false;
  }
});

zipBtn?.addEventListener("click", async () => {
  if (!renderedPages.length || !window.JSZip) return;
  const zip = new window.JSZip();
  const baseName = currentFile.name.replace(/\.pdf$/i, "");
  for (const item of renderedPages) {
    zip.file(`${baseName}-page-${String(item.pageNum).padStart(3, "0")}.${item.ext}`, item.blob);
  }
  const blob = await zip.generateAsync({ type: "blob" });
  downloadBlob(blob, `${baseName}-images.zip`);
});
