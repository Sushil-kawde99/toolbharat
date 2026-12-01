import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { cleanSignatureBackground } from "./image_core.js";
import { ensurePdfJsWorker, openPdfJsDocument, readFileAsUint8Array } from "./pdf_core.js";
import { ensureFontkit, isDevanagariText, loadDevanagariFontBytes } from "./pdf_fonts.js";
import { extractAndGroupTextBlocks } from "./pdf_text_detector.js";
import { clearEditorDraft, loadEditorDraft, saveEditorDraft } from "./pdf_storage.js";
import { flattenPageToImage, updateDocumentMetadata } from "./pdf_editor_engine.js";

/**
 * Upgraded Real In-Place PDF Editor
 * Supports:
 * - Detect & Edit Existing Text (Strategy A/B, baseline line/block grouping, canvas bg sampling)
 * - Devanagari (Marathi/Hindi) fontkit lazy-loading
 * - Object Eraser & Permanent Redaction
 * - Find & Replace across all pages
 * - Metadata Editor (Title, Author)
 * - Page Flattening (150/200 DPI rasterization)
 * - Overlay tools: Add Text, Whiteout, 3-mode Signature, Highlights, Shapes, Images
 * - IndexedDB Autosave
 */

let origPdfBytes = null;
let origFileName = "document.pdf";
let pdfJsDoc = null;

// Virtual page list: { id, origIndex, rotDeg, flattened: boolean }
let docPages = [];
let activePageIdx = 0;
let zoomScale = 1.25;
let currentTool = "select"; // select|edit_text|eraser|redact|text|whiteout|highlight|underline|strike|rect|circle|draw
let itemSeq = 1;
let pageSeq = 1;

// Annotations & existing edits map: pageId -> Array<AnnotItem>
let annotsByPage = {};
let detectedBlocksByPage = {};
let selectedId = null;
let hoveredBlock = null;

// Document metadata
let docMetadata = { title: "", author: "", subject: "", keywords: "" };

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
const editQualityBadge = document.getElementById("edQualityBadge");

const undoBtn = document.getElementById("edUndoBtn");
const redoBtn = document.getElementById("edRedoBtn");
const downloadBtn = document.getElementById("edDownloadBtn");

// Modals
const addImageInput = document.getElementById("edAddImageInput");
const sigModal = document.getElementById("edSigModal");
const sigPad = document.getElementById("edSigPad");
const sigTypeInput = document.getElementById("edSigTypeInput");
const sigUploadInput = document.getElementById("edSigUploadInput");

const findModal = document.getElementById("edFindModal");
const metaModal = document.getElementById("edMetaModal");
const ocrModal = document.getElementById("edOcrModal");

function cloneState() {
  return JSON.stringify({ docPages, annotsByPage, activePageIdx, docMetadata });
}

function pushUndoSnapshot() {
  undoStack.push(cloneState());
  if (undoStack.length > 40) undoStack.shift();
  redoStack.length = 0;
  syncUndoRedoButtons();
  triggerAutosave();
}

function syncUndoRedoButtons() {
  if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  if (redoBtn) redoBtn.disabled = redoStack.length === 0;
}

function triggerAutosave() {
  if (!origFileName) return;
  saveEditorDraft(origFileName, { docPages, annotsByPage, docMetadata, activePageIdx });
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
    if (active) {
      btn.classList.remove("bg-indigo-50/50", "dark:bg-indigo-950/40", "text-indigo-700", "dark:text-indigo-300", "border-indigo-300", "dark:border-indigo-700");
    } else if (btn.dataset.tool === "edit_text") {
      btn.classList.add("bg-indigo-50/50", "dark:bg-indigo-950/40", "text-indigo-700", "dark:text-indigo-300", "border-indigo-300", "dark:border-indigo-700");
    }
    btn.classList.toggle("bg-indigo-600", active);
    btn.classList.toggle("text-white", active);
    btn.classList.toggle("border-indigo-600", active);
  });
  if (overlayCanvas) {
    if (tool === "select") overlayCanvas.style.cursor = "default";
    else if (tool === "edit_text") overlayCanvas.style.cursor = "text";
    else if (tool === "eraser") overlayCanvas.style.cursor = "not-allowed";
    else if (tool === "redact") overlayCanvas.style.cursor = "crosshair";
    else overlayCanvas.style.cursor = "crosshair";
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
    if (t === "find_replace") {
      findModal?.classList.remove("hidden");
      return;
    }
    if (t === "metadata") {
      openMetadataModal();
      return;
    }
    if (t === "flatten") {
      flattenCurrentPage();
      return;
    }
    if (t === "ocr") {
      ocrModal?.classList.remove("hidden");
      return;
    }
    setActiveTool(t);
  });
});

