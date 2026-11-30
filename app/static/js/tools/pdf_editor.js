import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { cleanSignatureBackground } from "./image_core.js";
import { ensurePdfJsWorker, openPdfJsDocument, readFileAsUint8Array } from "./pdf_core.js";

/**
 * Interactive Overlay PDF Editor (Client-Side via pdf.js + pdf-lib)
 * Supports Text, Highlight, Underline, Strikethrough, Whiteout, Shapes, Freehand, Images & 3-mode Signatures.
 */

let origPdfBytes = null;
let origFileName = "document.pdf";
let pdfJsDoc = null;

// Virtual page list: { id, origIndex (0-based), rotDeg (0/90/180/270) }
let docPages = [];
let activePageIdx = 0;
let zoomScale = 1.25;
let currentTool = "select"; // select|text|whiteout|highlight|underline|strike|rect|circle|draw
let itemSeq = 1;
let pageSeq = 1;

// Annotations map: pageId -> Array<AnnotItem> (normalized 0..1 relative to rendered display canvas)
let annotsByPage = {};
let selectedId = null;

const undoStack = [];
const redoStack = [];

// DOM refs
const workspace = document.getElementById("edWorkspace");
const thumbsEl = document.getElementById("edThumbs");
const pdfCanvas = document.getElementById("edPdfCanvas");
const overlayCanvas = document.getElementById("edOverlayCanvas");
const stageEl = document.getElementById("edStage");
const pageStatus = document.getElementById("edPageStatus");
const zoomLabel = document.getElementById("edZoomLabel");

const textPropsBar = document.getElementById("edTextPropsBar");
const selTextInput = document.getElementById("edSelTextInput");
const selFontSize = document.getElementById("edSelFontSize");
const selBoldBtn = document.getElementById("edSelBoldBtn");
const activeColorInput = document.getElementById("edActiveColor");
const strokeWidthInput = document.getElementById("edStrokeWidth");
const deleteSelBtn = document.getElementById("edDeleteSelBtn");

const undoBtn = document.getElementById("edUndoBtn");
const redoBtn = document.getElementById("edRedoBtn");
const downloadBtn = document.getElementById("edDownloadBtn");

// Modals / Inputs
const addImageInput = document.getElementById("edAddImageInput");
const sigModal = document.getElementById("edSigModal");
const sigPad = document.getElementById("edSigPad");
const sigTypeInput = document.getElementById("edSigTypeInput");
const sigUploadInput = document.getElementById("edSigUploadInput");

function cloneState() {
  return JSON.stringify({ docPages, annotsByPage, activePageIdx });
}

function pushUndoSnapshot() {
  undoStack.push(cloneState());
  if (undoStack.length > 40) undoStack.shift();
  redoStack.length = 0;
  syncUndoRedoButtons();
}

function syncUndoRedoButtons() {
  if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  if (redoBtn) redoBtn.disabled = redoStack.length === 0;
}

function getActivePage() {
  return docPages[activePageIdx] || null;
}

function getActiveAnnots() {
  const pg = getActivePage();
  if (!pg) return [];
  if (!annotsByPage[pg.id]) annotsByPage[pg.id] = [];
  return annotsByPage[pg.id];
}

function setActiveTool(tool) {
  currentTool = tool;
  document.querySelectorAll(".ed-tool-btn").forEach((btn) => {
    const active = btn.dataset.tool === tool;
    btn.classList.toggle("bg-indigo-600", active);
    btn.classList.toggle("text-white", active);
    btn.classList.toggle("border-indigo-600", active);
  });
  if (overlayCanvas) {
    overlayCanvas.style.cursor = tool === "select" ? "default" : "crosshair";
  }
}

document.querySelectorAll(".ed-tool-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const t = btn.dataset.tool;
    if (t === "image") {
      addImageInput?.click();
      return;
    }
    if (t === "signature") {
      openSignatureModal();
      return;
    }
    setActiveTool(t);
  });
});

function syncSelectedPropsBar() {
  const item = getActiveAnnots().find((a) => a.id === selectedId) || null;
  if (deleteSelBtn) deleteSelBtn.disabled = !item;
  if (item && item.type === "text") {
    textPropsBar?.classList.remove("hidden");
    if (selTextInput) selTextInput.value = item.text || "";
    if (selFontSize) selFontSize.value = String(item.fontSize || 16);
    if (selBoldBtn) selBoldBtn.classList.toggle("bg-indigo-600", Boolean(item.bold));
    if (selBoldBtn) selBoldBtn.classList.toggle("text-white", Boolean(item.bold));
  } else {
    textPropsBar?.classList.add("hidden");
  }
}

