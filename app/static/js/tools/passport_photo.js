import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import {
  canvasToBlobAsync,
  compressCanvasToExactKB,
  loadImageFromFile,
  stampNameAndDate,
} from "./image_core.js";

const tabUpload = document.getElementById("ppTabUpload");
const tabCamera = document.getElementById("ppTabCamera");
const uploadPane = document.getElementById("ppUploadPane");
const cameraPane = document.getElementById("ppCameraPane");

const videoEl = document.getElementById("ppVideo");
const camErrorEl = document.getElementById("ppCamError");
const countdownEl = document.getElementById("ppCountdown");
const snapNowBtn = document.getElementById("ppSnapNowBtn");
const snapTimerBtn = document.getElementById("ppSnapTimerBtn");
const switchCamBtn = document.getElementById("ppSwitchCamBtn");
const mirrorCamCheck = document.getElementById("ppMirrorCam");

const zoneEl = document.getElementById("dropZone");
const inputEl = document.getElementById("fileInput");
const workspaceEl = document.getElementById("toolWorkspace");

const sizeSelect = document.getElementById("passportSizePreset");
const qualitySelect = document.getElementById("ppQualityMode");
const bgModeSelect = document.getElementById("ppBgMode");
const sheetSelect = document.getElementById("sheetLayout");
const nameInput = document.getElementById("stampName");
const dateInput = document.getElementById("stampDate");

const faceBadge = document.getElementById("ppFaceBadge");
const autoCenterBtn = document.getElementById("ppAutoCenterBtn");
const zoomSlider = document.getElementById("ppZoom");
const panXSlider = document.getElementById("ppPanX");
const panYSlider = document.getElementById("ppPanY");
const lightSlider = document.getElementById("ppLightPolish");
const bgTolWrap = document.getElementById("ppBgTolWrap");
const bgTolSlider = document.getElementById("ppBgTol");

const zoomVal = document.getElementById("ppZoomVal");
const panXVal = document.getElementById("ppPanXVal");
const panYVal = document.getElementById("ppPanYVal");
const lightVal = document.getElementById("ppLightVal");
const bgTolVal = document.getElementById("ppBgTolVal");

const singlePreview = document.getElementById("singlePreview");
const sheetPreview = document.getElementById("sheetPreview");
const singleMeta = document.getElementById("singleMeta");
const sheetMeta = document.getElementById("sheetMeta");

const dlSingleJpgBtn = document.getElementById("downloadSingleBtn");
const dlSinglePngBtn = document.getElementById("downloadSinglePngBtn");
const dlSinglePdfBtn = document.getElementById("downloadSinglePdfBtn");
const dlSheetJpgBtn = document.getElementById("downloadSheetBtn");
const dlSheetPdfBtn = document.getElementById("downloadSheetPdfBtn");

let loadedImg = null;
let detectedFace = null; // normalized { cx, cy, w, h, method }
let singleCanvasCache = null;
let sheetCanvasCache = null;
let singleJpgBlob = null;
let sheetJpgBlob = null;
let singleUrl = null;
let sheetUrl = null;

let camStream = null;
let facingMode = "user";
let timerBusy = false;

const SIZES_300DPI = {
  india_35x45: { w: 413, h: 531, mmW: 35, mmH: 45, label: "3.5×4.5 cm (India Govt / Passport)" },
  visa_2x2: { w: 600, h: 600, mmW: 50.8, mmH: 50.8, label: "2×2 inch / 5.1×5.1 cm (Visa / OCI)" },
  square_35: { w: 413, h: 413, mmW: 35, mmH: 35, label: "3.5×3.5 cm Square Stamp" },
  portal_200x230: { w: 200, h: 230, mmW: 35, mmH: 40.25, label: "200×230 px (Online Portal)" },
};

