// Marks Percentage, Multi-Subject Adder & University CGPA <-> % Converter

const tabPct = document.getElementById("cgpaTabPct");
const tabMulti = document.getElementById("cgpaTabMulti");
const tabUni = document.getElementById("cgpaTabUni");
const panePct = document.getElementById("cgpaPanePct");
const paneMulti = document.getElementById("cgpaPaneMulti");
const paneUni = document.getElementById("cgpaPaneUni");

function switchTab(name) {
  [
    [tabPct, panePct, "pct"],
    [tabMulti, paneMulti, "multi"],
    [tabUni, paneUni, "uni"],
  ].forEach(([btn, pane, key]) => {
    const on = key === name;
    pane?.classList.toggle("hidden", !on);
    if (btn) {
      btn.className = on
        ? "flex-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 py-2 text-xs font-extrabold"
        : "flex-1 rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-bold";
    }
  });
}

tabPct?.addEventListener("click", () => switchTab("pct"));
tabMulti?.addEventListener("click", () => switchTab("multi"));
tabUni?.addEventListener("click", () => switchTab("uni"));

function gradeBadge(pct) {
  if (pct >= 75) return "🏆 First Class with Distinction";
  if (pct >= 60) return "✅ First Class";
  if (pct >= 50) return "📘 Higher / Second Class";
  if (pct >= 35) return "✔️ Pass Class";
  return "⚠️ Needs Improvement / Below 35%";
}

// Tab 1: Simple Marks %
const mObt = document.getElementById("marksObt");
const mTot = document.getElementById("marksTot");
const mOut = document.getElementById("marksOut");

function calcSimpleMarks() {
  const o = Math.max(0, parseFloat(mObt?.value || "0"));
  const t = Math.max(1, parseFloat(mTot?.value || "100"));
  const pct = (o / t) * 100;
  if (mOut) {
    mOut.innerHTML = `<div class="text-3xl font-extrabold text-indigo-600 dark:text-indigo-400">${pct.toFixed(2)}%</div>
      <div class="text-xs font-bold mt-1 text-slate-700 dark:text-slate-300">${gradeBadge(pct)}</div>`;
  }
}
[mObt, mTot].forEach((e) => e?.addEventListener("input", calcSimpleMarks));
calcSimpleMarks();

// Tab 2: Multi-subject Adder
const subContainer = document.getElementById("multiSubRows");
const addSubBtn = document.getElementById("addSubRowBtn");
const multiOut = document.getElementById("multiOut");

function recalcMulti() {
  let sumObt = 0;
  let sumMax = 0;
  subContainer?.querySelectorAll(".sub-row").forEach((row) => {
    const o = Math.max(0, parseFloat(row.querySelector(".sub-obt")?.value || "0"));
    const m = Math.max(1, parseFloat(row.querySelector(".sub-max")?.value || "100"));
    sumObt += o;
    sumMax += m;
  });
  const pct = sumMax > 0 ? (sumObt / sumMax) * 100 : 0;
  if (multiOut) {
    multiOut.innerHTML = `Total: <strong>${sumObt} / ${sumMax}</strong> &bull; Aggregate: <strong class="text-indigo-600 text-lg">${pct.toFixed(2)}%</strong> (${gradeBadge(pct)})`;
  }
}

function addSubjectRow(nameVal = "", obtVal = 80, maxVal = 100) {
  const row = document.createElement("div");
  row.className = "sub-row grid grid-cols-12 gap-2 items-center text-xs";
  row.innerHTML = `
    <input type="text" value="${nameVal}" placeholder="Subject" class="col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-bold" />
    <input type="number" value="${obtVal}" min="0" class="sub-obt col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold" />
    <input type="number" value="${maxVal}" min="1" class="sub-max col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 font-bold" />
    <button type="button" class="sub-del col-span-1 text-rose-600 font-extrabold">✕</button>`;
  row.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", recalcMulti));
  row.querySelector(".sub-del").addEventListener("click", () => {
    row.remove();
    recalcMulti();
  });
  subContainer?.appendChild(row);
  recalcMulti();
}

["English", "Marathi", "Mathematics", "Science", "Social Studies"].forEach((s, i) => addSubjectRow(s, 78 + i * 2, 100));
addSubBtn?.addEventListener("click", () => addSubjectRow("Extra Subject", 75, 100));

// Tab 3: University CGPA <-> %
const cgpaInput = document.getElementById("cgpaValInput");
const uniFormula = document.getElementById("cgpaFormulaSelect");
const customMultWrap = document.getElementById("cgpaCustomWrap");
const customMult = document.getElementById("cgpaCustomMult");
const uniOut = document.getElementById("uniCgpaOut");

function calcUniCgpa() {
  const cgpa = Math.max(0, Math.min(10, parseFloat(cgpaInput?.value || "8.4")));
  const rule = uniFormula?.value || "cbse";
  customMultWrap?.classList.toggle("hidden", rule !== "custom");

  let pct = 0;
  let desc = "";
  if (rule === "cbse") {
    pct = cgpa * 9.5;
    desc = "Formula: CGPA × 9.5 (CBSE Standard)";
  } else if (rule === "sppu") {
    pct = cgpa * 8.9 + 7.4; // Classic SPPU grade conversion note; AICTE/2019 pattern = cgpa*8.8
    if (cgpa < 7) pct = cgpa * 7.1 + 12;
    desc = "Reference SPPU approximation (verify printed degree back circular; 2019 credit pattern often uses CGPA × 8.8 or Grade table)";
  } else if (rule === "mumbai") {
    pct = 7.1 * cgpa + 11;
    desc = "Formula: (7.1 × CGPA) + 11 (University of Mumbai 10-pt Engg)";
  } else if (rule === "vtu") {
    pct = Math.max(0, (cgpa - 0.75) * 10);
    desc = "Formula: (CGPA − 0.75) × 10 (VTU / AICTE Standard)";
  } else {
    const mult = parseFloat(customMult?.value || "10") || 10;
    pct = cgpa * mult;
    desc = `Formula: CGPA × ${mult}`;
  }
  pct = Math.min(100, Math.max(0, pct));
  if (uniOut) {
    uniOut.innerHTML = `<div class="text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">${pct.toFixed(2)}%</div>
      <div class="text-xs font-bold mt-1 text-slate-700 dark:text-slate-300">${gradeBadge(pct)}</div>
      <div class="text-[11px] text-slate-500 mt-1">${desc}</div>`;
  }
}

[cgpaInput, uniFormula, customMult].forEach((el) => {
  el?.addEventListener("input", calcUniCgpa);
  el?.addEventListener("change", calcUniCgpa);
});
calcUniCgpa();
