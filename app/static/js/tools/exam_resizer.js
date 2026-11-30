import { attachDropzone } from "../core/dropzone.js";
import { downloadBlob, formatBytes, showToast } from "../core/helpers.js";
import { compressCanvasToExactKB, loadImageFromFile, renderResizedCanvas, stampNameAndDate } from "./image_core.js";

const examsList = (() => {
  try {
    return JSON.parse(document.getElementById("examsDataset")?.textContent || "[]");
  } catch (_) {
    return [];
  }
})();

const examSelect = document.getElementById("examPresetSelect");
const specBanner = document.getElementById("selectedExamSpecs");
const thumbSection = document.getElementById("thumbUploadWrap");

const photoZone = document.getElementById("examPhotoZone");
const photoInput = document.getElementById("examPhotoInput");
const signZone = document.getElementById("examSignZone");
const signInput = document.getElementById("examSignInput");
const thumbZone = document.getElementById("examThumbZone");
const thumbInput = document.getElementById("examThumbInput");

const nameInput = document.getElementById("stampName");
const dateInput = document.getElementById("stampDate");
const cleanSignCheck = document.getElementById("cleanSignCheck");
const processBtn = document.getElementById("processExamBtn");

let activeExam = examsList[0] || null;
const filesState = { photo: null, sign: null, thumb: null };
const blobsState = { photo: null, sign: null, thumb: null };

function findExam(slug) {
  return examsList.find((e) => e.slug === slug) || examsList[0];
}

function updateExamSpecsBanner() {
  if (!activeExam) return;
  const p = activeExam.photo;
  const s = activeExam.signature;
  let html = `
    <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
      <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
        <div class="font-extrabold text-indigo-600 dark:text-indigo-400">📸 Photo: ${p.width_px}×${p.height_px} px (${p.cm_hint})</div>
        <div class="text-slate-700 dark:text-slate-300 font-semibold mt-0.5">Allowed: ${p.min_kb}–${p.max_kb} KB (${p.format})</div>
      </div>
      <div class="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3">
        <div class="font-extrabold text-indigo-600 dark:text-indigo-400">✍️ Sign: ${s.width_px}×${s.height_px} px (${s.cm_hint})</div>
        <div class="text-slate-700 dark:text-slate-300 font-semibold mt-0.5">Allowed: ${s.min_kb}–${s.max_kb} KB (${s.format})</div>
      </div>
    </div>`;
  if (activeExam.thumb) {
    thumbSection?.classList.remove("hidden");
    html += `<div class="mt-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/40 px-3 py-2 text-xs text-amber-900 dark:text-amber-200"><strong>👍 Thumb Required:</strong> ${activeExam.thumb.width_px}×${activeExam.thumb.height_px} px (${activeExam.thumb.min_kb}–${activeExam.thumb.max_kb} KB)</div>`;
  } else {
    thumbSection?.classList.add("hidden");
  }
  if (specBanner) specBanner.innerHTML = html;
}

if (examSelect) {
  activeExam = findExam(examSelect.value);
  updateExamSpecsBanner();
  examSelect.addEventListener("change", () => {
    activeExam = findExam(examSelect.value);
    updateExamSpecsBanner();
    if (filesState.photo || filesState.sign || filesState.thumb) processAllUploads();
  });
}

