import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { compressCanvasToExactKB, loadImageFromFile, renderResizedCanvas } from "./image_core.js";

const zoneEl = document.getElementById("dropZone");
const inputEl = document.getElementById("fileInput");
const workspaceEl = document.getElementById("toolWorkspace");
const origPreview = document.getElementById("origPreview");
const outPreview = document.getElementById("outPreview");
const origMeta = document.getElementById("origMeta");
const outMeta = document.getElementById("outMeta");
const targetKbInput = document.getElementById("targetKbInput");
const formatSelect = document.getElementById("outputFormat");
const allowShrinkCheck = document.getElementById("allowDownscale");
const compressBtn = document.getElementById("runCompressBtn");
const downloadBtn = document.getElementById("downloadBtn");

let loadedImg = null;
let loadedFile = null;
let outputBlob = null;
let outputUrl = null;

document.querySelectorAll(".kb-preset-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    targetKbInput.value = btn.dataset.kb;
    if (loadedImg) runCompression();
  });
});

attachDropzone({
  zoneEl,
  inputEl,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      loadedImg = await loadImageFromFile(file);
      loadedFile = file;
      origPreview.src = URL.createObjectURL(file);
      origMeta.textContent = `${formatBytes(file.size)} • ${loadedImg.naturalWidth}×${loadedImg.naturalHeight} px`;
      workspaceEl.classList.remove("hidden");
      await runCompression();
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

async function runCompression() {
  if (!loadedImg || !loadedFile) {
    showToast("Upload an image first.", true);
    return;
  }
  const targetKb = Math.max(5, Math.min(5000, Number(targetKbInput.value) || 50));
  const mime = formatSelect.value || "image/jpeg";
  const allowDownscale = Boolean(allowShrinkCheck.checked);

  compressBtn.disabled = true;
  compressBtn.textContent = "Compressing locally...";
  try {
    const baseCanvas = renderResizedCanvas(loadedImg, loadedImg.naturalWidth, loadedImg.naturalHeight, {
      fitMode: "stretch",
      bgColor: mime === "image/jpeg" ? "#ffffff" : null,
    });

    const res = await compressCanvasToExactKB(baseCanvas, targetKb, {
      mimeType: mime,
      allowDownscale,
    });
    outputBlob = res.blob;
    if (outputUrl) URL.revokeObjectURL(outputUrl);
    outputUrl = URL.createObjectURL(outputBlob);
    outPreview.src = outputUrl;

    const savedPct = Math.max(0, Math.round((1 - outputBlob.size / loadedFile.size) * 100));
    const statusOk = outputBlob.size <= targetKb * 1024;
    outMeta.innerHTML = `<span class="${statusOk ? "text-emerald-600 dark:text-emerald-400 font-extrabold" : "text-amber-500 font-extrabold"}">${formatBytes(outputBlob.size)}</span> • ${res.width}×${res.height} px • Q=${Math.round(res.quality * 100)}% (${savedPct}% smaller)`;
    downloadBtn.classList.remove("hidden");
    showToast(`Compressed cleanly to ${formatBytes(outputBlob.size)}!`);
  } catch (err) {
    showToast(err.message || "Compression failed.", true);
  } finally {
    compressBtn.disabled = false;
    compressBtn.textContent = "⚡ Compress to Exact KB";
  }
}

compressBtn?.addEventListener("click", runCompression);
formatSelect?.addEventListener("change", () => loadedImg && runCompression());

downloadBtn?.addEventListener("click", () => {
  if (!outputBlob || !loadedFile) return;
  const ext = formatSelect.value === "image/webp" ? "webp" : "jpg";
  const baseName = loadedFile.name.replace(/\.[^.]+$/, "");
  downloadBlob(outputBlob, `${baseName}-${targetKbInput.value}kb.${ext}`);
});
