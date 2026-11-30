/**
 * Reusable accessible Drag & Drop File Zone for strictly client-side processing.
 */

import { showToast, warnIfHugeFile } from "./helpers.js";

export function attachDropzone({
  zoneEl,
  inputEl,
  acceptExtensions = [],
  multiple = false,
  onFiles,
}) {
  if (!zoneEl || !inputEl) return;

  const validateAndEmit = (fileList) => {
    const raw = Array.from(fileList || []);
    if (!raw.length) return;

    const accepted = raw.filter((file) => {
      if (!acceptExtensions.length) return true;
      const lowerName = file.name.toLowerCase();
      return acceptExtensions.some((ext) => lowerName.endsWith(ext.toLowerCase()));
    });

    if (!accepted.length) {
      showToast(`Unsupported file format. Expected: ${acceptExtensions.join(", ")}`, true);
      return;
    }

    accepted.forEach((f) => warnIfHugeFile(f));
    if (typeof onFiles === "function") {
      onFiles(multiple ? accepted : [accepted[0]]);
    }
  };

  inputEl.addEventListener("change", (e) => {
    validateAndEmit(e.target.files);
    e.target.value = "";
  });

  zoneEl.addEventListener("dragover", (e) => {
    e.preventDefault();
    zoneEl.classList.add("border-indigo-500", "bg-indigo-50/40", "dark:bg-indigo-950/30");
  });

  zoneEl.addEventListener("dragleave", () => {
    zoneEl.classList.remove("border-indigo-500", "bg-indigo-50/40", "dark:bg-indigo-950/30");
  });

  zoneEl.addEventListener("drop", (e) => {
    e.preventDefault();
    zoneEl.classList.remove("border-indigo-500", "bg-indigo-50/40", "dark:bg-indigo-950/30");
    validateAndEmit(e.dataTransfer?.files);
  });
}
