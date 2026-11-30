/**
 * Reusable client-side formatting, progress, toast, and blob download utilities.
 */

export const MAX_RECOMMENDED_BYTES = 50 * 1024 * 1024; // ~50 MB warning threshold

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function showToast(message, isError = false) {
  const el = document.getElementById("tbToast");
  if (!el) return;
  el.textContent = message;
  el.classList.remove("hidden", "bg-rose-600", "text-white", "bg-slate-900", "dark:bg-white", "dark:text-slate-950");
  if (isError) {
    el.classList.add("bg-rose-600", "text-white");
  } else {
    el.classList.add("bg-slate-900", "dark:bg-white", "text-white", "dark:text-slate-950");
  }
  clearTimeout(window.__tbToastTimer);
  window.__tbToastTimer = setTimeout(() => el.classList.add("hidden"), 4000);
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function setProgressBar(barEl, labelEl, pct, label = "") {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  if (barEl) barEl.style.width = `${clamped}%`;
  if (labelEl) labelEl.textContent = label || `${clamped}%`;
}

export function warnIfHugeFile(file) {
  if (file && file.size > MAX_RECOMMENDED_BYTES) {
    showToast(`Large file detected (${formatBytes(file.size)}). Processing stays local, so older phones may take a moment.`, false);
    return true;
  }
  return false;
}