selTextInput?.addEventListener("input", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item && item.type === "text") {
    item.text = selTextInput.value;
    drawOverlay();
  }
});

selFontSize?.addEventListener("change", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item && item.type === "text") {
    pushUndoSnapshot();
    item.fontSize = Math.max(8, Math.min(72, parseInt(selFontSize.value, 10) || 16));
    drawOverlay();
  }
});

selBoldBtn?.addEventListener("click", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item && item.type === "text") {
    pushUndoSnapshot();
    item.bold = !item.bold;
    syncSelectedPropsBar();
    drawOverlay();
  }
});

activeColorInput?.addEventListener("input", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item && item.type !== "whiteout" && item.type !== "image") {
    item.color = activeColorInput.value;
    drawOverlay();
  }
});

deleteSelBtn?.addEventListener("click", () => {
  if (!selectedId) return;
  const list = getActiveAnnots();
  const idx = list.findIndex((a) => a.id === selectedId);
  if (idx >= 0) {
    pushUndoSnapshot();
    list.splice(idx, 1);
    selectedId = null;
    syncSelectedPropsBar();
    drawOverlay();
  }
});

// Undo / Redo
undoBtn?.addEventListener("click", () => {
  if (!undoStack.length) return;
  redoStack.push(cloneState());
  const snap = JSON.parse(undoStack.pop());
  docPages = snap.docPages;
  annotsByPage = snap.annotsByPage;
  activePageIdx = Math.min(snap.activePageIdx, Math.max(0, docPages.length - 1));
  selectedId = null;
  syncUndoRedoButtons();
  renderThumbnails();
  renderCurrentPage();
});

redoBtn?.addEventListener("click", () => {
  if (!redoStack.length) return;
  undoStack.push(cloneState());
  const snap = JSON.parse(redoStack.pop());
  docPages = snap.docPages;
  annotsByPage = snap.annotsByPage;
  activePageIdx = Math.min(snap.activePageIdx, Math.max(0, docPages.length - 1));
  selectedId = null;
  syncUndoRedoButtons();
  renderThumbnails();
  renderCurrentPage();
});

// Zoom controls
document.getElementById("edZoomOut")?.addEventListener("click", () => {
  zoomScale = Math.max(0.6, +(zoomScale - 0.2).toFixed(2));
  renderCurrentPage();
});
document.getElementById("edZoomIn")?.addEventListener("click", () => {
  zoomScale = Math.min(2.2, +(zoomScale + 0.2).toFixed(2));
  renderCurrentPage();
});

// Page management actions
document.getElementById("edRotLeftBtn")?.addEventListener("click", () => {
  const pg = getActivePage();
  if (!pg) return;
  pushUndoSnapshot();
  pg.rotDeg = (pg.rotDeg + 270) % 360;
  renderThumbnails();
  renderCurrentPage();
});

document.getElementById("edRotRightBtn")?.addEventListener("click", () => {
  const pg = getActivePage();
  if (!pg) return;
  pushUndoSnapshot();
  pg.rotDeg = (pg.rotDeg + 90) % 360;
  renderThumbnails();
  renderCurrentPage();
});

document.getElementById("edDupPageBtn")?.addEventListener("click", () => {
  const pg = getActivePage();
  if (!pg) return;
  pushUndoSnapshot();
  const newId = `p-${pageSeq++}`;
  const cloneAnnots = JSON.parse(JSON.stringify(annotsByPage[pg.id] || []));
  cloneAnnots.forEach((a) => { a.id = `it-${itemSeq++}`; });
  annotsByPage[newId] = cloneAnnots;
  docPages.splice(activePageIdx + 1, 0, { id: newId, origIndex: pg.origIndex, rotDeg: pg.rotDeg });
  activePageIdx += 1;
  renderThumbnails();
  renderCurrentPage();
  showToast("Page duplicated.");
});

