import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { readFileAsUint8Array } from "./pdf_core.js";

let currentFile = null;
let currentBytes = null;
let totalPages = 0;

const metaEl = document.getElementById("wmMeta");
const wmText = document.getElementById("wmText");
const wmOpacity = document.getElementById("wmOpacity");
const wmOpacityVal = document.getElementById("wmOpacityVal");
const wmSize = document.getElementById("wmSize");
const wmAngle = document.getElementById("wmAngle");
const wmColor = document.getElementById("wmColor");
const enableNums = document.getElementById("wmEnableNums");
const numPos = document.getElementById("wmNumPos");
const numStart = document.getElementById("wmNumStart");
const applyBtn = document.getElementById("wmBtn");
const resultEl = document.getElementById("wmResult");

wmOpacity?.addEventListener("input", () => {
  if (wmOpacityVal) wmOpacityVal.textContent = `${wmOpacity.value}%`;
});

function hexToRgbNorm(hex) {
  const clean = (hex || "#64748b").replace("#", "");
  const r = parseInt(clean.slice(0, 2), 16) / 255 || 0.4;
  const g = parseInt(clean.slice(2, 4), 16) / 255 || 0.45;
  const b = parseInt(clean.slice(4, 6), 16) / 255 || 0.55;
  return { r, g, b };
}

attachDropzone({
  zoneEl: document.getElementById("wmDropzone"),
  inputEl: document.getElementById("wmInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    resultEl.classList.add("hidden");
    try {
      const bytes = await readFileAsUint8Array(file);
      const doc = await window.PDFLib.PDFDocument.load(bytes);
      currentFile = file;
      currentBytes = bytes;
      totalPages = doc.getPageCount();
      metaEl.classList.remove("hidden");
      metaEl.innerHTML = `<strong>${file.name}</strong> &bull; ${totalPages} page(s) &bull; ${formatBytes(file.size)}`;
    } catch (_) {
      showToast("Failed reading PDF. Unlock protected PDFs first.", true);
    }
  },
});

applyBtn?.addEventListener("click", async () => {
  if (!currentBytes) {
    showToast("Upload a PDF file first.", true);
    return;
  }
  const textVal = (wmText.value || "").trim();
  const addNumbers = Boolean(enableNums?.checked);
  if (!textVal && !addNumbers) {
    showToast("Enter watermark text or enable Page Numbers.", true);
    return;
  }
  applyBtn.disabled = true;
  try {
    const { PDFDocument, StandardFonts, rgb, degrees } = window.PDFLib;
    const doc = await PDFDocument.load(currentBytes);
    const font = await doc.embedFont(StandardFonts.HelveticaBold);
    const pages = doc.getPages();
    const { r, g, b } = hexToRgbNorm(wmColor.value);
    const opacity = Math.max(0.05, Math.min(1, parseInt(wmOpacity.value, 10) / 100));
    const fontSize = Math.max(12, Math.min(96, parseInt(wmSize.value, 10) || 34));
    const angleDeg = parseInt(wmAngle.value, 10) || -35;
    const startNum = Math.max(1, parseInt(numStart.value, 10) || 1);
    const pos = numPos.value;

    pages.forEach((page, idx) => {
      const { width, height } = page.getSize();
      if (textVal) {
        const textWidth = font.widthOfTextAtSize(textVal, fontSize);
        const rad = (angleDeg * Math.PI) / 180;
        const cx = width / 2;
        const cy = height / 2;
        page.drawText(textVal, {
          x: cx - (textWidth / 2) * Math.cos(rad),
          y: cy - (textWidth / 2) * Math.sin(rad),
          size: fontSize,
          font,
          color: rgb(r, g, b),
          opacity,
          rotate: degrees(angleDeg),
        });
      }
      if (addNumbers) {
        const label = `Page ${idx + startNum} of ${pages.length + startNum - 1}`;
        const nSize = 10;
        const nWidth = font.widthOfTextAtSize(label, nSize);
        const pad = 24;
        let nx = (width - nWidth) / 2;
        let ny = pad;
        if (pos === "bottom-right") nx = width - nWidth - pad;
        else if (pos === "bottom-left") nx = pad;
        else if (pos === "top-right") {
          nx = width - nWidth - pad;
          ny = height - pad - nSize;
        } else if (pos === "top-center") {
          ny = height - pad - nSize;
        }
        page.drawText(label, {
          x: nx,
          y: ny,
          size: nSize,
          font,
          color: rgb(0.2, 0.25, 0.35),
          opacity: 0.9,
        });
      }
    });

    const outBytes = await doc.save();
    const blob = new Blob([outBytes], { type: "application/pdf" });
    const outName = `${currentFile.name.replace(/\.pdf$/i, "")}-stamped.pdf`;
    resultEl.classList.remove("hidden");
    resultEl.innerHTML = `
      <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div class="font-extrabold text-emerald-800 dark:text-emerald-200">✅ Stamped ${pages.length} page(s) cleanly &bull; ${formatBytes(blob.size)}</div>
        <button type="button" id="wmDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download Stamped PDF</button>
      </div>`;
    document.getElementById("wmDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
    downloadBlob(blob, outName);
  } catch (err) {
    showToast(err?.message || "Failed stamping PDF.", true);
  } finally {
    applyBtn.disabled = false;
  }
});