/* ---------- 1. Mode Switcher (Upload vs Live Camera) ---------- */
function setInputMode(mode) {
  const isCam = mode === "camera";
  uploadPane.classList.toggle("hidden", isCam);
  cameraPane.classList.toggle("hidden", !isCam);

  if (isCam) {
    tabCamera.className = "flex-1 rounded-xl bg-indigo-600 text-white py-2.5 px-3 shadow-sm transition";
    tabUpload.className = "flex-1 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-900 py-2.5 px-3 transition";
    startCamera();
  } else {
    tabUpload.className = "flex-1 rounded-xl bg-indigo-600 text-white py-2.5 px-3 shadow-sm transition";
    tabCamera.className = "flex-1 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-900 py-2.5 px-3 transition";
    stopCamera();
  }
}

tabUpload?.addEventListener("click", () => setInputMode("upload"));
tabCamera?.addEventListener("click", () => setInputMode("camera"));

async function startCamera() {
  stopCamera();
  camErrorEl?.classList.add("hidden");
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    if (camErrorEl) {
      camErrorEl.textContent = "Camera API is unavailable on this browser or non-HTTPS host. Use Upload Photo or run on localhost / HTTPS.";
      camErrorEl.classList.remove("hidden");
    }
    return;
  }

  try {
    camStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode, width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false,
    });
    if (videoEl) {
      videoEl.srcObject = camStream;
      syncMirrorClass();
    }
  } catch (err) {
    if (camErrorEl) {
      camErrorEl.textContent = `Camera permission denied or unavailable (${err.message}). Allow camera permission in browser address bar or switch to Upload Photo.`;
      camErrorEl.classList.remove("hidden");
    }
  }
}

function stopCamera() {
  if (camStream) {
    camStream.getTracks().forEach((t) => t.stop());
    camStream = null;
  }
  if (videoEl) {
    videoEl.srcObject = null;
  }
}

function syncMirrorClass() {
  if (!videoEl || !mirrorCamCheck) return;
  videoEl.classList.toggle("scale-x-[-1]", mirrorCamCheck.checked && facingMode === "user");
}

mirrorCamCheck?.addEventListener("change", syncMirrorClass);

switchCamBtn?.addEventListener("click", () => {
  facingMode = facingMode === "user" ? "environment" : "user";
  startCamera();
});

async function captureVideoFrame() {
  if (!videoEl || !videoEl.videoWidth || !videoEl.videoHeight) {
    showToast("Camera is not ready yet.", true);
    return;
  }
  const snapCanvas = document.createElement("canvas");
  snapCanvas.width = videoEl.videoWidth;
  snapCanvas.height = videoEl.videoHeight;
  const ctx = snapCanvas.getContext("2d");

  // Save un-mirrored natural studio orientation so clothes/background look authentic
  ctx.drawImage(videoEl, 0, 0, snapCanvas.width, snapCanvas.height);

  const img = await canvasToImage(snapCanvas);
  stopCamera();
  await handleNewSourceImage(img, "Live photo captured!");
}

snapNowBtn?.addEventListener("click", captureVideoFrame);

snapTimerBtn?.addEventListener("click", async () => {
  if (timerBusy) return;
  timerBusy = true;
  if (countdownEl) {
    countdownEl.classList.remove("hidden");
    for (const n of [3, 2, 1]) {
      countdownEl.textContent = String(n);
      await new Promise((r) => setTimeout(r, 850));
    }
    countdownEl.classList.add("hidden");
  }
  timerBusy = false;
  await captureVideoFrame();
});

window.addEventListener("beforeunload", stopCamera);

function canvasToImage(canvas) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode captured photo."));
    img.src = canvas.toDataURL("image/png");
  });
}

/* ---------- 2. Upload Dropzone ---------- */
attachDropzone({
  zoneEl,
  inputEl,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  multiple: false,
  onFiles: async ([file]) => {
    try {
      const img = await loadImageFromFile(file);
      await handleNewSourceImage(img, "Photo auto-framed to passport size!");
    } catch (err) {
      showToast(err.message, true);
    }
  },
});

