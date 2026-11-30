import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { canvasToBlobAsync, loadImageFromFile, renderResizedCanvas } from "./image_core.js";

const zoneEl = document.getElementById("dropZone");
const inputEl = document.getElementById("fileInput");
const workspaceEl = document.getElementById("toolWorkspace");
const unitSelect = document.getElementById("unitSelect");
const dpiInput = document.getElementById("dpiInput");
const widthInput = document.getElementById("widthInput");
const heightInput = document.getElementById("heightInput");
const lockAspect = document.getElementById("lockAspect");
const formatSelect = document.getElementById("outputFormat");
const resizeBtn = document.getElementById("runResizeBtn");
const downloadBtn = document.getElementById("downloadBtn");
const outPreview = document.getElementById("outPreview");
const dimReadout = document.getElementById("dimReadout");
const outMeta = document.getElementById("outMeta");

let loadedImg = null;
let loadedFile = null;
let outputBlob = null;
let outputUrl = null;
let aspect = 1;

function toPixels(val, unit, dpi, refPx) {
  const num = Number(val) || 0;
  if (unit === "cm") return Math.max(1, Math.round((num / 2.54) * dpi));
  if (unit === "in") return Math.max(1, Math.round(num * dpi));
  if (unit === "pct") return Math.max(1, Math.round((refPx * num) / 100));
  return Math.max(1, Math.round(num));
}

function fromPixels(px, unit, dpi, refPx) {
  if (unit === "cm") return Number(((px / dpi) * 2.54).toFixed(2));
  if (unit === "in") return Number((px / dpi).toFixed(2));
  if (unit === "pct") return refPx ? Math.round((px / refPx) * 100) : 100;
  return Math.round(px);
}

function updateComputedBanner() {
  if (!loadedImg) return;
  const dpi = Math.max(72, Math.min(1200, Number(dpiInput.value) || 300));
  const unit = unitSelect.value;
  const pxW = toPixels(widthInput.value, unit, dpi, loadedImg.naturalWidth);
  const pxH = toPixels(heightInput.value, unit, dpi, loadedImg.naturalHeight);
  dimReadout.textContent = `Target Output: ${pxW} × ${pxH} px (${dpi} DPI)`;
  return { pxW, pxH };
}

document.querySelectorAll(".preset-dim-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    unitSelect.value = btn.dataset.unit;
    dpiInput.value = btn.dataset.dpi || "300";
    lockAspect.checked = false;
    widthInput.value = btn.dataset.w;
    heightInput.value = btn.dataset.h;
    if (loadedImg) runResize();
  });
});

unitSelect?.addEventListener("change", () => {
  if (!loadedImg) return;
  const dpi = Number(dpiInput.value) || 300;
  const unit = unitSelect.value;
  if (unit === "pct") {
    widthInput.value = "100";
    heightInput.value = "100";
  } else {
    widthInput.value = fromPixels(loadedImg.naturalWidth, unit, dpi, loadedImg.naturalWidth);
    heightInput.value = fromPixels(loadedImg.naturalHeight, unit, dpi, loadedImg.naturalHeight);
  }
  updateComputedBanner();
});

widthInput?.addEventListener("input", () => {
  if (lockAspect.checked && loadedImg && aspect > 0) {
    if (unitSelect.value === "pct") {
      heightInput.value = widthInput.value;
    } else {
      const w = Number(widthInput.value) || 0;
      heightInput.value = unitSelect.value === "px" ? Math.max(1, Math.round(w / aspect)) : Number((w / aspect).toFixed(2));
    }
  }
  updateComputedBanner();
});

heightInput?.addEventListener("input", () => {
  if (lockAspect.checked && loadedImg && aspect > 0) {
    if (unitSelect.value === "pct") {
      widthInput.value = heightInput.value;
    } else {
      const h = Number(heightInput.value) || 0;
      widthInput.value = unitSelect.value === "px" ? Math.max(1, Math.round(h * aspect)) : Number((h * aspect).toFixed(2));
    }
  }
  updateComputedBanner();
});

dpiInput?.addEventListener("input", updateComputedBanner);

attachDropzone({
  zoneEl,
  inputEl,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp", ".bmp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      loadedImg = await loadImageFromFile(file);
      loadedFile = file;
      aspect = loadedImg.naturalWidth / loadedImg.naturalHeight;
      unitSelect.value = "px";
      widthInput.value = loadedImg.naturalWidth;
      heightInput.value = loadedImg.naturalHeight;
      workspaceEl.classList.remove("hidden");
      await runResize();
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

async function runResize() {
  if (!loadedImg || !loadedFile) {
    showToast("Upload an image first.", true);
    return;
  }
  const dims = updateComputedBanner();
  const pxW = Math.min(8000, dims.pxW);
  const pxH = Math.min(8000, dims.pxH);
  const mime = formatSelect.value || "image/jpeg";

  const canvas = renderResizedCanvas(loadedImg, pxW, pxH, {
    fitMode: "stretch",
    bgColor: mime === "image/jpeg" ? "#ffffff" : null,
  });
  outputBlob = await canvasToBlobAsync(canvas, mime, 0.92);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = URL.createObjectURL(outputBlob);
  outPreview.src = outputUrl;
  outMeta.textContent = `${pxW} × ${pxH} px • ${formatBytes(outputBlob.size)}`;
  downloadBtn.classList.remove("hidden");
}

resizeBtn?.addEventListener("click", runResize);

downloadBtn?.addEventListener("click", () => {
  if (!outputBlob || !loadedFile) return;
  const ext = formatSelect.value === "image/png" ? "png" : formatSelect.value === "image/webp" ? "webp" : "jpg";
  const baseName = loadedFile.name.replace(/\.[^.]+$/, "");
  downloadBlob(outputBlob, `${baseName}-resized.${ext}`);
});
