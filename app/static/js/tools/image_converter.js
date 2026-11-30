import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { canvasToBlobAsync, loadImageFromFile, renderResizedCanvas } from "./image_core.js";

const zoneEl = document.getElementById("dropZone");
const inputEl = document.getElementById("fileInput");
const workspaceEl = document.getElementById("toolWorkspace");
const formatSelect = document.getElementById("outputFormat");
const qualitySlider = document.getElementById("qualityRange");
const qualityLabel = document.getElementById("qualityVal");
const fillWhiteCheck = document.getElementById("fillWhiteBg");
const outPreview = document.getElementById("outPreview");
const outMeta = document.getElementById("outMeta");
const convertBtn = document.getElementById("convertBtn");
const downloadBtn = document.getElementById("downloadBtn");

let loadedImg = null;
let loadedFile = null;
let outputBlob = null;
let outputUrl = null;

qualitySlider?.addEventListener("input", () => {
  qualityLabel.textContent = `${qualitySlider.value}%`;
});

attachDropzone({
  zoneEl,
  inputEl,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      loadedImg = await loadImageFromFile(file);
      loadedFile = file;
      workspaceEl.classList.remove("hidden");
      await runConvert();
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

async function runConvert() {
  if (!loadedImg || !loadedFile) return;
  const mime = formatSelect.value || "image/jpeg";
  const q = (Number(qualitySlider.value) || 90) / 100;
  const useWhite = fillWhiteCheck.checked || mime === "image/jpeg";

  const canvas = renderResizedCanvas(loadedImg, loadedImg.naturalWidth, loadedImg.naturalHeight, {
    fitMode: "stretch",
    bgColor: useWhite ? "#ffffff" : null,
  });
  outputBlob = await canvasToBlobAsync(canvas, mime, q);
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = URL.createObjectURL(outputBlob);
  outPreview.src = outputUrl;
  outMeta.textContent = `Original: ${formatBytes(loadedFile.size)} → Output: ${formatBytes(outputBlob.size)} (${loadedImg.naturalWidth}×${loadedImg.naturalHeight} px)`;
  downloadBtn.classList.remove("hidden");
}

convertBtn?.addEventListener("click", async () => {
  await runConvert();
  showToast("Format converted cleanly!");
});
formatSelect?.addEventListener("change", () => loadedImg && runConvert());

downloadBtn?.addEventListener("click", () => {
  if (!outputBlob || !loadedFile) return;
  const ext = formatSelect.value === "image/png" ? "png" : formatSelect.value === "image/webp" ? "webp" : "jpg";
  const baseName = loadedFile.name.replace(/\.[^.]+$/, "");
  downloadBlob(outputBlob, `${baseName}.${ext}`);
});