document.getElementById("edDelPageBtn")?.addEventListener("click", () => {
  if (docPages.length <= 1) {
    showToast("At least 1 page must remain in document.", true);
    return;
  }
  pushUndoSnapshot();
  const removed = docPages.splice(activePageIdx, 1)[0];
  delete annotsByPage[removed.id];
  activePageIdx = Math.min(activePageIdx, docPages.length - 1);
  selectedId = null;
  renderThumbnails();
  renderCurrentPage();
});

document.getElementById("edMoveUpBtn")?.addEventListener("click", () => {
  if (activePageIdx <= 0) return;
  pushUndoSnapshot();
  [docPages[activePageIdx - 1], docPages[activePageIdx]] = [docPages[activePageIdx], docPages[activePageIdx - 1]];
  activePageIdx -= 1;
  renderThumbnails();
  renderCurrentPage();
});

document.getElementById("edMoveDownBtn")?.addEventListener("click", () => {
  if (activePageIdx >= docPages.length - 1) return;
  pushUndoSnapshot();
  [docPages[activePageIdx + 1], docPages[activePageIdx]] = [docPages[activePageIdx], docPages[activePageIdx + 1]];
  activePageIdx += 1;
  renderThumbnails();
  renderCurrentPage();
});

async function renderThumbnails() {
  if (!pdfJsDoc || !thumbsEl) return;
  thumbsEl.innerHTML = "";
  for (let i = 0; i < docPages.length; i += 1) {
    const vpInfo = docPages[i];
    const page = await pdfJsDoc.getPage(vpInfo.origIndex + 1);
    const rot = (page.rotate + vpInfo.rotDeg) % 360;
    const viewport = page.getViewport({ scale: 0.25, rotation: rot });
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(viewport.width));
    c.height = Math.max(1, Math.round(viewport.height));
    const ctx = c.getContext("2d", { alpha: false });
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport }).promise;

    const card = document.createElement("button");
    card.type = "button";
    card.className = `w-full rounded-xl border p-2 text-center transition ${
      i === activePageIdx
        ? "border-indigo-600 bg-indigo-50/70 dark:bg-indigo-950/50 ring-2 ring-indigo-500"
        : "border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-indigo-400"
    }`;
    card.innerHTML = `<div class="text-[11px] font-extrabold mb-1 text-slate-700 dark:text-slate-200">Page ${i + 1}</div>`;
    c.className = "mx-auto max-h-28 max-w-full rounded border border-slate-200 bg-white";
    card.appendChild(c);
    card.addEventListener("click", () => {
      activePageIdx = i;
      selectedId = null;
      syncSelectedPropsBar();
      renderThumbnails();
      renderCurrentPage();
    });
    thumbsEl.appendChild(card);
  }
}

async function renderCurrentPage() {
  const vpInfo = getActivePage();
  if (!pdfJsDoc || !vpInfo) return;
  if (zoomLabel) zoomLabel.textContent = `${Math.round((zoomScale / 1.25) * 100)}%`;
  if (pageStatus) pageStatus.textContent = `Page ${activePageIdx + 1} of ${docPages.length}`;

  const page = await pdfJsDoc.getPage(vpInfo.origIndex + 1);
  const rot = (page.rotate + vpInfo.rotDeg) % 360;
  const viewport = page.getViewport({ scale: zoomScale, rotation: rot });

  const w = Math.max(1, Math.round(viewport.width));
  const h = Math.max(1, Math.round(viewport.height));
  pdfCanvas.width = w;
  pdfCanvas.height = h;
  overlayCanvas.width = w;
  overlayCanvas.height = h;
  if (stageEl) {
    stageEl.style.width = `${w}px`;
    stageEl.style.height = `${h}px`;
  }

  const ctx = pdfCanvas.getContext("2d", { alpha: false });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  await page.render({ canvasContext: ctx, viewport }).promise;
  drawOverlay();
}

const imageCache = new Map();
function getLoadedImg(dataUrl) {
  if (imageCache.has(dataUrl)) return imageCache.get(dataUrl);
  const img = new Image();
  img.onload = () => drawOverlay();
  img.src = dataUrl;
  imageCache.set(dataUrl, img);
  return img;
}

function getBoxPx(item, w, h) {
  return {
    x: item.x * w,
    y: item.y * h,
    w: item.w * w,
    h: item.h * h,
  };
}

