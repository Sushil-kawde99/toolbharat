/**
 * ToolBharat Indian HR & Employee Calculators (Client-Side)
 * 1. HRA Tax Exemption (Sec 10(13A))
 * 2. Gratuity (Payment of Gratuity Act 1972)
 * 3. EPF Corpus Growth
 * 4. Notice Period Buyout
 */

export function initHrCalcs() {
  // Tabs
  const tabBtns = document.querySelectorAll(".hr-tab-btn");
  const tabPanels = document.querySelectorAll(".hr-panel");

  tabBtns.forEach(btn => {
    btn.addEventListener("click", () => {
      tabBtns.forEach(b => {
        b.classList.remove("border-indigo-600", "text-indigo-600", "dark:text-indigo-400");
        b.classList.add("border-transparent", "text-slate-500");
      });
      btn.classList.add("border-indigo-600", "text-indigo-600", "dark:text-indigo-400");
      btn.classList.remove("border-transparent", "text-slate-500");

      const target = btn.dataset.tab;
      tabPanels.forEach(panel => {
        if (panel.id === target) {
          panel.classList.remove("hidden");
        } else {
          panel.classList.add("hidden");
        }
      });
    });
  });

  // 1. HRA Calculator
  const hraBasic = document.getElementById("hraBasic");
  const hraReceived = document.getElementById("hraReceived");
  const hraRent = document.getElementById("hraRent");
  const hraMetro = document.getElementById("hraMetro");
  const hraExemptEl = document.getElementById("hraExempt");
  const hraTaxableEl = document.getElementById("hraTaxable");

  function calcHra() {
    const basic = parseFloat(hraBasic?.value || 0);
    const hra = parseFloat(hraReceived?.value || 0);
    const rent = parseFloat(hraRent?.value || 0);
    const isMetro = hraMetro?.checked;

    const condition1 = hra;
    const condition2 = Math.max(0, rent - (0.10 * basic));
    const condition3 = isMetro ? (0.50 * basic) : (0.40 * basic);

    const exempt = Math.min(condition1, condition2, condition3);
    const taxable = Math.max(0, hra - exempt);

    if (hraExemptEl) hraExemptEl.textContent = `₹ ${Math.round(exempt).toLocaleString("en-IN")}`;
    if (hraTaxableEl) hraTaxableEl.textContent = `₹ ${Math.round(taxable).toLocaleString("en-IN")}`;
  }

  [hraBasic, hraReceived, hraRent, hraMetro].forEach(el => el?.addEventListener("input", calcHra));

  // 2. Gratuity Calculator: (15 * Basic * Tenure) / 26
  const gratBasic = document.getElementById("gratBasic");
  const gratTenure = document.getElementById("gratTenure");
  const gratResultEl = document.getElementById("gratResult");

  function calcGratuity() {
    const basic = parseFloat(gratBasic?.value || 0);
    const tenure = parseFloat(gratTenure?.value || 0);

    let amount = 0;
    if (tenure >= 5) {
      amount = (15 * basic * tenure) / 26;
      amount = Math.min(2000000, amount); // Govt tax-free ceiling 20 Lakhs
    }

    if (gratResultEl) {
      gratResultEl.textContent = `₹ ${Math.round(amount).toLocaleString("en-IN")}`;
    }
  }

  [gratBasic, gratTenure].forEach(el => el?.addEventListener("input", calcGratuity));

  // 3. Notice Period Buyout: (Gross Salary / 30) * Days
  const npGross = document.getElementById("npGross");
  const npDays = document.getElementById("npDays");
  const npResultEl = document.getElementById("npResult");

  function calcNotice() {
    const gross = parseFloat(npGross?.value || 0);
    const days = parseFloat(npDays?.value || 0);
    const buyout = (gross / 30) * days;
    if (npResultEl) npResultEl.textContent = `₹ ${Math.round(buyout).toLocaleString("en-IN")}`;
  }

  [npGross, npDays].forEach(el => el?.addEventListener("input", calcNotice));

  // Initial runs
  calcHra();
  calcGratuity();
  calcNotice();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initHrCalcs);
}
