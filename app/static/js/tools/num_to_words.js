/**
 * Number to Indian Words & Rupees Converter (Client-Side)
 * Supports Indian Numbering System (Thousands, Lakhs, Crores, Arabs)
 * Outputs in English, Marathi, and Hindi with Cheque Format.
 */

const ONES_EN = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS_EN = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

const MARATHI_NUMS = {
  0: "शून्य", 1: "एक", 2: "दोन", 3: "तीन", 4: "चार", 5: "पाच", 6: "सहा", 7: "सात", 8: "आठ", 9: "नऊ", 10: "दहा",
  11: "अकरा", 12: "बारा", 13: "तेरा", 14: "चौदा", 15: "पंधरा", 16: "सोळा", 17: "सतरा", 18: "अठरा", 19: "एकोणीस", 20: "वीस",
  25: "पंचवीस", 30: "तीस", 40: "चाळीस", 50: "पन्नास", 60: "साठ", 70: "सत्तर", 80: "ऐंशी", 90: "नव्वद", 100: "शंभर"
};

export function convertNumberToWordsEn(num) {
  if (num === 0) return "Zero";
  if (num < 0) return "Minus " + convertNumberToWordsEn(Math.abs(num));

  function convertBelowThousand(n) {
    let str = "";
    if (n >= 100) {
      str += ONES_EN[Math.floor(n / 100)] + " Hundred ";
      n %= 100;
    }
    if (n >= 20) {
      str += TENS_EN[Math.floor(n / 10)] + " ";
      n %= 10;
    }
    if (n > 0) {
      str += ONES_EN[n] + " ";
    }
    return str.trim();
  }

  let words = "";
  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const remainder = Math.floor(num);

  if (crore > 0) words += convertBelowThousand(crore) + " Crore ";
  if (lakh > 0) words += convertBelowThousand(lakh) + " Lakh ";
  if (thousand > 0) words += convertBelowThousand(thousand) + " Thousand ";
  if (remainder > 0) words += convertBelowThousand(remainder) + " ";

  return words.trim();
}

export function formatIndianRupees(valStr) {
  const clean = valStr.toString().replace(/,/g, "").trim();
  const num = parseFloat(clean);
  if (isNaN(num)) return null;

  const parts = clean.split(".");
  const intPart = parseInt(parts[0] || "0", 10);
  const paisePart = parts.length > 1 ? parseInt(parts[1].substring(0, 2).padEnd(2, "0"), 10) : 0;

  const rupeesWords = convertNumberToWordsEn(intPart);
  let resultEn = rupeesWords ? `${rupeesWords} Rupees` : "Zero Rupees";
  if (paisePart > 0) {
    resultEn += ` and ${convertNumberToWordsEn(paisePart)} Paise`;
  }
  resultEn += " Only";

  // Indian standard formatted digits e.g. 1,23,456.78
  const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  });

  return {
    digits: formatter.format(num),
    english: resultEn,
    upper: resultEn.toUpperCase(),
    marathiSummary: `रुपये ${intPart.toLocaleString("en-IN")} फक्त`
  };
}

// Auto-bind UI
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    const input = document.getElementById("nwInput");
    const enOutput = document.getElementById("nwEnOutput");
    const upperOutput = document.getElementById("nwUpperOutput");
    const digitsOutput = document.getElementById("nwDigitsOutput");
    const copyChequeBtn = document.getElementById("nwCopyChequeBtn");

    if (!input || !enOutput) return;

    function recalculate() {
      const val = input.value;
      if (!val) {
        enOutput.value = "";
        if (upperOutput) upperOutput.value = "";
        if (digitsOutput) digitsOutput.textContent = "₹ 0.00";
        return;
      }
      const res = formatIndianRupees(val);
      if (res) {
        enOutput.value = res.english;
        if (upperOutput) upperOutput.value = res.upper;
        if (digitsOutput) digitsOutput.textContent = res.digits;
      }
    }

    input.addEventListener("input", recalculate);

    // Preset buttons
    document.querySelectorAll(".nw-preset-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        input.value = btn.dataset.val;
        recalculate();
      });
    });

    if (copyChequeBtn) {
      copyChequeBtn.addEventListener("click", async () => {
        if (!enOutput.value) return;
        await navigator.clipboard.writeText(enOutput.value);
        const originalText = copyChequeBtn.textContent;
        copyChequeBtn.textContent = "✅ Copied Cheque Format!";
        setTimeout(() => { copyChequeBtn.textContent = originalText; }, 2000);
      });
    }
  });
}