async function processSingleDoc(kind, img, spec, { isSignature = false } = {}) {
  const canvas = renderResizedCanvas(img, spec.width_px, spec.height_px, {
    fitMode: isSignature ? "contain" : "cover",
    bgColor: "#ffffff",
    enhanceSignature: isSignature && cleanSignCheck?.checked ? 42 : 0,
  });

  if (kind === "photo") {
    stampNameAndDate(canvas, nameInput?.value, dateInput?.value);
  }

  const targetKb = spec.target_kb || Math.round((spec.min_kb + spec.max_kb) / 2);
  const res = await compressCanvasToExactKB(canvas, Math.min(spec.max_kb - 0.5, targetKb), {
    mimeType: "image/jpeg",
    minKb: spec.min_kb,
    allowDownscale: false,
  });

  // Strict ceiling safety fallback if slightly above max_kb
  let finalRes = res;
  if (res.blob.size > spec.max_kb * 1024) {
    finalRes = await compressCanvasToExactKB(canvas, spec.max_kb - 0.8, {
      mimeType: "image/jpeg",
      minKb: spec.min_kb,
      allowDownscale: true,
    });
  }

  blobsState[kind] = finalRes.blob;
  const kb = finalRes.blob.size / 1024;
  const passed = kb >= spec.min_kb && kb <= spec.max_kb;

  const cardEl = document.getElementById(`result-${kind}`);
  const imgEl = document.getElementById(`outImg-${kind}`);
  const badgeEl = document.getElementById(`outBadge-${kind}`);
  const metaEl = document.getElementById(`outMeta-${kind}`);
  if (cardEl && imgEl && badgeEl && metaEl) {
    cardEl.classList.remove("hidden");
    imgEl.src = URL.createObjectURL(finalRes.blob);
    badgeEl.textContent = passed ? `✅ PASS (${kb.toFixed(1)} KB)` : `✓ ${kb.toFixed(1)} KB`;
    badgeEl.className = passed
      ? "rounded-full bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 px-2.5 py-0.5 text-[11px] font-extrabold"
      : "rounded-full bg-amber-500/20 text-amber-700 dark:text-amber-300 px-2.5 py-0.5 text-[11px] font-extrabold";
    metaEl.textContent = `${finalRes.width}×${finalRes.height} px • Limit: ${spec.min_kb}–${spec.max_kb} KB`;
  }
}

async function processAllUploads() {
  if (!activeExam) return;
  if (!filesState.photo && !filesState.sign && !filesState.thumb) {
    showToast("Upload at least a Photo or Signature first.", true);
    return;
  }
  if (filesState.photo) await processSingleDoc("photo", filesState.photo, activeExam.photo);
  if (filesState.sign) await processSingleDoc("sign", filesState.sign, activeExam.signature, { isSignature: true });
  if (filesState.thumb && activeExam.thumb) await processSingleDoc("thumb", filesState.thumb, activeExam.thumb, { isSignature: true });
  showToast(`Processed cleanly for ${activeExam.name}!`);
}

attachDropzone({
  zoneEl: photoZone,
  inputEl: photoInput,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  onFiles: async ([f]) => {
    try {
      filesState.photo = await loadImageFromFile(f);
      document.getElementById("photoFileStatus").textContent = `✓ ${f.name} (${formatBytes(f.size)})`;
      await processSingleDoc("photo", filesState.photo, activeExam.photo);
    } catch (e) { showToast(e.message, true); }
  },
});

attachDropzone({
  zoneEl: signZone,
  inputEl: signInput,
  acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
  onFiles: async ([f]) => {
    try {
      filesState.sign = await loadImageFromFile(f);
      document.getElementById("signFileStatus").textContent = `✓ ${f.name} (${formatBytes(f.size)})`;
      await processSingleDoc("sign", filesState.sign, activeExam.signature, { isSignature: true });
    } catch (e) { showToast(e.message, true); }
  },
});

if (thumbZone && thumbInput) {
  attachDropzone({
    zoneEl: thumbZone,
    inputEl: thumbInput,
    acceptExtensions: [".jpg", ".jpeg", ".png", ".webp"],
    onFiles: async ([f]) => {
      try {
        filesState.thumb = await loadImageFromFile(f);
        document.getElementById("thumbFileStatus").textContent = `✓ ${f.name} (${formatBytes(f.size)})`;
        if (activeExam.thumb) await processSingleDoc("thumb", filesState.thumb, activeExam.thumb, { isSignature: true });
      } catch (e) { showToast(e.message, true); }
    },
  });
}

processBtn?.addEventListener("click", processAllUploads);

document.getElementById("dlExamPhoto")?.addEventListener("click", () => {
  if (blobsState.photo) downloadBlob(blobsState.photo, `${activeExam.slug}-photo.jpg`);
});
document.getElementById("dlExamSign")?.addEventListener("click", () => {
  if (blobsState.sign) downloadBlob(blobsState.sign, `${activeExam.slug}-signature.jpg`);
});
document.getElementById("dlExamThumb")?.addEventListener("click", () => {
  if (blobsState.thumb) downloadBlob(blobsState.thumb, `${activeExam.slug}-thumb.jpg`);
});