function drawOverlay(previewItem = null) {
  const ctx = overlayCanvas.getContext("2d");
  const w = overlayCanvas.width;
  const h = overlayCanvas.height;
  ctx.clearRect(0, 0, w, h);

  const list = previewItem ? [...getActiveAnnots(), previewItem] : getActiveAnnots();
  for (const item of list) {
    ctx.save();
    const box = getBoxPx(item, w, h);
    if (item.type === "whiteout") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.strokeStyle = "#cbd5e1";
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    } else if (item.type === "highlight") {
      ctx.fillStyle = item.color || "#fde047";
      ctx.globalAlpha = 0.38;
      ctx.fillRect(box.x, box.y, box.w, box.h);
    } else if (item.type === "underline" || item.type === "strike") {
      ctx.strokeStyle = item.color || "#dc2626";
      ctx.lineWidth = Math.max(2, (item.strokeWidth || 2) * zoomScale * 0.8);
      const yLine = item.type === "underline" ? box.y + box.h : box.y + box.h / 2;
      ctx.beginPath();
      ctx.moveTo(box.x, yLine);
      ctx.lineTo(box.x + box.w, yLine);
      ctx.stroke();
    } else if (item.type === "rect") {
      ctx.strokeStyle = item.color || "#1d4ed8";
      ctx.lineWidth = (item.strokeWidth || 2) * zoomScale * 0.8;
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    } else if (item.type === "circle") {
      ctx.strokeStyle = item.color || "#1d4ed8";
      ctx.lineWidth = (item.strokeWidth || 2) * zoomScale * 0.8;
      ctx.beginPath();
      ctx.ellipse(box.x + box.w / 2, box.y + box.h / 2, Math.abs(box.w) / 2, Math.abs(box.h) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (item.type === "draw" && item.points?.length > 1) {
      ctx.strokeStyle = item.color || "#0f172a";
      ctx.lineWidth = (item.strokeWidth || 2.5) * zoomScale * 0.8;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();
      ctx.moveTo(item.points[0][0] * w, item.points[0][1] * h);
      for (let k = 1; k < item.points.length; k += 1) {
        ctx.lineTo(item.points[k][0] * w, item.points[k][1] * h);
      }
      ctx.stroke();
    } else if (item.type === "text") {
      const pxSize = Math.max(10, (item.fontSize || 16) * (zoomScale / 1.25));
      ctx.font = `${item.bold ? "bold " : ""}${pxSize}px Helvetica, Arial, sans-serif`;
      ctx.fillStyle = item.color || "#0f172a";
      ctx.textBaseline = "top";
      const textStr = item.text || "Type text";
      const lines = textStr.split("\n");
      let maxTw = 40;
      lines.forEach((ln, li) => {
        maxTw = Math.max(maxTw, ctx.measureText(ln).width);
        ctx.fillText(ln, box.x, box.y + li * pxSize * 1.22);
      });
      item.w = Math.max(0.05, (maxTw + 8) / w);
      item.h = Math.max(0.03, (lines.length * pxSize * 1.25) / h);
    } else if (item.type === "image" && item.dataUrl) {
      const img = getLoadedImg(item.dataUrl);
      if (img.complete) ctx.drawImage(img, box.x, box.y, box.w, box.h);
    }

    if (item.id === selectedId && !previewItem) {
      const sb = getBoxPx(item, w, h);
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = "#4f46e5";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sb.x - 3, sb.y - 3, sb.w + 6, sb.h + 6);
      ctx.setLineDash([]);
      if (item.type !== "draw") {
        ctx.fillStyle = "#4f46e5";
        ctx.fillRect(sb.x + sb.w - 4, sb.y + sb.h - 4, 10, 10);
      }
    }
    ctx.restore();
  }
}

// Pointer interaction on overlayCanvas
let dragMode = null; // "draw" | "box" | "move" | "resize"
let dragStart = null;
let dragOrig = null;
let activeDraft = null;

function pointerNorm(e) {
  const r = overlayCanvas.getBoundingClientRect();
  return {
    nx: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    ny: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)),
    px: e.clientX - r.left,
    py: e.clientY - r.top,
  };
}

function hitTest(nx, ny) {
  const list = getActiveAnnots();
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const it = list[i];
    if (nx >= it.x - 0.015 && nx <= it.x + it.w + 0.025 && ny >= it.y - 0.015 && ny <= it.y + it.h + 0.025) {
      return it;
    }
  }
  return null;
}

