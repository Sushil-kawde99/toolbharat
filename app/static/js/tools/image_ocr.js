/**
 * ToolBharat Image to Text (Client-Side OCR)
 * Powered by Tesseract.js 5.1.0 for English, Marathi & Hindi
 */

export function initImageOcr() {
  const fileInput = document.getElementById("ocrFileInput");
  const imgPreview = document.getElementById("ocrPreview");
  const langSelect = document.getElementById("ocrLang");
  const startBtn = document.getElementById("ocrStartBtn");
  const progressBar = document.getElementById("ocrProgress");
  const statusEl = document.getElementById("ocrStatus");
  const textOutput = document.getElementById("ocrOutput");
  const copyBtn = document.getElementById("ocrCopyBtn");
  const downloadBtn = document.getElementById("ocrDownloadBtn");

  let selectedFile = null;

  if (!fileInput) return;

  fileInput.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    selectedFile = file;

    const url = URL.createObjectURL(file);
    if (imgPreview) {
      imgPreview.src = url;
      imgPreview.classList.remove("hidden");
    }
    if (startBtn) startBtn.disabled = false;
    if (statusEl) statusEl.textContent = `Ready: ${file.name} (${Math.round(file.size / 1024)} KB)`;
  });

  if (startBtn) {
    startBtn.addEventListener("click", async () => {
      if (!selectedFile) return;
      if (!window.Tesseract) {
        if (statusEl) statusEl.textContent = "Loading OCR engine...";
        return;
      }

      startBtn.disabled = true;
      if (statusEl) statusEl.textContent = "⏳ Initializing OCR worker...";

      try {
        const lang = langSelect ? langSelect.value : "eng";
        const worker = await window.Tesseract.createWorker(lang);

        if (statusEl) statusEl.textContent = "⏳ Recognizing text in image...";

        const ret = await worker.recognize(selectedFile);
        await worker.terminate();

        if (textOutput) textOutput.value = ret.data.text;
        if (statusEl) statusEl.textContent = `✅ OCR Complete! Confidence: ${Math.round(ret.data.confidence)}%`;
      } catch (err) {
        if (statusEl) statusEl.textContent = `❌ OCR Error: ${err.message}`;
      } finally {
        startBtn.disabled = false;
      }
    });
  }

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!textOutput.value) return;
      await navigator.clipboard.writeText(textOutput.value);
      const orig = copyBtn.textContent;
      copyBtn.textContent = "✅ Copied!";
      setTimeout(() => { copyBtn.textContent = orig; }, 2000);
    });
  }

  if (downloadBtn) {
    downloadBtn.addEventListener("click", () => {
      if (!textOutput.value) return;
      const blob = new Blob([textOutput.value], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "ocr_extracted_text.txt";
      a.click();
      URL.revokeObjectURL(url);
    });
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initImageOcr);
}
