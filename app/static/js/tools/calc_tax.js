import { computeRegimeTax, formatINR, readRatesJsonScript } from "./calc_core.js";

const rates = readRatesJsonScript() || {};
const taxCfg = rates.income_tax || {};

const grossEl = document.getElementById("taxGrossIncome");
const salariedEl = document.getElementById("taxIsSalaried");
const sec80cEl = document.getElementById("tax80c");
const sec80dEl = document.getElementById("tax80d");
const hraEl = document.getElementById("taxHra");
const npsEl = document.getElementById("taxNps");
const homeIntEl = document.getElementById("taxHomeInt");

const verdictBanner = document.getElementById("taxVerdictBanner");
const newTaxBody = document.getElementById("taxNewCardBody");
const oldTaxBody = document.getElementById("taxOldCardBody");

function renderCardRows(res) {
  return `
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800"><span>Gross Income</span><strong>${formatINR(res.grossIncome)}</strong></div>
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800"><span>Standard Deduction</span><strong>&minus; ${formatINR(res.standardDeduction)}</strong></div>
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800"><span>Other Chapter VI-A / HRA</span><strong>&minus; ${formatINR(res.chapter6Deductions)}</strong></div>
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800"><span>Net Taxable Income</span><strong>${formatINR(res.taxableIncome)}</strong></div>
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800"><span>Slab Tax</span><span>${formatINR(res.slabTax)}</span></div>
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800 text-emerald-600"><span>Less: Sec 87A Rebate / Relief</span><span>&minus; ${formatINR(res.rebate87a)}</span></div>
    <div class="flex justify-between py-1.5 border-b border-slate-200 dark:border-slate-800"><span>4% Health &amp; Edu Cess</span><span>${formatINR(res.cess)}</span></div>
    <div class="flex justify-between pt-2.5 text-base font-extrabold text-slate-900 dark:text-white"><span>Total Tax Payable</span><span>${formatINR(res.netTax)}</span></div>`;
}

function calc() {
  const gross = Math.max(0, parseFloat(grossEl.value) || 0);
  const isSalaried = Boolean(salariedEl?.checked);
  const ded80c = Math.min(150000, Math.max(0, parseFloat(sec80cEl.value) || 0));
  const ded80d = Math.min(100000, Math.max(0, parseFloat(sec80dEl.value) || 0));
  const dedHra = Math.max(0, parseFloat(hraEl.value) || 0);
  const dedNps = Math.min(50000, Math.max(0, parseFloat(npsEl.value) || 0));
  const dedHome = Math.min(200000, Math.max(0, parseFloat(homeIntEl.value) || 0));
  const totalOldDed = ded80c + ded80d + dedHra + dedNps + dedHome;

  const newRes = computeRegimeTax({
    grossIncome: gross,
    regimeConfig: taxCfg.new_regime || {},
    slabs: taxCfg.new_regime?.slabs || [],
    deductions: 0,
    isSalaried,
    cessPct: taxCfg.cess_rate_pct || 4,
    isNewRegime: true,
  });

  const oldRes = computeRegimeTax({
    grossIncome: gross,
    regimeConfig: taxCfg.old_regime || {},
    slabs: taxCfg.old_regime?.slabs_below_60 || [],
    deductions: totalOldDed,
    isSalaried,
    cessPct: taxCfg.cess_rate_pct || 4,
    isNewRegime: false,
  });

  newTaxBody.innerHTML = renderCardRows(newRes);
  oldTaxBody.innerHTML = renderCardRows(oldRes);

  const diff = oldRes.netTax - newRes.netTax;
  if (diff > 0) {
    verdictBanner.innerHTML = `✅ <strong>New Tax Regime</strong> saves you <strong>${formatINR(diff)}</strong> per year vs Old Regime!`;
  } else if (diff < 0) {
    verdictBanner.innerHTML = `✅ <strong>Old Tax Regime</strong> saves you <strong>${formatINR(Math.abs(diff))}</strong> per year thanks to your deductions!`;
  } else {
    verdictBanner.innerHTML = `⚖️ Both regimes result in exact same annual tax payable (<strong>${formatINR(newRes.netTax)}</strong>).`;
  }
}

[grossEl, salariedEl, sec80cEl, sec80dEl, hraEl, npsEl, homeIntEl].forEach((el) => {
  el?.addEventListener("input", calc);
  el?.addEventListener("change", calc);
});
calc();