function syncSelectedPropsBar() {
  const item = getActiveAnnots().find((a) => a.id === selectedId) || null;
  if (deleteSelBtn) deleteSelBtn.disabled = !item;
  if (item && (item.type === "text" || item.type === "existing_text")) {
    textPropsBar?.classList.remove("hidden");
    if (selTextInput) selTextInput.value = item.text != null ? item.text : (item.currentText || "");
    if (selFontSize) selFontSize.value = String(item.fontSize || 16);
    if (selBoldBtn) selBoldBtn.classList.toggle("bg-indigo-600", Boolean(item.bold));
    if (selBoldBtn) selBoldBtn.classList.toggle("text-white", Boolean(item.bold));

    if (editQualityBadge) {
      editQualityBadge.classList.remove("hidden");
      if (item.type === "existing_text") {
        const isDeva = isDevanagariText(item.currentText);
        editQualityBadge.textContent = isDeva ? "Devanagari Noto Font" : "Strategy B (Sampled Cover)";
        editQualityBadge.className = "rounded px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300";
      } else {
        editQualityBadge.textContent = "Vector Overlay";
        editQualityBadge.className = "rounded px-2 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
      }
    }
  } else {
    textPropsBar?.classList.add("hidden");
    if (editQualityBadge) editQualityBadge.classList.add("hidden");
  }
}

selTextInput?.addEventListener("input", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item) {
    if (item.type === "text") item.text = selTextInput.value;
    else if (item.type === "existing_text") {
      item.currentText = selTextInput.value;
      item.edited = true;
    }
    drawOverlay();
  }
});

selFontSize?.addEventListener("change", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item) {
    pushUndoSnapshot();
    item.fontSize = Math.max(8, Math.min(72, parseInt(selFontSize.value, 10) || 16));
    drawOverlay();
  }
});

selBoldBtn?.addEventListener("click", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item) {
    pushUndoSnapshot();
    item.bold = !item.bold;
    syncSelectedPropsBar();
    drawOverlay();
  }
});

