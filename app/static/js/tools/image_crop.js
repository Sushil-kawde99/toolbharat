import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { canvasToBlobAsync, loadImageFromFile } from "./image_core.js";

const zoneEl = document.getElementById("dropZone");
const inputEl = document.getElementById("fileInput");
const workspaceEl = document.getElementById("toolWorkspace");
const canvas = document.getElementById("cropCanvas");
const ctx = canvas.getContext("2d");
const metaOut = document.getElementById("cropMeta");
const ratioSelect = document.getElementById("cropAspect");
const formatSelect = document.getElementById("outputFormat");
const downloadBtn = document.getElementById("downloadBtn");

let loadedImg = null;
let loadedFile = null;
let rotation = 0; // degrees 0, 90, 180, 270
let flipH = false;
let flipV = false;
let workingCanvas = document.createElement("canvas");

// Normalized crop rect [0..1] in transformed image coordinates
let crop = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
let dragging = null;
let dragStart = null;

function rebuildWorkingCanvas() {
  if (!loadedImg) return;
  const sw = loadedImg.naturalWidth;
  const sh = loadedImg.naturalHeight;
  const swapped = rotation === 90 || rotation === 270;
  workingCanvas.width = swapped ? sh : sw;
  workingCanvas.height = swapped ? sw : sh;

  const wctx = workingCanvas.getContext("2d");
  wctx.save();
  wctx.translate(workingCanvas.width / 2, workingCanvas.height / 2);
  wctx.rotate((rotation * Math.PI) / 180);
  wctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
  wctx.drawImage(loadedImg, -sw / 2, -sh / 2);
  wctx.restore();

  enforceAspectRatio();
  drawInteractivePreview();
}

function enforceAspectRatio() {
  const val = ratioSelect.value;
  if (val === "free" || !workingCanvas.width) return;
  const [rw, rh] = val.split(":").map(Number);
  const desiredPixelRatio = rw / rh;
  const imgRatio = workingCanvas.width / workingCanvas.height;

  // Adjust normalized height to honor desired pixel ratio centered around crop
  let targetNormW = crop.w;
  let targetNormH = (targetNormW * imgRatio) / desiredPixelRatio;
  if (targetNormH > 0.95) {
    targetNormH = 0.9;
    targetNormW = (targetNormH * desiredPixelRatio) / imgRatio;
  }
  crop.w = Math.min(1, Math.max(0.1, targetNormW));
  crop.h = Math.min(1, Math.max(0.1, targetNormH));
  crop.x = Math.max(0, Math.min(1 - crop.w, crop.x));
  crop.y = Math.max(0, Math.min(1 - crop.h, crop.y));
}

function drawInteractivePreview() {
  if (!workingCanvas.width) return;
  const maxDim = 680;
  const scale = Math.min(1, maxDim / Math.max(workingCanvas.width, workingCanvas.height));
  canvas.width = Math.round(workingCanvas.width * scale);
  canvas.height = Math.round(workingCanvas.height * scale);

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(workingCanvas, 0, 0, canvas.width, canvas.height);

  // Darken outer region
  const cx = crop.x * canvas.width;
  const cy = crop.y * canvas.height;
  const cw = crop.w * canvas.width;
  const ch = crop.h * canvas.height;

  ctx.fillStyle = "rgba(15, 23, 42, 0.58)";
  ctx.fillRect(0, 0, canvas.width, cy);
  ctx.fillRect(0, cy + ch, canvas.width, canvas.height - (cy + ch));
  ctx.fillRect(0, cy, cx, ch);
  ctx.fillRect(cx + cw, cy, canvas.width - (cx + cw), ch);

  // Crop frame + rule of thirds
  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 2.5;
  ctx.strokeRect(cx, cy, cw, ch);

  const outPxW = Math.max(1, Math.round(crop.w * workingCanvas.width));
  const outPxH = Math.max(1, Math.round(crop.h * workingCanvas.height));
  metaOut.textContent = `Selection: ${outPxW} × ${outPxH} px • Rot: ${rotation}°`;
}

