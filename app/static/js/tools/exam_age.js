const PRESETS = {
  ssc_cgl: { name: "SSC CGL (Group B/C)", min: 18, max: 30, cutoff: "2026-08-01" },
  ssc_gd: { name: "SSC GD Constable", min: 18, max: 23, cutoff: "2026-01-01" },
  upsc_cse: { name: "UPSC Civil Services (IAS/IPS)", min: 21, max: 32, cutoff: "2026-08-01" },
  ibps_po: { name: "IBPS PO / SBI PO", min: 20, max: 30, cutoff: "2026-08-01" },
  mpsc_combine: { name: "MPSC Combine / Rajyaseva", min: 19, max: 38, cutoff: "2026-08-01" },
  mh_police: { name: "Maharashtra Police Bharti", min: 18, max: 28, cutoff: "2026-03-31" },
  neet_ug: { name: "NEET UG Medical", min: 17, max: 99, cutoff: "2026-12-31" },
};

const presetSel = document.getElementById("agePreset");
const dobInput = document.getElementById("ageDob");
const cutoffInput = document.getElementById("ageCutoff");
const minInput = document.getElementById("ageMin");
const maxInput = document.getElementById("ageMax");
const catSelect = document.getElementById("ageCategory");
const outBox = document.getElementById("ageResultBox");

function computeCalendarDiff(fromDate, toDate) {
  if (toDate < fromDate) return null;
  let years = toDate.getFullYear() - fromDate.getFullYear();
  let months = toDate.getMonth() - fromDate.getMonth();
  let days = toDate.getDate() - fromDate.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthEnd = new Date(toDate.getFullYear(), toDate.getMonth(), 0);
    days += prevMonthEnd.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  const totalDays = Math.floor((toDate - fromDate) / (1000 * 60 * 60 * 24));
  return { years, months, days, totalDays };
}

function update() {
  const dobStr = dobInput?.value;
  const cutStr = cutoffInput?.value;
  if (!dobStr || !cutStr) return;

  const dob = new Date(dobStr + "T00:00:00");
  const cut = new Date(cutStr + "T00:00:00");
  const diff = computeCalendarDiff(dob, cut);

  if (!diff) {
    outBox.innerHTML = `<div class="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-4 text-xs font-bold text-rose-700 dark:text-rose-300">Cut-off date must be on or after Date of Birth.</div>`;
    return;
  }

  const minAge = parseInt(minInput?.value || "18", 10);
  const baseMax = parseInt(maxInput?.value || "30", 10);
  const relaxYrs = parseInt(catSelect?.value || "0", 10);
  const effectiveMax = baseMax + relaxYrs;

  const aboveMin = diff.years > minAge || (diff.years === minAge);
  const withinMax =
    diff.years < effectiveMax ||
    (diff.years === effectiveMax && diff.months === 0 && diff.days === 0);

  let statusHtml = "";
  if (!aboveMin) {
    statusHtml = `<span class="rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 px-3 py-1 text-xs font-extrabold">⚠️ Under Minimum Age (Need ${minAge} years)</span>`;
  } else if (withinMax) {
    statusHtml = `<span class="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-3 py-1 text-xs font-extrabold">✅ ELIGIBLE under ${minAge}–${effectiveMax} yrs limit (Incl. +${relaxYrs} yr relaxation)</span>`;
  } else {
    statusHtml = `<span class="rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 px-3 py-1 text-xs font-extrabold">❌ Above Upper Limit (${effectiveMax} yrs max)</span>`;
  }

  const earliestDob = new Date(cut.getFullYear() - effectiveMax, cut.getMonth(), cut.getDate());
  const latestDob = new Date(cut.getFullYear() - minAge, cut.getMonth(), cut.getDate());
  const fmt = (d) => d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });

  outBox.innerHTML = `
    <div class="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5 space-y-4">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div class="text-xs font-bold text-slate-500">Exact Age on Cut-Off Date (${fmt(cut)})</div>
          <div class="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-0.5">
            ${diff.years} Years, ${diff.months} Months, ${diff.days} Days
          </div>
        </div>
        <div>${statusHtml}</div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs pt-2 border-t border-slate-200 dark:border-slate-800">
        <div class="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
          <div class="text-slate-500 font-semibold">Total Age in Days</div>
          <div class="font-extrabold text-sm mt-0.5">${diff.totalDays.toLocaleString("en-IN")} days</div>
        </div>
        <div class="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
          <div class="text-slate-500 font-semibold">Effective Age Limit</div>
          <div class="font-extrabold text-sm mt-0.5">${minAge} – ${effectiveMax} years</div>
        </div>
        <div class="rounded-xl bg-white dark:bg-slate-900 p-3 border border-slate-200 dark:border-slate-800">
          <div class="text-slate-500 font-semibold">Qualifying Birth Window</div>
          <div class="font-extrabold text-[11px] mt-0.5">${fmt(earliestDob)} to ${fmt(latestDob)}</div>
        </div>
      </div>
    </div>`;
}

presetSel?.addEventListener("change", () => {
  const p = PRESETS[presetSel.value];
  if (p) {
    minInput.value = p.min;
    maxInput.value = p.max;
    cutoffInput.value = p.cutoff;
  }
  update();
});

[dobInput, cutoffInput, minInput, maxInput, catSelect].forEach((el) => {
  el?.addEventListener("input", update);
  el?.addEventListener("change", update);
});

update();
