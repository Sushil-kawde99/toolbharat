/**
 * Shared Indian Rupee formatting & Income Tax calculation engine driven by rates.json.
 */

export function formatINR(amount, decimals = 0) {
  const num = Number(amount);
  if (!Number.isFinite(num)) return "₹0";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatCompactINR(amount) {
  const num = Number(amount) || 0;
  if (Math.abs(num) >= 10000000) return `₹${(num / 10000000).toFixed(2)} Cr`;
  if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(2)} L`;
  return formatINR(num, 0);
}

export function readRatesJsonScript(elementId = "tbRatesData") {
  const el = document.getElementById(elementId);
  if (!el) return null;
  try {
    return JSON.parse(el.textContent || "{}");
  } catch (_) {
    return null;
  }
}

function calcProgressiveSlabs(taxableIncome, slabs) {
  let remainingStart = 0;
  let tax = 0;
  for (const s of slabs) {
    const cap = s.upto == null ? Infinity : Number(s.upto);
    if (taxableIncome > remainingStart) {
      const slice = Math.min(taxableIncome, cap) - remainingStart;
      if (slice > 0) tax += slice * (Number(s.rate) / 100);
    }
    remainingStart = cap;
    if (taxableIncome <= cap) break;
  }
  return Math.max(0, tax);
}

export function computeRegimeTax({
  grossIncome,
  regimeConfig,
  slabs,
  deductions = 0,
  isSalaried = true,
  cessPct = 4,
  isNewRegime = true,
}) {
  const stdDed = isSalaried ? Number(regimeConfig.standard_deduction || 0) : 0;
  const totalDed = stdDed + (isNewRegime ? 0 : Math.max(0, Number(deductions) || 0));
  const taxable = Math.max(0, Number(grossIncome) - totalDed);
  let slabTax = calcProgressiveSlabs(taxable, slabs);
  let rebate87a = 0;

  const rebateLimit = Number(regimeConfig.rebate_87a_limit || 0);
  if (taxable <= rebateLimit) {
    rebate87a = slabTax;
    slabTax = 0;
  } else if (isNewRegime && rebateLimit > 0 && taxable > rebateLimit) {
    // Marginal relief under New Regime Section 87A
    const excessOverLimit = taxable - rebateLimit;
    if (slabTax > excessOverLimit) {
      rebate87a = slabTax - excessOverLimit;
      slabTax = excessOverLimit;
    }
  }

  const cess = slabTax * (Number(cessPct || 4) / 100);
  const netTax = Math.round(slabTax + cess);
  return {
    grossIncome: Number(grossIncome),
    standardDeduction: stdDed,
    chapter6Deductions: isNewRegime ? 0 : Math.max(0, Number(deductions) || 0),
    taxableIncome: taxable,
    slabTax: Math.round(slabTax + rebate87a),
    rebate87a: Math.round(rebate87a),
    cess: Math.round(cess),
    netTax,
  };
}