overlayCanvas?.addEventListener("pointerdown", (e) => {
  if (!pdfJsDoc) return;
  overlayCanvas.setPointerCapture(e.pointerId);
  const pt = pointerNorm(e);

  if (currentTool === "text") {
    pushUndoSnapshot();
    const newItem = {
      id: `it-${itemSeq++}`,
      type: "text",
      x: pt.nx,
      y: pt.ny,
      w: 0.22,
      h: 0.04,
      text: "Sample Text",
      fontSize: 16,
      bold: false,
      color: activeColorInput?.value || "#0f172a",
    };
    getActiveAnnots().push(newItem);
    selectedId = newItem.id;
    setActiveTool("select");
    syncSelectedPropsBar();
    drawOverlay();
    selTextInput?.focus();
    selTextInput?.select();
    return;
  }

  if (currentTool === "select") {
    const curSel = getActiveAnnots().find((a) => a.id === selectedId);
    if (curSel && curSel.type !== "draw") {
      // Check bottom-right resize handle
      if (
        Math.abs(pt.nx - (curSel.x + curSel.w)) < 0.025 &&
        Math.abs(pt.ny - (curSel.y + curSel.h)) < 0.025
      ) {
        pushUndoSnapshot();
        dragMode = "resize";
        dragStart = pt;
        dragOrig = { ...curSel };
        return;
      }
    }
    const hit = hitTest(pt.nx, pt.ny);
    selectedId = hit ? hit.id : null;
    syncSelectedPropsBar();
    drawOverlay();
    if (hit) {
      pushUndoSnapshot();
      dragMode = "move";
      dragStart = pt;
      dragOrig = JSON.parse(JSON.stringify(hit));
    }
    return;
  }

  if (currentTool === "draw") {
    dragMode = "draw";
    activeDraft = {
      id: `it-${itemSeq++}`,
      type: "draw",
      color: activeColorInput?.value || "#0f172a",
      strokeWidth: parseFloat(strokeWidthInput?.value || "2.5"),
      points: [[pt.nx, pt.ny]],
      x: pt.nx,
      y: pt.ny,
      w: 0.01,
      h: 0.01,
    };
    return;
  }

  // Box-based annotation tools
  dragMode = "box";
  dragStart = pt;
  activeDraft = {
    id: `it-${itemSeq++}`,
    type: currentTool,
    x: pt.nx,
    y: pt.ny,
    w: 0.01,
    h: 0.01,
    color: currentTool === "highlight" ? "#fde047" : activeColorInput?.value || "#1d4ed8",
    strokeWidth: parseFloat(strokeWidthInput?.value || "2.5"),
  };
});

overlayCanvas?.addEventListener("pointermove", (e) => {
  if (!dragMode) return;
  const pt = pointerNorm(e);

  if (dragMode === "move" && dragOrig) {
    const it = getActiveAnnots().find((a) => a.id === selectedId);
    if (!it) return;
    const dx = pt.nx - dragStart.nx;
    const dy = pt.ny - dragStart.ny;
    it.x = Math.max(0, Math.min(1 - it.w, dragOrig.x + dx));
    it.y = Math.max(0, Math.min(1 - it.h, dragOrig.y + dy));
    if (it.type === "draw" && dragOrig.points) {
      it.points = dragOrig.points.map(([px, py]) => [px + dx, py + dy]);
    }
    drawOverlay();
  } else if (dragMode === "resize" && dragOrig) {
    const it = getActiveAnnots().find((a) => a.id === selectedId);
    if (!it) return;
    it.w = Math.max(0.03, dragOrig.w + (pt.nx - dragStart.nx));
    it.h = Math.max(0.02, dragOrig.h + (pt.ny - dragStart.ny));
    drawOverlay();
  } else if (dragMode === "draw" && activeDraft) {
    activeDraft.points.push([pt.nx, pt.ny]);
    const xs = activeDraft.points.map((p) => p[0]);
    const ys = activeDraft.points.map((p) => p[1]);
    activeDraft.x = Math.min(...xs);
    activeDraft.y = Math.min(...ys);
    activeDraft.w = Math.max(0.02, Math.max(...xs) - activeDraft.x);
    activeDraft.h = Math.max(0.02, Math.max(...ys) - activeDraft.y);
    drawOverlay(activeDraft);
  } else if (dragMode === "box" && activeDraft) {
    activeDraft.x = Math.min(dragStart.nx, pt.nx);
    activeDraft.y = Math.min(dragStart.ny, pt.ny);
    activeDraft.w = Math.max(0.02, Math.abs(pt.nx - dragStart.nx));
    activeDraft.h = Math.max(0.015, Math.abs(pt.ny - dragStart.ny));
    drawOverlay(activeDraft);
  }
});

