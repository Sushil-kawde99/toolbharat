import { formatCompactINR, formatINR } from "./calc_core.js";

let sipMode = "sip"; // "sip" | "lumpsum"
const tabSip = document.getElementById("sipTabMonthly");
const tabLump = document.getElementById("sipTabLump");
const amtLabel = document.getElementById("sipAmtLabel");
const stepWrap = document.getElementById("sipStepWrap");

const amtEl = document.getElementById("sipAmount");
const stepEl = document.getElementById("sipStepUp");
const rateEl = document.getElementById("sipRate");
const yearsEl = document.getElementById("sipYears");

const outInvested = document.getElementById("sipInvestedOut");
const outGain = document.getElementById("sipGainOut");
const outTotal = document.getElementById("sipTotalOut");
const outWord = document.getElementById("sipWordOut");
const tableBody = document.getElementById("sipTableBody");

tabSip?.addEventListener("click", () => {
  sipMode = "sip";
  tabSip.className = "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2 text-xs font-extrabold";
  tabLump.className = "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-bold";
  amtLabel.textContent = "Monthly SIP Amount (₹)";
  amtEl.value = 10000;
  stepWrap.classList.remove("hidden");
  calc();
});

tabLump?.addEventListener("click", () => {
  sipMode = "lumpsum";
  tabLump.className = "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2 text-xs font-extrabold";
  tabSip.className = "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-bold";
  amtLabel.textContent = "One-Time Lumpsum Deposit (₹)";
  amtEl.value = 100000;
  stepWrap.classList.add("hidden");
  calc();
});

function calc() {
  const amt = Math.max(100, parseFloat(amtEl.value) || 0);
  const annualRate = Math.max(0.5, parseFloat(rateEl.value) || 12);
  const years = Math.max(1, Math.min(45, parseInt(yearsEl.value, 10) || 10));
  const stepPct = Math.max(0, Math.min(50, parseFloat(stepEl.value) || 0));
  const monthlyRate = annualRate / 12 / 100;

  let totalInvested = 0;
  let balance = 0;
  let html = "";

  if (sipMode === "lumpsum") {
    totalInvested = amt;
    for (let y = 1; y <= years; y += 1) {
      balance = amt * Math.pow(1 + annualRate / 100, y);
      html += `<tr class="border-b border-slate-100 dark:border-slate-800">
        <td class="py-2 px-3 font-bold">Year ${y}</td>
        <td class="py-2 px-3 text-right">${formatINR(totalInvested)}</td>
        <td class="py-2 px-3 text-right text-emerald-600 font-bold">${formatINR(balance - totalInvested)}</td>
        <td class="py-2 px-3 text-right font-extrabold">${formatINR(balance)}</td>
      </tr>`;
    }
  } else {
    let curMonthly = amt;
    balance = 0;
    for (let y = 1; y <= years; y += 1) {
      for (let m = 0; m < 12; m += 1) {
        totalInvested += curMonthly;
        balance = (balance + curMonthly) * (1 + monthlyRate);
      }
      html += `<tr class="border-b border-slate-100 dark:border-slate-800">
        <td class="py-2 px-3 font-bold">Year ${y} (${formatINR(curMonthly)}/mo)</td>
        <td class="py-2 px-3 text-right">${formatINR(totalInvested)}</td>
        <td class="py-2 px-3 text-right text-emerald-600 font-bold">${formatINR(Math.round(balance - totalInvested))}</td>
        <td class="py-2 px-3 text-right font-extrabold">${formatINR(Math.round(balance))}</td>
      </tr>`;
      curMonthly = Math.round(curMonthly * (1 + stepPct / 100));
    }
  }

  const gain = Math.max(0, Math.round(balance - totalInvested));
  const total = Math.round(balance);
  outInvested.textContent = formatINR(Math.round(totalInvested));
  outGain.textContent = formatINR(gain);
  outTotal.textContent = formatINR(total);
  outWord.textContent = formatCompactINR(total);
  if (tableBody) tableBody.innerHTML = html;
}

[amtEl, stepEl, rateEl, yearsEl].forEach((el) => el?.addEventListener("input", calc));
calc();
