import { formatINR } from "./calc_core.js";

const amtEl = document.getElementById("emiAmount");
const rateEl = document.getElementById("emiRate");
const tenureEl = document.getElementById("emiTenure");
const unitEl = document.getElementById("emiUnit");

const outMonthly = document.getElementById("emiMonthlyOut");
const outPrincipal = document.getElementById("emiPrincipalOut");
const outInterest = document.getElementById("emiInterestOut");
const outTotal = document.getElementById("emiTotalOut");
const donutCircle = document.getElementById("emiDonutInterest");
const tableBody = document.getElementById("emiAmortBody");

document.querySelectorAll(".emi-preset").forEach((btn) => {
  btn.addEventListener("click", () => {
    amtEl.value = btn.dataset.amt;
    rateEl.value = btn.dataset.rate;
    tenureEl.value = btn.dataset.yrs;
    unitEl.value = "years";
    calculate();
  });
});

function calculate() {
  const P = Math.max(1000, parseFloat(amtEl.value) || 0);
  const annualRate = Math.max(0.1, parseFloat(rateEl.value) || 0);
  const rawTenure = Math.max(1, parseInt(tenureEl.value, 10) || 1);
  const n = unitEl.value === "months" ? rawTenure : rawTenure * 12;
  const r = annualRate / 12 / 100;

  const pow = Math.pow(1 + r, n);
  const emi = r === 0 ? P / n : (P * r * pow) / (pow - 1);
  const totalPay = emi * n;
  const totalInt = Math.max(0, totalPay - P);

  outMonthly.textContent = formatINR(Math.round(emi));
  outPrincipal.textContent = formatINR(Math.round(P));
  outInterest.textContent = formatINR(Math.round(totalInt));
  outTotal.textContent = formatINR(Math.round(totalPay));

  // SVG stroke-dasharray donut (circumference ~ 2 * PI * 40 = 251.3)
  const intPct = totalPay > 0 ? totalInt / totalPay : 0;
  if (donutCircle) {
    const circ = 251.327;
    donutCircle.setAttribute("stroke-dasharray", `${(intPct * circ).toFixed(1)} ${circ}`);
  }

  // Year-by-year amortization table
  let balance = P;
  let html = "";
  const years = Math.ceil(n / 12);
  let monthsLeft = n;
  for (let y = 1; y <= years; y += 1) {
    let yrPrin = 0;
    let yrInt = 0;
    const mCount = Math.min(12, monthsLeft);
    for (let m = 0; m < mCount; m += 1) {
      const mInt = balance * r;
      const mPrin = Math.min(balance, emi - mInt);
      yrInt += mInt;
      yrPrin += mPrin;
      balance = Math.max(0, balance - mPrin);
      monthsLeft -= 1;
    }
    html += `<tr class="border-b border-slate-100 dark:border-slate-800">
      <td class="py-2 px-3 font-bold">Year ${y}</td>
      <td class="py-2 px-3 text-right">${formatINR(Math.round(yrPrin))}</td>
      <td class="py-2 px-3 text-right text-amber-600 dark:text-amber-400">${formatINR(Math.round(yrInt))}</td>
      <td class="py-2 px-3 text-right font-extrabold">${formatINR(Math.round(balance))}</td>
    </tr>`;
  }
  if (tableBody) tableBody.innerHTML = html;
}

[amtEl, rateEl, tenureEl, unitEl].forEach((el) => {
  el?.addEventListener("input", calculate);
  el?.addEventListener("change", calculate);
});

calculate();