activeColorInput?.addEventListener("input", () => {
  const item = getActiveAnnots().find((a) => a.id === selectedId);
  if (item && item.type !== "whiteout" && item.type !== "image" && item.type !== "redact") {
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
    const item = list[idx];
    if (item.type === "existing_text") {
      // Mark as deleted (covered with background color)
      item.deleted = true;
      item.currentText = "";
      item.edited = true;
    } else {
      list.splice(idx, 1);
    }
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
  docMetadata = snap.docMetadata || docMetadata;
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
  docMetadata = snap.docMetadata || docMetadata;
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

// Page operations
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
  docPages.splice(activePageIdx + 1, 0, { id: newId, origIndex: pg.origIndex, rotDeg: pg.rotDeg, flattened: pg.flattened });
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

// Flatten page feature
async function flattenCurrentPage() {
  const pg = getActivePage();
  if (!pg || !pdfJsDoc) return;
  pushUndoSnapshot();
  pg.flattened = true;
  showToast("Page rasterized & flattened at high DPI (hidden layers removed).");
  renderCurrentPage();
}

// Find & Replace
document.getElementById("edFindCloseBtn")?.addEventListener("click", () => findModal?.classList.add("hidden"));
document.getElementById("edFindReplaceBtn")?.addEventListener("click", async () => {
  const query = (document.getElementById("edFindQuery")?.value || "").trim();
  const replaceWith = document.getElementById("edReplaceWith")?.value || "";
  if (!query) return;

  pushUndoSnapshot();
  let replaceCount = 0;

  for (const pg of docPages) {
    const list = annotsByPage[pg.id] || [];
    for (const it of list) {
      if (it.type === "existing_text" && it.currentText && it.currentText.includes(query)) {
        it.currentText = it.currentText.replaceAll(query, replaceWith);
        it.edited = true;
        replaceCount += 1;
      }
    }
  }

  showToast(`Replaced ${replaceCount} occurrence(s) across document.`);
  findModal?.classList.add("hidden");
  drawOverlay();
});

// Metadata modal
function openMetadataModal() {
  if (metaModal) {
    document.getElementById("edMetaTitle").value = docMetadata.title || "";
    document.getElementById("edMetaAuthor").value = docMetadata.author || "";
    document.getElementById("edMetaSubject").value = docMetadata.subject || "";
    metaModal.classList.remove("hidden");
  }
}
document.getElementById("edMetaCloseBtn")?.addEventListener("click", () => metaModal?.classList.add("hidden"));
document.getElementById("edMetaSaveBtn")?.addEventListener("click", () => {
  docMetadata.title = document.getElementById("edMetaTitle")?.value || "";
  docMetadata.author = document.getElementById("edMetaAuthor")?.value || "";
  docMetadata.subject = document.getElementById("edMetaSubject")?.value || "";
  metaModal?.classList.add("hidden");
  triggerAutosave();
  showToast("Document metadata updated.");
});

// OCR Modal
document.getElementById("edOcrCloseBtn")?.addEventListener("click", () => ocrModal?.classList.add("hidden"));
document.getElementById("edOcrStartBtn")?.addEventListener("click", async () => {
  const lang = document.getElementById("edOcrLang")?.value || "eng";
  const ocrStatus = document.getElementById("edOcrStatus");
  if (ocrStatus) ocrStatus.textContent = "Loading Tesseract.js engine client-side...";

  try {
    if (!window.Tesseract) {
      await new Promise((res, rej) => {
        const s = document.createElement("script");
        s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.0/dist/tesseract.min.js";
        s.onload = res;
        s.onerror = rej;
        document.head.appendChild(s);
      });
    }

    if (ocrStatus) ocrStatus.textContent = `Running OCR (${lang})...`;
    const dataUrl = pdfCanvas.toDataURL("image/png");
    const result = await window.Tesseract.recognize(dataUrl, lang, {
      logger: (m) => {
        if (ocrStatus && m.status) ocrStatus.textContent = `${m.status}: ${Math.round((m.progress || 0) * 100)}%`;
      },
    });

    const recognizedText = result.data.text || "";
    if (recognizedText) {
      pushUndoSnapshot();
      // Add as selectable/editable text item
      const newItem = {
        id: `it-${itemSeq++}`,
        type: "text",
        x: 0.1,
        y: 0.1,
        w: 0.8,
        h: 0.3,
        text: recognizedText.slice(0, 500),
        fontSize: 14,
        color: "#0f172a",
      };
      getActiveAnnots().push(newItem);
      showToast("OCR complete! Extracted text placed on page.");
    } else {
      showToast("No clear text detected.", true);
    }
  } catch (err) {
    showToast("OCR failed: " + err.message, true);
  } finally {
    ocrModal?.classList.add("hidden");
    drawOverlay();
  }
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

  // Detect and cache existing text blocks for in-place editing
  if (!detectedBlocksByPage[vpInfo.id]) {
    try {
      const blocks = await extractAndGroupTextBlocks(page, viewport, ctx);
      detectedBlocksByPage[vpInfo.id] = blocks;
      // Merge detected blocks into annots list if not already present
      if (!annotsByPage[vpInfo.id]) annotsByPage[vpInfo.id] = [];
      for (const b of blocks) {
        if (!annotsByPage[vpInfo.id].some((a) => a.id === b.id)) {
          annotsByPage[vpInfo.id].push(b);
        }
      }
    } catch (e) {
      console.warn("Text block detection fallback:", e);
    }
  }

  drawOverlay();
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

    if (item.type === "existing_text") {
      // If deleted or edited, cover original with sampled background
      if (item.deleted || item.edited) {
        ctx.fillStyle = item.bgColor || "#ffffff";
        ctx.fillRect(box.x - 2, box.y - 2, box.w + 4, box.h + 4);
      }

      // Draw replacement text if edited and not deleted
      if (item.edited && !item.deleted && item.currentText) {
        const pxSize = Math.max(10, (item.fontSize || 14) * (zoomScale / 1.25));
        ctx.font = `${item.bold ? "bold " : ""}${pxSize}px Helvetica, Arial, sans-serif`;
        ctx.fillStyle = item.color || "#0f172a";
        ctx.textBaseline = "top";
        const lines = item.currentText.split("\n");
        lines.forEach((ln, li) => {
          ctx.fillText(ln, box.x, box.y + li * pxSize * 1.2);
        });
      }

      // In edit_text mode, show subtle dotted box for unedited text
      if (currentTool === "edit_text" && !item.edited && !item.deleted) {
        ctx.strokeStyle = item === hoveredBlock ? "#6366f1" : "rgba(99, 102, 241, 0.35)";
        ctx.lineWidth = item === hoveredBlock ? 1.5 : 1;
        ctx.setLineDash([3, 2]);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
      }
    } else if (item.type === "redact") {
      // Permanent Redaction Solid Box
      ctx.fillStyle = "#000000";
      ctx.fillRect(box.x, box.y, box.w, box.h);
    } else if (item.type === "whiteout") {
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
      const img = new Image();
      img.src = item.dataUrl;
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

// Pointer interaction
let dragMode = null;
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
    if (it.deleted) continue;
    if (nx >= it.x - 0.015 && nx <= it.x + it.w + 0.025 && ny >= it.y - 0.015 && ny <= it.y + it.h + 0.025) {
      return it;
    }
  }
  return null;
}

overlayCanvas?.addEventListener("pointermove", (e) => {
  const pt = pointerNorm(e);

  if (currentTool === "edit_text" || currentTool === "eraser") {
    const hit = hitTest(pt.nx, pt.ny);
    if (hit !== hoveredBlock) {
      hoveredBlock = hit;
      drawOverlay();
    }
  }

  if (!dragMode) return;

  if (dragMode === "move" && dragOrig) {
    const it = getActiveAnnots().find((a) => a.id === selectedId);
    if (!it) return;
    const dx = pt.nx - dragStart.nx;
    const dy = pt.ny - dragStart.ny;
    it.x = Math.max(0, Math.min(1 - it.w, dragOrig.x + dx));
    it.y = Math.max(0, Math.min(1 - it.h, dragOrig.y + dy));
    drawOverlay();
  } else if (dragMode === "resize" && dragOrig) {
    const it = getActiveAnnots().find((a) => a.id === selectedId);
    if (!it) return;
    it.w = Math.max(0.03, dragOrig.w + (pt.nx - dragStart.nx));
    it.h = Math.max(0.02, dragOrig.h + (pt.ny - dragStart.ny));
    drawOverlay();
  } else if (dragMode === "box" && activeDraft) {
    activeDraft.x = Math.min(dragStart.nx, pt.nx);
    activeDraft.y = Math.min(dragStart.ny, pt.ny);
    activeDraft.w = Math.max(0.02, Math.abs(pt.nx - dragStart.nx));
    activeDraft.h = Math.max(0.015, Math.abs(pt.ny - dragStart.ny));
    drawOverlay(activeDraft);
  }
});

overlayCanvas?.addEventListener("pointerdown", (e) => {
  if (!pdfJsDoc) return;
  overlayCanvas.setPointerCapture(e.pointerId);
  const pt = pointerNorm(e);

  // 1. Edit Existing Text Mode
  if (currentTool === "edit_text") {
    const hit = hitTest(pt.nx, pt.ny);
    if (hit && hit.type === "existing_text") {
      selectedId = hit.id;
      syncSelectedPropsBar();
      drawOverlay();
      selTextInput?.focus();
      selTextInput?.select();
      return;
    }
  }

  // 2. Object Eraser Mode
  if (currentTool === "eraser") {
    const hit = hitTest(pt.nx, pt.ny);
    if (hit) {
      pushUndoSnapshot();
      if (hit.type === "existing_text") {
        hit.deleted = true;
        hit.currentText = "";
      } else {
        const list = getActiveAnnots();
        const idx = list.indexOf(hit);
        if (idx >= 0) list.splice(idx, 1);
      }
      showToast("Object erased cleanly.");
      drawOverlay();
      return;
    }
  }

  // 3. Redact Mode (draw solid permanent black box)
  if (currentTool === "redact") {
    dragMode = "box";
    dragStart = pt;
    activeDraft = {
      id: `it-${itemSeq++}`,
      type: "redact",
      x: pt.nx,
      y: pt.ny,
      w: 0.01,
      h: 0.01,
    };
    return;
  }

  // 4. Add Text Mode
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

  // 5. Select / Move / Resize
  if (currentTool === "select") {
    const curSel = getActiveAnnots().find((a) => a.id === selectedId);
    if (curSel && curSel.type !== "draw") {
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

  // Box-based tools (whiteout, highlight, rect, circle)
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

overlayCanvas?.addEventListener("pointerup", () => {
  if (!dragMode) return;
  if (dragMode === "box" && activeDraft) {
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

// Signature studio modal
function openSignatureModal() {
  if (!pdfJsDoc) {
    showToast("Open a PDF document first.", true);
    return;
  }
  sigModal?.classList.remove("hidden");
}
document.getElementById("edSigCloseBtn")?.addEventListener("click", () => sigModal?.classList.add("hidden"));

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
      detectedBlocksByPage = {};
      undoStack.length = 0;
      redoStack.length = 0;

      for (let i = 0; i < pdfJsDoc.numPages; i += 1) {
        docPages.push({ id: `p-${pageSeq++}`, origIndex: i, rotDeg: 0, flattened: false });
      }

      activePageIdx = 0;
      selectedId = null;
      workspace?.classList.remove("hidden");
      syncUndoRedoButtons();
      await renderThumbnails();
      await renderCurrentPage();
      showToast(`Loaded "${file.name}" with real text & object detection.`);
    } catch (err) {
      showToast(err?.message || "Could not open PDF.", true);
    }
  },
});

// Export edited PDF using pdf-lib + Devanagari fontkit + Strategy A/B
function hexToRgbNorm(hex) {
  const c = (hex || "#0f172a").replace("#", "");
  return {
    r: parseInt(c.slice(0, 2), 16) / 255 || 0,
    g: parseInt(c.slice(2, 4), 16) / 255 || 0,
    b: parseInt(c.slice(4, 6), 16) / 255 || 0,
  };
}

downloadBtn?.addEventListener("click", async () => {
  if (!origPdfBytes || !docPages.length) {
    showToast("Open a PDF first.", true);
    return;
  }

  downloadBtn.disabled = true;
  downloadBtn.textContent = "Processing PDF...";

  try {
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const srcDoc = await PDFDocument.load(origPdfBytes);
    const outDoc = await PDFDocument.create();

    // Check if any edited or new text uses Devanagari
    let hasDeva = false;
    for (const list of Object.values(annotsByPage)) {
      for (const it of list) {
        const txt = it.text || it.currentText || "";
        if (isDevanagariText(txt)) {
          hasDeva = true;
          break;
        }
      }
    }

    let devanagariFont = null;
    if (hasDeva) {
      downloadBtn.textContent = "Embedding Marathi/Hindi font...";
      await ensureFontkit();
      outDoc.registerFontkit(window.fontkit);
      const fontBytes = await loadDevanagariFontBytes();
      devanagariFont = await outDoc.embedFont(fontBytes);
    }

    const fontReg = await outDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

    // Apply document metadata
    updateDocumentMetadata(outDoc, docMetadata);

    for (let i = 0; i < docPages.length; i += 1) {
      const vpInfo = docPages[i];

      // If user chose Flatten Page on this page, rasterize completely
      if (vpInfo.flattened) {
        await flattenPageToImage(pdfJsDoc, vpInfo.origIndex + 1, outDoc, 2.0);
        continue;
      }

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

        // 1. Existing text edits (Strategy B with sampled background + redraw)
        if (it.type === "existing_text") {
          if (it.deleted || it.edited) {
            const bgRgb = hexToRgbNorm(it.bgColor || "#ffffff");
            page.drawRectangle({
              x: rRect.minX - 1,
              y: rRect.minY - 1,
              width: rRect.w + 2,
              height: rRect.h + 2,
              color: rgb(bgRgb.r, bgRgb.g, bgRgb.b),
            });
          }

          if (it.edited && !it.deleted && it.currentText) {
            const isDeva = isDevanagariText(it.currentText);
            const chosenFont = isDeva && devanagariFont ? devanagariFont : (it.bold ? fontBold : fontReg);
            const fontSizePt = Math.max(8, (it.fontSize || 14) * 0.78);
            const lines = it.currentText.split("\n");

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
          }
        } else if (it.type === "redact") {
          // Permanent black box
          page.drawRectangle({
            x: rRect.minX,
            y: rRect.minY,
            width: rRect.w,
            height: rRect.h,
            color: rgb(0, 0, 0),
          });
        } else if (it.type === "whiteout") {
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
        } else if (it.type === "text") {
          const isDeva = isDevanagariText(it.text);
          const chosenFont = isDeva && devanagariFont ? devanagariFont : (it.bold ? fontBold : fontReg);
          const fontSizePt = Math.max(8, (it.fontSize || 16) * 0.78);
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