async function handleNewSourceImage(img, toastMsg) {
  loadedImg = img;
  workspaceEl.classList.remove("hidden");
  detectedFace = await detectBestFaceRegion(img);
  applyAutoFramingFromFace(detectedFace);
  await generatePassportAndSheet();
  showToast(toastMsg);
  workspaceEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

/* ---------- 3. Face Detection & Smart Passport Auto-Framing ---------- */
async function detectBestFaceRegion(img) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;

  // Prepare small canvas (max 480px) for fast detection
  const scale = Math.min(1, 480 / Math.max(iw, ih));
  const dw = Math.max(40, Math.round(iw * scale));
  const dh = Math.max(40, Math.round(ih * scale));
  const tmp = document.createElement("canvas");
  tmp.width = dw;
  tmp.height = dh;
  const ctx = tmp.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, dw, dh);

  // Strategy A: Native hardware FaceDetector API (Chrome / Edge / Android)
  if ("FaceDetector" in window) {
    try {
      const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 4 });
      const faces = await detector.detect(tmp);
      if (faces && faces.length > 0) {
        // Pick largest face
        faces.sort((a, b) => b.boundingBox.width * b.boundingBox.height - a.boundingBox.width * a.boundingBox.height);
        const bb = faces[0].boundingBox;
        return {
          cx: (bb.x + bb.width / 2) / dw,
          cy: (bb.y + bb.height / 2) / dh,
          w: bb.width / dw,
          h: bb.height / dh,
          method: "Face AI Auto-Detected",
        };
      }
    } catch (_) {
      // Fallback smoothly below
    }
  }

  // Strategy B: Universal Skin-Tone Portrait Head Centroid Heuristic (Upper 70%)
  const imgData = ctx.getImageData(0, 0, dw, dh).data;
  const scanH = Math.round(dh * 0.72);
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  let minY = scanH;
  let maxY = 0;
  let minX = dw;
  let maxX = 0;

  for (let y = Math.round(dh * 0.04); y < scanH; y++) {
    for (let x = Math.round(dw * 0.12); x < Math.round(dw * 0.88); x++) {
      const idx = (y * dw + x) * 4;
      const r = imgData[idx];
      const g = imgData[idx + 1];
      const b = imgData[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const isSkin =
        r > 85 &&
        g > 35 &&
        b > 18 &&
        maxC - minC > 14 &&
        Math.abs(r - g) > 12 &&
        r > g &&
        r > b;
      if (isSkin) {
        sumX += x;
        sumY += y;
        count += 1;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }

  if (count > dw * dh * 0.015) {
    const cx = sumX / count / dw;
    const cy = sumY / count / dh;
    const estH = Math.max(0.18, Math.min(0.65, (maxY - minY) / dh));
    const estW = Math.max(0.14, Math.min(0.6, (maxX - minX) / dw));
    return { cx, cy, w: estW, h: estH, method: "Portrait Auto-Centered" };
  }

  return { cx: 0.5, cy: 0.36, w: 0.35, h: 0.35, method: "Upper-Third Framed" };
}

function applyAutoFramingFromFace(face) {
  if (!loadedImg || !face) return;
  const spec = SIZES_300DPI[sizeSelect.value] || SIZES_300DPI.india_35x45;
  const iw = loadedImg.naturalWidth || loadedImg.width;
  const ih = loadedImg.naturalHeight || loadedImg.height;

  // Base cover scale
  const baseScale = Math.max(spec.w / iw, spec.h / ih);
  const facePxHAtBase = face.h * ih * baseScale;

  // Ideal ICAO / India Passport face box height is ~50% of passport height (leaves hair + shoulders)
  const desiredFacePxH = spec.h * 0.50;
  let idealZoom = desiredFacePxH / Math.max(30, facePxHAtBase);
  idealZoom = Math.max(1.0, Math.min(2.35, Number(idealZoom.toFixed(2))));

  // Offset so face center lands around y = 43% of passport height (ideal head room & shoulders)
  const panX = Math.max(-45, Math.min(45, Math.round((0.5 - face.cx) * 100)));
  const panY = Math.max(-45, Math.min(45, Math.round((0.43 - face.cy) * 100)));

  if (zoomSlider) zoomSlider.value = String(idealZoom);
  if (panXSlider) panXSlider.value = String(panX);
  if (panYSlider) panYSlider.value = String(panY);
  if (faceBadge) faceBadge.textContent = face.method || "Auto-Framed";
  syncSliderLabels();
}

function syncSliderLabels() {
  if (zoomVal && zoomSlider) zoomVal.textContent = `${Number(zoomSlider.value).toFixed(2)}×`;
  if (panXVal && panXSlider) panXVal.textContent = `${panXSlider.value}%`;
  if (panYVal && panYSlider) panYVal.textContent = `${panYSlider.value}%`;
  if (lightVal && lightSlider) lightVal.textContent = `+${lightSlider.value}%`;
  if (bgTolVal && bgTolSlider) bgTolVal.textContent = bgTolSlider.value;
}

autoCenterBtn?.addEventListener("click", async () => {
  if (!loadedImg) return;
  detectedFace = await detectBestFaceRegion(loadedImg);
  applyAutoFramingFromFace(detectedFace);
  await generatePassportAndSheet();
  showToast("Face centered to Passport framing!");
});

/* ---------- 4. Studio Background Cleanup & Lighting Polish ---------- */
function applyStudioBackgroundClean(canvas, targetHex, tolerance) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Parse hex color
  const cleanHex = targetHex.replace("#", "");
  const tr = parseInt(cleanHex.slice(0, 2), 16);
  const tg = parseInt(cleanHex.slice(2, 4), 16);
  const tb = parseInt(cleanHex.slice(4, 6), 16);

  // Sample average outer border backdrop color (top-left, top-right, top-center corners)
  const samplePoints = [
    [2, 2], [w - 3, 2], [2, Math.round(h * 0.2)], [w - 3, Math.round(h * 0.2)],
    [Math.round(w * 0.15), 2], [Math.round(w * 0.85), 2],
  ];
  let sr = 0, sg = 0, sb = 0;
  for (const [sx, sy] of samplePoints) {
    const i = (sy * w + sx) * 4;
    sr += d[i];
    sg += d[i + 1];
    sb += d[i + 2];
  }
  sr /= samplePoints.length;
  sg /= samplePoints.length;
  sb /= samplePoints.length;

  // Protected center head/torso mask so authentic face pixels are NEVER touched
  const protCx = w * 0.5;
  const protCy = h * 0.44;
  const protRx = w * 0.24;
  const protRy = h * 0.28;

  const isProtected = (x, y) => {
    const nx = (x - protCx) / protRx;
    const ny = (y - protCy) / protRy;
    if (nx * nx + ny * ny <= 1.0) return true;
    // Also protect lower center torso/shoulders
    if (y > h * 0.68 && Math.abs(x - protCx) < w * 0.34) return true;
    return false;
  };

  const maxDistSq = Math.pow(tolerance * 2.25, 2);
  const visited = new Uint8Array(w * h);
  const bgMask = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isProtected(x, y)) return;
    const p = idx * 4;
    const dr = d[p] - sr;
    const dg = d[p + 1] - sg;
    const db = d[p + 2] - sb;
    if (dr * dr + dg * dg + db * db <= maxDistSq) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  // Seed top, left, right borders
  for (let x = 0; x < w; x++) tryEnqueue(x, 0);
  for (let y = 0; y < Math.round(h * 0.85); y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0) tryEnqueue(cx - 1, cy);
    if (cx < w - 1) tryEnqueue(cx + 1, cy);
    if (cy > 0) tryEnqueue(cx, cy - 1);
    if (cy < h - 1) tryEnqueue(cx, cy + 1);
  }

  // Replace flood-filled background + soft 1px feather around edges
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const p = idx * 4;
      if (bgMask[idx]) {
        d[p] = tr;
        d[p + 1] = tg;
        d[p + 2] = tb;
      } else {
        // Check 4-neighbors for edge feathering
        let bgNeighbors = 0;
        if (x > 0 && bgMask[idx - 1]) bgNeighbors++;
        if (x < w - 1 && bgMask[idx + 1]) bgNeighbors++;
        if (y > 0 && bgMask[idx - w]) bgNeighbors++;
        if (y < h - 1 && bgMask[idx + w]) bgNeighbors++;
        if (bgNeighbors > 0) {
          const alpha = bgNeighbors * 0.16;
          d[p] = Math.round(d[p] * (1 - alpha) + tr * alpha);
          d[p + 1] = Math.round(d[p + 1] * (1 - alpha) + tg * alpha);
          d[p + 2] = Math.round(d[p + 2] * (1 - alpha) + tb * alpha);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

/* ---------- 5. Render Single Passport & Print Sheet ---------- */
async function generatePassportAndSheet() {
  if (!loadedImg) return;
  syncSliderLabels();

  const bgMode = bgModeSelect?.value || "keep";
  if (bgTolWrap) {
    bgTolWrap.classList.toggle("hidden", bgMode === "keep");
  }

  const spec = SIZES_300DPI[sizeSelect.value] || SIZES_300DPI.india_35x45;
  const zoom = parseFloat(zoomSlider?.value || "1");
  const panX = parseFloat(panXSlider?.value || "0") / 100;
  const panY = parseFloat(panYSlider?.value || "0") / 100;
  const lightBoost = parseFloat(lightSlider?.value || "0");

  const singleCanvas = document.createElement("canvas");
  singleCanvas.width = spec.w;
  singleCanvas.height = spec.h;
  const sctx = singleCanvas.getContext("2d");

  const bgColor = bgMode === "clean_blue" ? "#eff6ff" : "#ffffff";
  sctx.fillStyle = bgColor;
  sctx.fillRect(0, 0, spec.w, spec.h);

  const sw = loadedImg.naturalWidth || loadedImg.width;
  const sh = loadedImg.naturalHeight || loadedImg.height;
  const baseScale = Math.max(spec.w / sw, spec.h / sh);
  const finalScale = baseScale * zoom;

  const dw = sw * finalScale;
  const dh = sh * finalScale;
  const dx = (spec.w - dw) / 2 + panX * dw * 0.55;
  const dy = (spec.h - dh) / 2 + panY * dh * 0.55;

  if (lightBoost > 0) {
    const bright = 100 + Math.round(lightBoost * 0.65);
    const contrast = 100 + Math.round(lightBoost * 0.45);
    sctx.filter = `brightness(${bright}%) contrast(${contrast}%)`;
  }
  sctx.drawImage(loadedImg, dx, dy, dw, dh);
  sctx.filter = "none";

  if (bgMode !== "keep") {
    applyStudioBackgroundClean(singleCanvas, bgColor, parseInt(bgTolSlider?.value || "36", 10));
  }

  stampNameAndDate(singleCanvas, nameInput.value, dateInput.value);

  // Crisp hairline framing
  sctx.strokeStyle = "#cbd5e1";
  sctx.lineWidth = 2;
  sctx.strokeRect(1, 1, spec.w - 2, spec.h - 2);
  singleCanvasCache = singleCanvas;

  // Compress single photo according to chosen quality/KB mode
  const qMode = qualitySelect?.value || "print_300";
  if (qMode.startsWith("kb_")) {
    const targetKb = parseInt(qMode.replace("kb_", ""), 10);
    const compressed = await compressCanvasToExactKB(singleCanvas, targetKb, {
      mimeType: "image/jpeg",
      allowDownscale: false,
    });
    singleJpgBlob = compressed.blob;
  } else {
    singleJpgBlob = await canvasToBlobAsync(singleCanvas, "image/jpeg", 0.94);
  }

  if (singleUrl) URL.revokeObjectURL(singleUrl);
  singleUrl = URL.createObjectURL(singleJpgBlob);
  singlePreview.src = singleUrl;
  singleMeta.textContent = `${spec.w}×${spec.h} px (${spec.label}) • ${formatBytes(singleJpgBlob.size)}`;

  // Build printable studio sheet at 300 DPI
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
  sheetCanvasCache = sheetCanvas;

  sheetJpgBlob = await canvasToBlobAsync(sheetCanvas, "image/jpeg", 0.94);
  if (sheetUrl) URL.revokeObjectURL(sheetUrl);
  sheetUrl = URL.createObjectURL(sheetJpgBlob);
  sheetPreview.src = sheetUrl;
  sheetMeta.textContent = `${cols * rows} Copies • ${sheetCanvas.width}×${sheetCanvas.height} px (300 DPI) • ${formatBytes(sheetJpgBlob.size)}`;
}

/* ---------- 6. Event Listeners ---------- */
[sizeSelect, qualitySelect, bgModeSelect, sheetSelect, nameInput, dateInput, zoomSlider, panXSlider, panYSlider, lightSlider, bgTolSlider].forEach((el) => {
  el?.addEventListener("input", () => loadedImg && generatePassportAndSheet());
  el?.addEventListener("change", () => loadedImg && generatePassportAndSheet());
});

/* ---------- 7. Exports: JPG, PNG & Print-Ready PDF ---------- */
dlSingleJpgBtn?.addEventListener("click", () => {
  if (singleJpgBlob) downloadBlob(singleJpgBlob, "passport-photo-india.jpg");
});

dlSinglePngBtn?.addEventListener("click", async () => {
  if (!singleCanvasCache) return;
  const pngBlob = await canvasToBlobAsync(singleCanvasCache, "image/png", 1.0);
  downloadBlob(pngBlob, "passport-photo-india.png");
});

dlSinglePdfBtn?.addEventListener("click", () => {
  if (!singleCanvasCache || !window.jspdf) {
    showToast("PDF engine still loading, please retry in a moment.", true);
    return;
  }
  const spec = SIZES_300DPI[sizeSelect.value] || SIZES_300DPI.india_35x45;
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({
    orientation: spec.mmW > spec.mmH ? "landscape" : "portrait",
    unit: "mm",
    format: [spec.mmW, spec.mmH],
  });
  const dataUrl = singleCanvasCache.toDataURL("image/jpeg", 0.96);
  pdf.addImage(dataUrl, "JPEG", 0, 0, spec.mmW, spec.mmH);
  pdf.save("passport-photo-india.pdf");
  showToast("Passport Photo PDF downloaded!");
});

dlSheetJpgBtn?.addEventListener("click", () => {
  if (sheetJpgBlob) downloadBlob(sheetJpgBlob, `passport-sheet-${sheetSelect.value}.jpg`);
});

dlSheetPdfBtn?.addEventListener("click", () => {
  if (!sheetCanvasCache || !window.jspdf) {
    showToast("PDF engine still loading, please retry in a moment.", true);
    return;
  }
  const { jsPDF } = window.jspdf;
  const isA4 = sheetSelect.value === "a4_20";
  const pdfW = isA4 ? 210 : 152.4; // A4 mm or 6 in (4x6 landscape)
  const pdfH = isA4 ? 297 : 101.6; // A4 mm or 4 in
  const pdf = new jsPDF({
    orientation: isA4 ? "portrait" : "landscape",
    unit: "mm",
    format: isA4 ? "a4" : [pdfW, pdfH],
  });
  const dataUrl = sheetCanvasCache.toDataURL("image/jpeg", 0.95);
  pdf.addImage(dataUrl, "JPEG", 0, 0, pdfW, pdfH);
  pdf.save(`passport-sheet-${sheetSelect.value}.pdf`);
  showToast("Print-Ready Passport Sheet PDF downloaded!");
});