overlayCanvas?.addEventListener("pointerup", () => {
  if (!dragMode) return;
  if ((dragMode === "draw" || dragMode === "box") && activeDraft) {
    pushUndoSnapshot();
    getActiveAnnots().push(activeDraft);
    selectedId = activeDraft.id;
    activeDraft = null;
    if (currentTool !== "draw") setActiveTool("select");
    syncSelectedPropsBar();
    drawOverlay();
  }
  dragMode = null;
  dragStart = null;
  dragOrig = null;
});

// Insert image/logo onto active page
function insertDataUrlImage(dataUrl, natW, natH) {
  if (!pdfJsDoc) {
    showToast("Open a PDF document first.", true);
    return;
  }
  pushUndoSnapshot();
  const aspect = (natH || 100) / Math.max(1, natW || 200);
  const wNorm = 0.25;
  const hNorm = Math.min(0.45, Math.max(0.05, (wNorm * overlayCanvas.width * aspect) / overlayCanvas.height));
  const item = {
    id: `it-${itemSeq++}`,
    type: "image",
    dataUrl,
    x: 0.35,
    y: 0.4,
    w: wNorm,
    h: hNorm,
  };
  getActiveAnnots().push(item);
  selectedId = item.id;
  setActiveTool("select");
  syncSelectedPropsBar();
  drawOverlay();
}

addImageInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => insertDataUrlImage(reader.result, img.naturalWidth, img.naturalHeight);
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// 3-Mode Signature Modal
let sigTab = "draw";
let sigDrawing = false;

function openSignatureModal() {
  if (!pdfJsDoc) {
    showToast("Open a PDF document first.", true);
    return;
  }
  sigModal?.classList.remove("hidden");
  clearSigPad();
}

function clearSigPad() {
  if (!sigPad) return;
  const ctx = sigPad.getContext("2d");
  ctx.clearRect(0, 0, sigPad.width, sigPad.height);
}

document.getElementById("edSigCloseBtn")?.addEventListener("click", () => sigModal?.classList.add("hidden"));
document.getElementById("edSigClearBtn")?.addEventListener("click", clearSigPad);

document.querySelectorAll(".ed-sig-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    sigTab = btn.dataset.sigtab;
    document.querySelectorAll(".ed-sig-tab").forEach((b) => {
      b.classList.toggle("bg-slate-900", b === btn);
      b.classList.toggle("text-white", b === btn);
    });
    document.getElementById("edSigDrawPane")?.classList.toggle("hidden", sigTab !== "draw");
    document.getElementById("edSigTypePane")?.classList.toggle("hidden", sigTab !== "type");
    document.getElementById("edSigUploadPane")?.classList.toggle("hidden", sigTab !== "upload");
  });
});

sigPad?.addEventListener("pointerdown", (e) => {
  sigPad.setPointerCapture(e.pointerId);
  sigDrawing = true;
  const r = sigPad.getBoundingClientRect();
  const ctx = sigPad.getContext("2d");
  ctx.strokeStyle = "#0f172a";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(((e.clientX - r.left) / r.width) * sigPad.width, ((e.clientY - r.top) / r.height) * sigPad.height);
});
sigPad?.addEventListener("pointermove", (e) => {
  if (!sigDrawing) return;
  const r = sigPad.getBoundingClientRect();
  const ctx = sigPad.getContext("2d");
  ctx.lineTo(((e.clientX - r.left) / r.width) * sigPad.width, ((e.clientY - r.top) / r.height) * sigPad.height);
  ctx.stroke();
});
sigPad?.addEventListener("pointerup", () => { sigDrawing = false; });

sigUploadInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const cleaned = cleanSignatureBackground(img, 50);
    insertDataUrlImage(cleaned.toDataURL("image/png"), cleaned.width, cleaned.height);
    URL.revokeObjectURL(url);
    sigModal?.classList.add("hidden");
  };
  img.src = url;
});

