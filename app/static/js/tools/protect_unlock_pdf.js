import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, setProgressBar, showToast } from "../core/helpers.js";
import { openPdfJsDocument, readFileAsUint8Array, renderPdfJsPageToCanvas } from "./pdf_core.js";

let mode = "protect"; // "protect" | "unlock"
let currentFile = null;
let currentBytes = null;

const tabProtect = document.getElementById("secTabProtect");
const tabUnlock = document.getElementById("secTabUnlock");
const metaEl = document.getElementById("secMeta");
const passInput = document.getElementById("secPassInput");
const passLabel = document.getElementById("secPassLabel");
const protectOpts = document.getElementById("secProtectOpts");
const dpiSelect = document.getElementById("secDpiSelect");
const runBtn = document.getElementById("secRunBtn");
const progressWrap = document.getElementById("secProgressWrap");
const progressBar = document.getElementById("secProgressBar");
const progressLabel = document.getElementById("secProgressLabel");
const resultEl = document.getElementById("secResult");

function setMode(nextMode) {
  mode = nextMode;
  resultEl.classList.add("hidden");
  const isP = mode === "protect";
  tabProtect.className = isP
    ? "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2.5 text-xs font-extrabold"
    : "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300";
  tabUnlock.className = !isP
    ? "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2.5 text-xs font-extrabold"
    : "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300";
  protectOpts?.classList.toggle("hidden", !isP);
  if (passLabel) {
    passLabel.textContent = isP
      ? "Set Open Password (required to open secured PDF)"
      : "Enter Known PDF Password (e.g. e-Aadhaar / Bank password)";
  }
  if (runBtn) {
    runBtn.textContent = isP ? "🔒 Encrypt & Download PDF Locally" : "🔓 Unlock & Save Clean PDF Locally";
  }
}

tabProtect?.addEventListener("click", () => setMode("protect"));
tabUnlock?.addEventListener("click", () => setMode("unlock"));

attachDropzone({
  zoneEl: document.getElementById("secDropzone"),
  inputEl: document.getElementById("secInput"),
  acceptExtensions: [".pdf"],
  multiple: false,
  async onFiles([file]) {
    resultEl.classList.add("hidden");
    try {
      const bytes = await readFileAsUint8Array(file);
      currentFile = file;
      currentBytes = bytes;
      metaEl.classList.remove("hidden");
      metaEl.innerHTML = `<strong>${file.name}</strong> &bull; ${formatBytes(file.size)} &bull; Ready locally inside browser.`;
    } catch (_) {
      showToast("Could not read PDF bytes.", true);
    }
  },
});

runBtn?.addEventListener("click", async () => {
  if (!currentBytes) {
    showToast("Select a PDF file first.", true);
    return;
  }
  const password = (passInput.value || "").trim();
  if (!password) {
    showToast(mode === "protect" ? "Enter a password to protect this PDF." : "Enter the existing PDF password to unlock it.", true);
    return;
  }
  runBtn.disabled = true;
  progressWrap.classList.remove("hidden");
  resultEl.classList.add("hidden");

  const dpi = parseInt(dpiSelect?.value || "150", 10);
  const scale = dpi / 72;
  const baseName = currentFile.name.replace(/\.pdf$/i, "");

  try {
    if (mode === "unlock") {
      setProgressBar(progressBar, progressLabel, 15, "Decrypting locally inside browser...");
      const pdfDoc = await openPdfJsDocument(currentBytes, password);
      const outPdf = await window.PDFLib.PDFDocument.create();
      for (let i = 1; i <= pdfDoc.numPages; i += 1) {
        setProgressBar(progressBar, progressLabel, 20 + Math.round((i / pdfDoc.numPages) * 75), `Rebuilding unlocked page ${i}/${pdfDoc.numPages}...`);
        const { canvas, viewport } = await renderPdfJsPageToCanvas(pdfDoc, i, scale);
        const origVp = (await pdfDoc.getPage(i)).getViewport({ scale: 1.0 });
        const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.92));
        const jpgImg = await outPdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        const pg = outPdf.addPage([origVp.width, origVp.height]);
        pg.drawImage(jpgImg, { x: 0, y: 0, width: origVp.width, height: origVp.height });
      }
      const outBytes = await outPdf.save();
      const blob = new Blob([outBytes], { type: "application/pdf" });
      setProgressBar(progressBar, progressLabel, 100, "Unlocked!");
      const outName = `${baseName}-unlocked.pdf`;
      resultEl.classList.remove("hidden");
      resultEl.innerHTML = `
        <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="font-extrabold text-emerald-800 dark:text-emerald-200">🔓 Unlocked ${pdfDoc.numPages} page(s) &bull; ${formatBytes(blob.size)}</div>
          <button type="button" id="secDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download Unlocked PDF</button>
        </div>`;
      document.getElementById("secDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
      downloadBlob(blob, outName);
    } else {
      const { jsPDF } = window.jspdf || {};
      if (!jsPDF) throw new Error("jsPDF encryption library not loaded cleanly.");
      const pdfDoc = await openPdfJsDocument(currentBytes);
      let jspdfInst = null;
      for (let i = 1; i <= pdfDoc.numPages; i += 1) {
        setProgressBar(progressBar, progressLabel, Math.round((i / pdfDoc.numPages) * 90), `Encrypting page ${i}/${pdfDoc.numPages}...`);
        const page = await pdfDoc.getPage(i);
        const origVp = page.getViewport({ scale: 1.0 });
        const { canvas } = await renderPdfJsPageToCanvas(pdfDoc, i, scale);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
        const orient = origVp.width >= origVp.height ? "landscape" : "portrait";
        if (!jspdfInst) {
          jspdfInst = new jsPDF({
            orientation: orient,
            unit: "pt",
            format: [origVp.width, origVp.height],
            encryption: {
              userPassword: password,
              ownerPassword: password + "-owner",
              userPermissions: ["print", "copy"],
            },
          });
        } else {
          jspdfInst.addPage([origVp.width, origVp.height], orient);
        }
        jspdfInst.addImage(dataUrl, "JPEG", 0, 0, origVp.width, origVp.height);
      }
      setProgressBar(progressBar, progressLabel, 100, "Encrypted!");
      const blob = jspdfInst.output("blob");
      const outName = `${baseName}-protected.pdf`;
      resultEl.classList.remove("hidden");
      resultEl.innerHTML = `
        <div class="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="font-extrabold text-emerald-800 dark:text-emerald-200">🔒 Password-Protected ${pdfDoc.numPages} page(s) &bull; ${formatBytes(blob.size)}</div>
          <button type="button" id="secDlBtn" class="rounded-xl bg-emerald-600 px-4 py-2 font-extrabold text-white">Download Protected PDF</button>
        </div>`;
      document.getElementById("secDlBtn")?.addEventListener("click", () => downloadBlob(blob, outName));
      downloadBlob(blob, outName);
    }
  } catch (err) {
    showToast(err?.message || "Incorrect password or unreadable PDF.", true);
  } finally {
    runBtn.disabled = false;
  }
});
