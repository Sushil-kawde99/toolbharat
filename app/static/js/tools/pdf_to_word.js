/**
 * ToolBharat PDF to Text / Word & Text to PDF Converter (100% Client-Side)
 * Uses pdf.js for text extraction and pdf-lib for Text-to-PDF conversion.
 */

let extractedText = "";

export function initPdfToWord() {
  const fileInput = document.getElementById("ptwFileInput");
  const textArea = document.getElementById("ptwText");
  const copyBtn = document.getElementById("ptwCopyBtn");
  const downloadTxtBtn = document.getElementById("ptwDownloadTxt");
  const downloadDocBtn = document.getElementById("ptwDownloadDoc");
  const convertToPdfBtn = document.getElementById("ptwConvertToPdf");
  const statusEl = document.getElementById("ptwStatus");

  if (!fileInput || !textArea) return;

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (statusEl) statusEl.textContent = "⏳ Reading PDF pages client-side...";

    try {
      const arrayBuffer = await file.arrayBuffer();
      if (!window.pdfjsLib) {
        throw new Error("pdfjsLib not loaded");
      }
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
      const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;

      let fullText = "";
      for (let i = 1; i <= pdf.numPages; i++) {
        if (statusEl) statusEl.textContent = `⏳ Extracting text from page ${i} of ${pdf.numPages}...`;
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map(it => it.str).join(" ");
        fullText += `--- Page ${i} ---\n\n${pageText}\n\n`;
      }

      extractedText = fullText;
      textArea.value = fullText;
      if (statusEl) statusEl.textContent = `✅ Successfully extracted text from ${pdf.numPages} pages!`;
    } catch (err) {
      if (statusEl) statusEl.textContent = `❌ Error: ${err.message}`;
    }
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!textArea.value) return;
      await navigator.clipboard.writeText(textArea.value);
      const orig = copyBtn.textContent;
      copyBtn.textContent = "✅ Copied!";
      setTimeout(() => { copyBtn.textContent = orig; }, 2000);
    });
  }

  if (downloadTxtBtn) {
    downloadTxtBtn.addEventListener("click", () => {
      if (!textArea.value) return;
      const blob = new Blob([textArea.value], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "extracted_document.txt";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  if (downloadDocBtn) {
    downloadDocBtn.addEventListener("click", () => {
      if (!textArea.value) return;
      // Generate Word HTML document compatible with MS Word (.doc)
      const content = `
        <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
        <head><meta charset='utf-8'><title>Document</title></head>
        <body style="font-family: Arial, sans-serif; font-size: 11pt; line-height: 1.5;">
          ${textArea.value.replace(/\n/g, "<br>")}
        </body>
        </html>
      `;
      const blob = new Blob([content], { type: "application/msword;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "converted_document.doc";
      a.click();
      URL.revokeObjectURL(url);
    });
  }

  if (convertToPdfBtn) {
    convertToPdfBtn.addEventListener("click", async () => {
      const text = textArea.value.trim();
      if (!text) return;
      if (!window.PDFLib) return;

      if (statusEl) statusEl.textContent = "⏳ Generating PDF...";
      const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

      const lines = text.split("\n");
      const margin = 50;
      const fontSize = 11;
      const lineHeight = 16;
      const pageWidth = 595.28; // A4
      const pageHeight = 841.89; // A4
      const maxLinesPerPage = Math.floor((pageHeight - (margin * 2)) / lineHeight);

      let curPage = pdfDoc.addPage([pageWidth, pageHeight]);
      let curY = pageHeight - margin;
      let lineCount = 0;

      for (const line of lines) {
        if (lineCount >= maxLinesPerPage) {
          curPage = pdfDoc.addPage([pageWidth, pageHeight]);
          curY = pageHeight - margin;
          lineCount = 0;
        }

        // Draw line safely
        const sanitized = line.replace(/[\u007F-\uFFFF]/g, ""); // strip non-ascii for StandardFonts
        curPage.drawText(sanitized || " ", {
          x: margin,
          y: curY,
          size: fontSize,
          font: font,
          color: rgb(0.1, 0.1, 0.1)
        });

        curY -= lineHeight;
        lineCount++;
      }

      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "text_to_pdf_export.pdf";
      a.click();
      URL.revokeObjectURL(url);
      if (statusEl) statusEl.textContent = "✅ PDF successfully generated & downloaded!";
    });
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initPdfToWord);
}
