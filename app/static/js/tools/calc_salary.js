import { computeRegimeTax, formatINR, readRatesJsonScript } from "./calc_core.js";

const rates = readRatesJsonScript() || {};
const taxCfg = rates.income_tax || {};
const salCfg = rates.salary_defaults || { employee_pf_pct: 12, pf_wage_ceiling: 15000, professional_tax_annual_mh: 2500 };

const ctcEl = document.getElementById("salCtc");
const bonusEl = document.getElementById("salBonusPct");
const basicPctEl = document.getElementById("salBasicPct");
const pfModeEl = document.getElementById("salPfMode");
const ptStateEl = document.getElementById("salPtState");
const regimeEl = document.getElementById("salTaxRegime");

const outInHandMo = document.getElementById("salMonthlyInHandOut");
const outAnnualInHand = document.getElementById("salAnnualInHandOut");
const outGrossMo = document.getElementById("salGrossMoOut");
const outEmpPfMo = document.getElementById("salEmpPfMoOut");
const outPtMo = document.getElementById("salPtMoOut");
const outTdsMo = document.getElementById("salTdsMoOut");
const breakdownBody = document.getElementById("salBreakdownBody");

function calc() {
  const ctc = Math.max(0, parseFloat(ctcEl.value) || 0);
  const bonusPct = Math.max(0, Math.min(50, parseFloat(bonusEl.value) || 0));
  const basicPct = Math.max(20, Math.min(80, parseFloat(basicPctEl.value) || 40));

  const annualBonus = ctc * (bonusPct / 100);
  const basicAnnual = (ctc - annualBonus) * (basicPct / 100);
  const basicMonthly = basicAnnual / 12;

  const pfRate = (salCfg.employee_pf_pct || 12) / 100;
  let monthlyEmpPf = 0;
  let monthlyEmprPf = 0;
  if (pfModeEl.value === "capped") {
    const capWage = Math.min(basicMonthly, salCfg.pf_wage_ceiling || 15000);
    monthlyEmpPf = Math.round(capWage * pfRate);
    monthlyEmprPf = monthlyEmpPf;
  } else if (pfModeEl.value === "full") {
    monthlyEmpPf = Math.round(basicMonthly * pfRate);
    monthlyEmprPf = monthlyEmpPf;
  }

  const annualEmpPf = monthlyEmpPf * 12;
  const annualEmprPf = monthlyEmprPf * 12;
  const annualGross = Math.max(0, ctc - annualEmprPf);

  let annualPt = 0;
  if (ptStateEl.value === "mh") annualPt = salCfg.professional_tax_annual_mh || 2500;
  else if (ptStateEl.value === "other") annualPt = 2400;

  const isNew = regimeEl.value === "new";
  const regObj = isNew ? taxCfg.new_regime : taxCfg.old_regime;
  const slabs = isNew ? regObj?.slabs || [] : regObj?.slabs_below_60 || [];

  // Under Old Regime, employee PF counts toward 80C deduction (capped 1.5L) + PT deduction
  const oldDed = Math.min(150000, annualEmpPf) + annualPt;
  const taxRes = computeRegimeTax({
    grossIncome: annualGross,
    regimeConfig: regObj || {},
    slabs,
    deductions: isNew ? 0 : oldDed,
    isSalaried: true,
    cessPct: taxCfg.cess_rate_pct || 4,
    isNewRegime: isNew,
  });

  const annualTax = taxRes.netTax;
  const annualInHand = Math.max(0, annualGross - annualEmpPf - annualPt - annualTax);
  const monthlyGross = Math.round(annualGross / 12);
  const monthlyPt = Math.round(annualPt / 12);
  const monthlyTds = Math.round(annualTax / 12);
  const monthlyInHand = Math.round(annualInHand / 12);

  outInHandMo.textContent = formatINR(monthlyInHand);
  outAnnualInHand.textContent = formatINR(Math.round(annualInHand));
  outGrossMo.textContent = formatINR(monthlyGross);
  outEmpPfMo.textContent = formatINR(monthlyEmpPf);
  outPtMo.textContent = formatINR(monthlyPt);
  outTdsMo.textContent = formatINR(monthlyTds);

  if (breakdownBody) {
    const rows = [
      ["Total Cost to Company (CTC)", ctc / 12, ctc],
      ["Less: Employer EPF Contribution", -monthlyEmprPf, -annualEmprPf],
      ["Gross Salary (Before Personal Deductions)", monthlyGross, annualGross],
      ["Less: Employee EPF Deduction", -monthlyEmpPf, -annualEmpPf],
      ["Less: Professional Tax (Annual State Rule)", -monthlyPt, -annualPt],
      [`Less: Income Tax + 4% Cess (${isNew ? "New" : "Old"} Regime)`, -monthlyTds, -annualTax],
      ["Net Take-Home (In-Hand Salary)", monthlyInHand, annualInHand],
    ];
    breakdownBody.innerHTML = rows
      .map(
        ([label, mo, yr], idx) => `
      <tr class="border-b border-slate-100 dark:border-slate-800 ${idx === rows.length - 1 ? "bg-emerald-500/10 font-extrabold" : ""}">
        <td class="py-2.5 px-3">${label}</td>
        <td class="py-2.5 px-3 text-right">${formatINR(Math.round(mo))}</td>
        <td class="py-2.5 px-3 text-right">${formatINR(Math.round(yr))}</td>
      </tr>`
      )
      .join("");
  }
}

[ctcEl, bonusEl, basicPctEl, pfModeEl, ptStateEl, regimeEl].forEach((el) => {
  el?.addEventListener("input", calc);
  el?.addEventListener("change", calc);
});
calc();