function getCanvasPointer(ev) {
  const rect = canvas.getBoundingClientRect();
  const pt = ev.touches ? ev.touches[0] : ev;
  return {
    nx: Math.max(0, Math.min(1, (pt.clientX - rect.left) / rect.width)),
    ny: Math.max(0, Math.min(1, (pt.clientY - rect.top) / rect.height)),
  };
}

canvas?.addEventListener("pointerdown", (ev) => {
  if (!workingCanvas.width) return;
  canvas.setPointerCapture(ev.pointerId);
  const { nx, ny } = getCanvasPointer(ev);
  const inside = nx >= crop.x && nx <= crop.x + crop.w && ny >= crop.y && ny <= crop.y + crop.h;
  dragging = inside ? "move" : "new";
  dragStart = { nx, ny, origCrop: { ...crop } };
});

canvas?.addEventListener("pointermove", (ev) => {
  if (!dragging || !dragStart) return;
  const { nx, ny } = getCanvasPointer(ev);
  if (dragging === "move") {
    const dx = nx - dragStart.nx;
    const dy = ny - dragStart.ny;
    crop.x = Math.max(0, Math.min(1 - crop.w, dragStart.origCrop.x + dx));
    crop.y = Math.max(0, Math.min(1 - crop.h, dragStart.origCrop.y + dy));
  } else {
    crop.x = Math.min(dragStart.nx, nx);
    crop.y = Math.min(dragStart.ny, ny);
    crop.w = Math.max(0.08, Math.abs(nx - dragStart.nx));
    crop.h = Math.max(0.08, Math.abs(ny - dragStart.ny));
    enforceAspectRatio();
  }
  drawInteractivePreview();
});

canvas?.addEventListener("pointerup", () => {
  dragging = null;
  dragStart = null;
});

document.getElementById("rotLeftBtn")?.addEventListener("click", () => {
  rotation = (rotation + 270) % 360;
  rebuildWorkingCanvas();
});

document.getElementById("rotRightBtn")?.addEventListener("click", () => {
  rotation = (rotation + 90) % 360;
  rebuildWorkingCanvas();
});

document.getElementById("flipHBtn")?.addEventListener("click", () => {
  flipH = !flipH;
  rebuildWorkingCanvas();
});

document.getElementById("flipVBtn")?.addEventListener("click", () => {
  flipV = !flipV;
  rebuildWorkingCanvas();
});

document.getElementById("resetCropBtn")?.addEventListener("click", () => {
  rotation = 0;
  flipH = false;
  flipV = false;
  crop = { x: 0, y: 0, w: 1, h: 1 };
  ratioSelect.value = "free";
  rebuildWorkingCanvas();
});

ratioSelect?.addEventListener("change", () => {
  enforceAspectRatio();
  drawInteractivePreview();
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
      rotation = 0;
      flipH = false;
      flipV = false;
      crop = { x: 0.05, y: 0.05, w: 0.9, h: 0.9 };
      workspaceEl.classList.remove("hidden");
      rebuildWorkingCanvas();
      showToast("Drag on the image to adjust crop box.");
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

downloadBtn?.addEventListener("click", async () => {
  if (!loadedFile || !workingCanvas.width) return;
  const sx = Math.round(crop.x * workingCanvas.width);
  const sy = Math.round(crop.y * workingCanvas.height);
  const sw = Math.max(1, Math.round(crop.w * workingCanvas.width));
  const sh = Math.max(1, Math.round(crop.h * workingCanvas.height));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = sw;
  outCanvas.height = sh;
  const octx = outCanvas.getContext("2d");
  const mime = formatSelect.value || "image/jpeg";
  if (mime === "image/jpeg") {
    octx.fillStyle = "#ffffff";
    octx.fillRect(0, 0, sw, sh);
  }
  octx.drawImage(workingCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

  const blob = await canvasToBlobAsync(outCanvas, mime, 0.94);
  const ext = mime === "image/png" ? "png" : mime === "image/webp" ? "webp" : "jpg";
  const baseName = loadedFile.name.replace(/\.[^.]+$/, "");
  downloadBlob(blob, `${baseName}-cropped.${ext}`);
  showToast(`Saved ${sw}×${sh} px (${formatBytes(blob.size)})!`);
});