document.getElementById("edSigInsertBtn")?.addEventListener("click", () => {
  if (sigTab === "draw") {
    insertDataUrlImage(sigPad.toDataURL("image/png"), sigPad.width, sigPad.height);
    sigModal?.classList.add("hidden");
  } else if (sigTab === "type") {
    const txt = (sigTypeInput?.value || "").trim() || "Candidate Signature";
    const c = document.createElement("canvas");
    c.width = 480;
    c.height = 140;
    const ctx = c.getContext("2d");
    ctx.font = "italic 54px Georgia, 'Times New Roman', serif";
    ctx.fillStyle = "#0f172a";
    ctx.textBaseline = "middle";
    ctx.fillText(txt, 20, 72);
    insertDataUrlImage(c.toDataURL("image/png"), c.width, c.height);
    sigModal?.classList.add("hidden");
  } else {
    sigUploadInput?.click();
  }
});

// Load PDF into editor
attachDropzone({
  zoneEl: document.getElementById("edDropzone"),
  inputEl: document.getElementById("edInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    try {
      ensurePdfJsWorker();
      const bytes = await readFileAsUint8Array(file);
      pdfJsDoc = await openPdfJsDocument(bytes);
      origPdfBytes = bytes;
      origFileName = file.name;
      docPages = [];
      annotsByPage = {};
      undoStack.length = 0;
      redoStack.length = 0;
      for (let i = 0; i < pdfJsDoc.numPages; i += 1) {
        docPages.push({ id: `p-${pageSeq++}`, origIndex: i, rotDeg: 0 });
      }
      activePageIdx = 0;
      selectedId = null;
      workspace?.classList.remove("hidden");
      syncUndoRedoButtons();
      await renderThumbnails();
      await renderCurrentPage();
      showToast(`Loaded "${file.name}" (${pdfJsDoc.numPages} page(s)) locally.`);
    } catch (err) {
      showToast(err?.message || "Could not open PDF.", true);
    }
  },
});

// Export edited PDF via pdf-lib
function hexToRgbNorm(hex) {
  const c = (hex || "#0f172a").replace("#", "");
  return {
    r: parseInt(c.slice(0, 2), 16) / 255 || 0,
    g: parseInt(c.slice(2, 4), 16) / 255 || 0,
    b: parseInt(c.slice(4, 6), 16) / 255 || 0,
  };
}

function dataUrlToBytes(dataUrl) {
  const [header, b64] = dataUrl.split(",");
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
  return { arr, isPng: header.includes("png") };
}

