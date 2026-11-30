import { formatINR } from "./calc_core.js";

let mode = "fd"; // "fd" | "rd"
const tabFd = document.getElementById("fdrdTabFd");
const tabRd = document.getElementById("fdrdTabRd");
const amtLabel = document.getElementById("fdrdAmtLabel");

const amtEl = document.getElementById("fdrdAmt");
const rateEl = document.getElementById("fdrdRate");
const yearsEl = document.getElementById("fdrdYears");
const freqEl = document.getElementById("fdrdFreq");
const seniorEl = document.getElementById("fdrdSenior");

const outInv = document.getElementById("fdrdInvOut");
const outInt = document.getElementById("fdrdIntOut");
const outMat = document.getElementById("fdrdMatOut");
const outEff = document.getElementById("fdrdEffOut");

tabFd?.addEventListener("click", () => {
  mode = "fd";
  tabFd.className = "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2 text-xs font-extrabold";
  tabRd.className = "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-bold";
  amtLabel.textContent = "Fixed Deposit Principal (₹)";
  amtEl.value = 100000;
  calc();
});

tabRd?.addEventListener("click", () => {
  mode = "rd";
  tabRd.className = "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2 text-xs font-extrabold";
  tabFd.className = "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-bold";
  amtLabel.textContent = "Monthly RD Installment (₹)";
  amtEl.value = 5000;
  calc();
});

function calc() {
  const amt = Math.max(100, parseFloat(amtEl.value) || 0);
  const baseRate = Math.max(0.5, parseFloat(rateEl.value) || 7.0);
  const effectiveRate = baseRate + (seniorEl?.checked ? 0.5 : 0);
  const years = Math.max(0.25, Math.min(30, parseFloat(yearsEl.value) || 3));
  const compPerYear = parseInt(freqEl.value, 10) || 4; // 4 = quarterly (Indian bank standard)
  const rDec = effectiveRate / 100;

  let invested = 0;
  let maturity = 0;

  if (mode === "fd") {
    invested = amt;
    maturity = amt * Math.pow(1 + rDec / compPerYear, compPerYear * years);
  } else {
    const months = Math.round(years * 12);
    invested = amt * months;
    // Standard Indian Bank RD quarterly compounding formula per installment
    for (let m = 0; m < months; m += 1) {
      const yrsRemaining = (months - m) / 12;
      maturity += amt * Math.pow(1 + rDec / compPerYear, compPerYear * yrsRemaining);
    }
  }

  const interest = Math.max(0, Math.round(maturity - invested));
  const effYield = (Math.pow(1 + rDec / compPerYear, compPerYear) - 1) * 100;
  outInv.textContent = formatINR(Math.round(invested));
  outInt.textContent = formatINR(interest);
  outMat.textContent = formatINR(Math.round(maturity));
  outEff.textContent = `${effectiveRate.toFixed(2)}% p.a. (${effYield.toFixed(2)}% eff. yield)`;
}

[amtEl, rateEl, yearsEl, freqEl, seniorEl].forEach((el) => {
  el?.addEventListener("input", calc);
  el?.addEventListener("change", calc);
});
calc();
