import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { compressCanvasToExactKB, loadImageFromFile, renderResizedCanvas, stampNameAndDate } from "./image_core.js";

const photoZone = document.getElementById("photoDropZone");
const photoInput = document.getElementById("photoFileInput");
const signZone = document.getElementById("signDropZone");
const signInput = document.getElementById("signFileInput");
const layoutSelect = document.getElementById("joinLayout");
const cleanSlider = document.getElementById("signCleanStrength");
const cleanVal = document.getElementById("cleanStrengthVal");
const targetKbInput = document.getElementById("targetKbInput");
const nameInput = document.getElementById("stampName");
const dateInput = document.getElementById("stampDate");
const outPreview = document.getElementById("outPreview");
const outMeta = document.getElementById("outMeta");
const resultBox = document.getElementById("resultSection");
const generateBtn = document.getElementById("joinGenerateBtn");
const downloadBtn = document.getElementById("downloadBtn");

let photoImg = null;
let signImg = null;
let outputBlob = null;
let outputUrl = null;

cleanSlider?.addEventListener("input", () => {
  cleanVal.textContent = `${cleanSlider.value}%`;
  if (photoImg && signImg) generateCombined();
});

attachDropzone({
  zoneEl: photoZone,
  inputEl: photoInput,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      photoImg = await loadImageFromFile(file);
      document.getElementById("photoStatus").textContent = `✓ ${file.name} (${photoImg.naturalWidth}×${photoImg.naturalHeight})`;
      if (photoImg && signImg) await generateCombined();
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

attachDropzone({
  zoneEl: signZone,
  inputEl: signInput,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      signImg = await loadImageFromFile(file);
      document.getElementById("signStatus").textContent = `✓ ${file.name} (${signImg.naturalWidth}×${signImg.naturalHeight})`;
      if (photoImg && signImg) await generateCombined();
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

async function generateCombined() {
  if (!photoImg || !signImg) {
    showToast("Please upload BOTH Passport Photo and Signature.", true);
    return;
  }

  const cleanStrength = Number(cleanSlider.value) || 0;
  const photoCanvas = renderResizedCanvas(photoImg, 400, 500, { fitMode: "cover", bgColor: "#ffffff" });
  stampNameAndDate(photoCanvas, nameInput.value, dateInput.value);

  const isHorizontal = layoutSelect.value === "side_by_side";
  const signW = isHorizontal ? 380 : 400;
  const signH = isHorizontal ? 500 : 150;
  const signCanvas = renderResizedCanvas(signImg, signW, signH, {
    fitMode: "contain",
    bgColor: "#ffffff",
    enhanceSignature: cleanStrength,
  });

  const combined = document.createElement("canvas");
  const pad = 16;
  if (isHorizontal) {
    combined.width = photoCanvas.width + signCanvas.width + pad * 3;
    combined.height = photoCanvas.height + pad * 2;
  } else {
    combined.width = photoCanvas.width + pad * 2;
    combined.height = photoCanvas.height + signCanvas.height + pad * 3;
  }

  const cctx = combined.getContext("2d");
  cctx.fillStyle = "#ffffff";
  cctx.fillRect(0, 0, combined.width, combined.height);

  cctx.drawImage(photoCanvas, pad, pad);
  if (isHorizontal) {
    cctx.drawImage(signCanvas, photoCanvas.width + pad * 2, pad);
    cctx.strokeStyle = "#cbd5e1";
    cctx.strokeRect(photoCanvas.width + pad * 2, pad, signCanvas.width, signCanvas.height);
  } else {
    cctx.drawImage(signCanvas, pad, photoCanvas.height + pad * 2);
    cctx.strokeStyle = "#cbd5e1";
    cctx.strokeRect(pad, photoCanvas.height + pad * 2, signCanvas.width, signCanvas.height);
  }

  const targetKb = Math.max(10, Math.min(2000, Number(targetKbInput.value) || 100));
  const res = await compressCanvasToExactKB(combined, targetKb, { mimeType: "image/jpeg", allowDownscale: true });
  outputBlob = res.blob;
  if (outputUrl) URL.revokeObjectURL(outputUrl);
  outputUrl = URL.createObjectURL(outputBlob);
  outPreview.src = outputUrl;
  outMeta.textContent = `${res.width}×${res.height} px • ${formatBytes(outputBlob.size)} (Limit: ${targetKb} KB)`;
  resultBox.classList.remove("hidden");
  downloadBtn.classList.remove("hidden");
}

generateBtn?.addEventListener("click", generateCombined);
[layoutSelect, nameInput, dateInput, targetKbInput].forEach((el) => {
  el?.addEventListener("change", () => photoImg && signImg && generateCombined());
});
downloadBtn?.addEventListener("click", () => outputBlob && downloadBlob(outputBlob, "photo-plus-signature.jpg"));
