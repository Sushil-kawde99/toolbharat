/**
 * Shared client-side PDF utilities wrapping pdf-lib, pdf.js, jsPDF, and JSZip cleanly.
 */

export const PDFJS_WORKER_URL =
  "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";

export function ensurePdfJsWorker() {
  if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
    if (!window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    }
  }
}

export async function readFileAsUint8Array(file) {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

export async function openPdfJsDocument(uint8Bytes, password = "") {
  ensurePdfJsWorker();
  if (!window.pdfjsLib) {
    throw new Error("PDF.js library did not load cleanly. Check your connection.");
  }
  const params = { data: uint8Bytes.slice() };
  if (password) params.password = password;
  const loadingTask = window.pdfjsLib.getDocument(params);
  return await loadingTask.promise;
}

export async function renderPdfJsPageToCanvas(pdfDoc, pageNum, scale = 1.5) {
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(viewport.width));
  canvas.height = Math.max(1, Math.round(viewport.height));
  const ctx = canvas.getContext("2d", { alpha: false });
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  return { canvas, page, viewport };
}

export function canvasToDataUrlBlob(canvas, mime = "image/jpeg", quality = 0.85) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) return reject(new Error("Canvas image encoding failed."));
        resolve(blob);
      },
      mime,
      quality
    );
  });
}

export async function getPdfPageCountFast(file) {
  const bytes = await readFileAsUint8Array(file);
  if (window.PDFLib) {
    const doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
    return { count: doc.getPageCount(), encrypted: doc.isEncrypted, bytes };
  }
  const pdfJsDoc = await openPdfJsDocument(bytes);
  return { count: pdfJsDoc.numPages, encrypted: false, bytes };
}

export function parsePageRangeExpression(expr, maxPages) {
  const cleaned = String(expr || "").trim();
  if (!cleaned) return [];
  const selected = new Set();
  const tokens = cleaned.split(",").map((s) => s.trim()).filter(Boolean);
  for (const tok of tokens) {
    if (tok.includes("-")) {
      const parts = tok.split("-").map((n) => parseInt(n.trim(), 10));
      if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) {
        throw new Error(`Invalid range "${tok}". Use format like 1-3, 5.`);
      }
      const start = Math.max(1, Math.min(parts[0], parts[1]));
      const end = Math.min(maxPages, Math.max(parts[0], parts[1]));
      for (let i = start; i <= end; i += 1) selected.add(i);
    } else {
      const num = parseInt(tok, 10);
      if (Number.isNaN(num) || num < 1 || num > maxPages) {
        throw new Error(`Page "${tok}" is out of range (1–${maxPages}).`);
      }
      selected.add(num);
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}
