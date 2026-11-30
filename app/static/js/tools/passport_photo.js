import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { canvasToBlobAsync, loadImageFromFile, renderResizedCanvas, stampNameAndDate } from "./image_core.js";

const zoneEl = document.getElementById("dropZone");
const inputEl = document.getElementById("fileInput");
const workspaceEl = document.getElementById("toolWorkspace");
const sizeSelect = document.getElementById("passportSizePreset");
const bgSelect = document.getElementById("bgFillColor");
const sheetSelect = document.getElementById("sheetLayout");
const nameInput = document.getElementById("stampName");
const dateInput = document.getElementById("stampDate");
const singlePreview = document.getElementById("singlePreview");
const sheetPreview = document.getElementById("sheetPreview");
const singleMeta = document.getElementById("singleMeta");
const sheetMeta = document.getElementById("sheetMeta");
const dlSingleBtn = document.getElementById("downloadSingleBtn");
const dlSheetBtn = document.getElementById("downloadSheetBtn");

let loadedImg = null;
let singleBlob = null;
let sheetBlob = null;
let singleUrl = null;
let sheetUrl = null;

const SIZES_300DPI = {
  india_35x45: { w: 413, h: 531, label: "3.5×4.5 cm (India Govt / Passport)" },
  visa_2x2: { w: 600, h: 600, label: "2×2 inch / 5.1×5.1 cm (US / OCI)" },
  square_35: { w: 413, h: 413, label: "3.5×3.5 cm Square Stamp" },
};

attachDropzone({
  zoneEl,
  inputEl,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      loadedImg = await loadImageFromFile(file);
      workspaceEl.classList.remove("hidden");
      await generatePassportAndSheet();
      showToast("Passport cut & print sheet generated cleanly!");
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

async function generatePassportAndSheet() {
  if (!loadedImg) return;
  const spec = SIZES_300DPI[sizeSelect.value] || SIZES_300DPI.india_35x45;
  const singleCanvas = renderResizedCanvas(loadedImg, spec.w, spec.h, {
    fitMode: "cover",
    bgColor: bgSelect.value || "#ffffff",
  });
  stampNameAndDate(singleCanvas, nameInput.value, dateInput.value);

  // Crisp subtle framing hairline
  const sctx = singleCanvas.getContext("2d");
  sctx.strokeStyle = "#cbd5e1";
  sctx.lineWidth = 2;
  sctx.strokeRect(1, 1, spec.w - 2, spec.h - 2);

  singleBlob = await canvasToBlobAsync(singleCanvas, "image/jpeg", 0.94);
  if (singleUrl) URL.revokeObjectURL(singleUrl);
  singleUrl = URL.createObjectURL(singleBlob);
  singlePreview.src = singleUrl;
  singleMeta.textContent = `${spec.w}×${spec.h} px (${spec.label}) • ${formatBytes(singleBlob.size)}`;

  // Build printable sheet at 300 DPI
  const mode = sheetSelect.value || "4x6_8";
  const sheetCanvas = document.createElement("canvas");
  let cols = 4;
  let rows = 2;
  if (mode === "4x6_4") {
    sheetCanvas.width = 1800; // 6 in × 300 DPI
    sheetCanvas.height = 1200; // 4 in × 300 DPI
    cols = 4;
    rows = 1;
  } else if (mode === "a4_20") {
    sheetCanvas.width = 2480; // A4 portrait 300 DPI
    sheetCanvas.height = 3508;
    cols = 4;
    rows = 5;
  } else {
    sheetCanvas.width = 1800;
    sheetCanvas.height = 1200;
    cols = 4;
    rows = 2;
  }

  const shctx = sheetCanvas.getContext("2d");
  shctx.fillStyle = "#ffffff";
  shctx.fillRect(0, 0, sheetCanvas.width, sheetCanvas.height);

  const gap = 28;
  const cellW = Math.min(spec.w, Math.floor((sheetCanvas.width - gap * (cols + 1)) / cols));
  const cellH = Math.round(cellW * (spec.h / spec.w));
  const totalGridW = cols * cellW + (cols - 1) * gap;
  const totalGridH = rows * cellH + (rows - 1) * gap;
  const startX = Math.round((sheetCanvas.width - totalGridW) / 2);
  const startY = Math.round((sheetCanvas.height - totalGridH) / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const px = startX + c * (cellW + gap);
      const py = startY + r * (cellH + gap);
      shctx.drawImage(singleCanvas, px, py, cellW, cellH);
      shctx.strokeStyle = "#94a3b8";
      shctx.setLineDash([6, 4]);
      shctx.lineWidth = 1.5;
      shctx.strokeRect(px, py, cellW, cellH);
      shctx.setLineDash([]);
    }
  }

  sheetBlob = await canvasToBlobAsync(sheetCanvas, "image/jpeg", 0.94);
  if (sheetUrl) URL.revokeObjectURL(sheetUrl);
  sheetUrl = URL.createObjectURL(sheetBlob);
  sheetPreview.src = sheetUrl;
  sheetMeta.textContent = `${cols * rows} Copies • ${sheetCanvas.width}×${sheetCanvas.height} px (300 DPI) • ${formatBytes(sheetBlob.size)}`;
}

[sizeSelect, bgSelect, sheetSelect, nameInput, dateInput].forEach((el) => {
  el?.addEventListener("input", () => loadedImg && generatePassportAndSheet());
  el?.addEventListener("change", () => loadedImg && generatePassportAndSheet());
});

dlSingleBtn?.addEventListener("click", () => singleBlob && downloadBlob(singleBlob, "passport-photo-india.jpg"));
dlSheetBtn?.addEventListener("click", () => sheetBlob && downloadBlob(sheetBlob, `passport-sheet-${sheetSelect.value}.jpg`));