downloadBtn?.addEventListener("click", async () => {
  if (!origPdfBytes || !docPages.length) {
    showToast("Open a PDF first.", true);
    return;
  }
  downloadBtn.disabled = true;
  downloadBtn.textContent = "Building PDF...";
  try {
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const srcDoc = await PDFDocument.load(origPdfBytes);
    const outDoc = await PDFDocument.create();
    const fontReg = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

    for (let i = 0; i < docPages.length; i += 1) {
      const vpInfo = docPages[i];
      const [page] = await outDoc.copyPages(srcDoc, [vpInfo.origIndex]);
      if (vpInfo.rotDeg !== 0) {
        const baseRot = page.getRotation().angle || 0;
        page.setRotation(degrees((baseRot + vpInfo.rotDeg) % 360));
      }
      outDoc.addPage(page);

      const list = annotsByPage[vpInfo.id] || [];
      if (!list.length) continue;

      const jsPage = await pdfJsDoc.getPage(vpInfo.origIndex + 1);
      const effRot = (jsPage.rotate + vpInfo.rotDeg) % 360;
      const vp = jsPage.getViewport({ scale: 1.0, rotation: effRot });
      const { width: pdfW, height: pdfH } = page.getSize();

      const mapRect = (it) => {
        // Convert top-left & bottom-right corners from viewer viewport into PDF coordinate space
        const p1 = vp.convertToPdfPoint(it.x * vp.width, it.y * vp.height);
        const p2 = vp.convertToPdfPoint((it.x + it.w) * vp.width, (it.y + it.h) * vp.height);
        return {
          minX: Math.min(p1[0], p2[0]),
          minY: Math.min(p1[1], p2[1]),
          w: Math.abs(p2[0] - p1[0]),
          h: Math.abs(p2[1] - p1[1]),
          topPt: p1,
        };
      };

      for (const it of list) {
        const c = hexToRgbNorm(it.color);
        const rRect = mapRect(it);
        if (it.type === "whiteout") {
          page.drawRectangle({ x: rRect.minX, y: rRect.minY, width: rRect.w, height: rRect.h, color: rgb(1, 1, 1) });
        } else if (it.type === "highlight") {
          page.drawRectangle({ x: rRect.minX, y: rRect.minY, width: rRect.w, height: rRect.h, color: rgb(c.r, c.g, c.b), opacity: 0.38 });
        } else if (it.type === "rect") {
          page.drawRectangle({ x: rRect.minX, y: rRect.minY, width: rRect.w, height: rRect.h, borderColor: rgb(c.r, c.g, c.b), borderWidth: it.strokeWidth || 2 });
        } else if (it.type === "circle") {
          page.drawEllipse({
            x: rRect.minX + rRect.w / 2,
            y: rRect.minY + rRect.h / 2,
            xScale: Math.max(2, rRect.w / 2),
            yScale: Math.max(2, rRect.h / 2),
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: it.strokeWidth || 2,
          });
        } else if (it.type === "underline" || it.type === "strike") {
          const lineYNorm = it.type === "underline" ? it.y + it.h : it.y + it.h / 2;
          const lp1 = vp.convertToPdfPoint(it.x * vp.width, lineYNorm * vp.height);
          const lp2 = vp.convertToPdfPoint((it.x + it.w) * vp.width, lineYNorm * vp.height);
          page.drawLine({ start: { x: lp1[0], y: lp1[1] }, end: { x: lp2[0], y: lp2[1] }, thickness: it.strokeWidth || 2, color: rgb(c.r, c.g, c.b) });
        } else if (it.type === "draw" && it.points?.length > 1) {
          for (let k = 1; k < it.points.length; k += 1) {
            const sp1 = vp.convertToPdfPoint(it.points[k - 1][0] * vp.width, it.points[k - 1][1] * vp.height);
            const sp2 = vp.convertToPdfPoint(it.points[k][0] * vp.width, it.points[k][1] * vp.height);
            page.drawLine({ start: { x: sp1[0], y: sp1[1] }, end: { x: sp2[0], y: sp2[1] }, thickness: it.strokeWidth || 2.5, color: rgb(c.r, c.g, c.b) });
          }
        } else if (it.type === "text") {
          const fontSizePt = Math.max(8, (it.fontSize || 16) * 0.78);
          const chosenFont = it.bold ? fontBold : fontReg;
          const lines = (it.text || "").split("\n");
          lines.forEach((ln, li) => {
            const tp = vp.convertToPdfPoint(it.x * vp.width, it.y * vp.height + (li * fontSizePt * 1.2 + fontSizePt * 0.95));
            page.drawText(ln, {
              x: Math.max(2, Math.min(pdfW - 10, tp[0])),
              y: Math.max(2, Math.min(pdfH - 10, tp[1])),
              size: fontSizePt,
              font: chosenFont,
              color: rgb(c.r, c.g, c.b),
              rotate: degrees(effRot),
            });
          });
        } else if (it.type === "image" && it.dataUrl) {
          const { arr, isPng } = dataUrlToBytes(it.dataUrl);
          const imgEmbed = isPng ? await outDoc.embedPng(arr) : await outDoc.embedJpg(arr);
          page.drawImage(imgEmbed, {
            x: rRect.minX,
            y: rRect.minY,
            width: Math.max(4, rRect.w),
            height: Math.max(4, rRect.h),
          });
        }
      }
    }

    const finalBytes = await outDoc.save();
    const blob = new Blob([finalBytes], { type: "application/pdf" });
    const outName = `${origFileName.replace(/\.pdf$/i, "")}-edited.pdf`;
    downloadBlob(blob, outName);
    showToast(`Saved edited PDF (${formatBytes(blob.size)})!`);
  } catch (err) {
    showToast(err?.message || "Failed exporting edited PDF.", true);
  } finally {
    downloadBtn.disabled = false;
    downloadBtn.textContent = "💾 Download Edited PDF";
  }
});
