import { showToast } from "../core/helpers.js";
import { formatINR } from "./calc_core.js";

const amtEl = document.getElementById("gstAmount");
const rateEl = document.getElementById("gstRateCustom");
const modeExcl = document.getElementById("gstModeExcl");
const modeIncl = document.getElementById("gstModeIncl");
const supplyIntra = document.getElementById("gstSupplyIntra");
const supplyInter = document.getElementById("gstSupplyInter");

const outBase = document.getElementById("gstBaseOut");
const outSplit1 = document.getElementById("gstSplit1Label");
const outSplit1Val = document.getElementById("gstSplit1Val");
const outSplit2Wrap = document.getElementById("gstSplit2Wrap");
const outSplit2Val = document.getElementById("gstSplit2Val");
const outTotalGst = document.getElementById("gstTotalTaxOut");
const outGross = document.getElementById("gstGrossOut");
const copyBtn = document.getElementById("gstCopyBtn");

let lastSummary = "";

document.querySelectorAll(".gst-slab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    rateEl.value = btn.dataset.rate;
    document.querySelectorAll(".gst-slab-btn").forEach((b) => {
      b.classList.toggle("bg-indigo-600", b === btn);
      b.classList.toggle("text-white", b === btn);
    });
    calc();
  });
});

function calc() {
  const rawAmt = Math.max(0, parseFloat(amtEl.value) || 0);
  const ratePct = Math.max(0, parseFloat(rateEl.value) || 0);
  const isIncl = Boolean(modeIncl?.checked);
  const isInter = Boolean(supplyInter?.checked);

  let base = 0;
  let gstTotal = 0;
  let gross = 0;

  if (isIncl) {
    gross = rawAmt;
    base = rawAmt / (1 + ratePct / 100);
    gstTotal = gross - base;
  } else {
    base = rawAmt;
    gstTotal = base * (ratePct / 100);
    gross = base + gstTotal;
  }

  outBase.textContent = formatINR(base, 2);
  outTotalGst.textContent = formatINR(gstTotal, 2);
  outGross.textContent = formatINR(gross, 2);

  if (isInter) {
    outSplit1Label.textContent = `IGST (${ratePct}%)`;
    outSplit1Val.textContent = formatINR(gstTotal, 2);
    outSplit2Wrap.classList.add("hidden");
    lastSummary = `Net Base: ${formatINR(base, 2)} | IGST (${ratePct}%): ${formatINR(gstTotal, 2)} | Invoice Total: ${formatINR(gross, 2)}`;
  } else {
    const halfRate = ratePct / 2;
    const halfAmt = gstTotal / 2;
    outSplit1Label.textContent = `CGST (${halfRate}%)`;
    outSplit1Val.textContent = formatINR(halfAmt, 2);
    outSplit2Wrap.classList.remove("hidden");
    document.getElementById("gstSplit2Label").textContent = `SGST (${halfRate}%)`;
    outSplit2Val.textContent = formatINR(halfAmt, 2);
    lastSummary = `Net Base: ${formatINR(base, 2)} | CGST (${halfRate}%): ${formatINR(halfAmt, 2)} + SGST (${halfRate}%): ${formatINR(halfAmt, 2)} | Invoice Total: ${formatINR(gross, 2)}`;
  }
}

copyBtn?.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(lastSummary);
    showToast("GST Invoice breakdown copied!");
  } catch (_) {
    showToast(lastSummary);
  }
});

[amtEl, rateEl, modeExcl, modeIncl, supplyIntra, supplyInter].forEach((el) => {
  el?.addEventListener("input", calc);
  el?.addEventListener("change", calc);
});
calc();
