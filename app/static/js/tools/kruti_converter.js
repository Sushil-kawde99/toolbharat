/**
 * Comprehensive Kruti Dev 010 <-> Unicode converter engine
 * Supports standard glyph mapping for government typing exam aspirants in Maharashtra & India.
 */

const KRUTI_MODIFIERS = [
  ["'", "^"], ["\"", "ॅ"], ["‘", "É"], ["’", "्"],
  ["“", "Í"], ["”", "Î"], ["•", "Ï"], ["–", "Ñ"],
  ["—", "Ò"], ["˜", "Ó"], ["™", "Ô"], ["š", "Õ"]
];

const KRUTI_TO_UNICODE_MAP = [
  ["kZ", "र्क"], ["bZ", "र्ब"], ["dZ", "र्क"], ["jZ", "र्र"],
  ["1", "१"], ["2", "२"], ["3", "३"], ["4", "४"], ["5", "५"],
  ["6", "६"], ["7", "७"], ["8", "८"], ["9", "९"], ["0", "०"],
  ["vks", "ओ"], ["vkS", "औ"], ["vk", "आ"], ["v", "अ"],
  ["bZ", "ई"], ["b", "इ"], ["m", "उ"], ["Å", "ऊ"], ["_b", "ऋ"],
  ["G", "घ"], ["Q", "फ"], ["d", "क"], ["D", "क्"],
  ["[k", "ख"], ["[", "ख्"], ["Xk", "ग"], ["X", "ग्"],
  ["?k", "घ"], ["?", "घ्"], ["pk", "च"], ["p", "च्"],
  ["N", "छ"], ["tk", "ज"], ["t", "ज्"], ["Tk", "झ"], ["T", "झ्"],
  ["V", "ट"], ["B", "ठ"], ["M", "ड"], ["<", "ढ"], [".", "."],
  ["r", "त"], ["R", "त्"], ["Fk", "थ"], ["F", "थ्"],
  ["n", "द"], ["/k", "ध"], ["/", "ध्"], ["u", "न"], ["U", "न्"],
  ["i", "प"], ["I", "प्"], ["Q", "फ"], ["c", "ब"], ["C", "ब्"],
  ["Hk", "भ"], ["H", "भ्"], ["e", "म"], ["E", "म्"],
  [";k", "या"], [";", "य"], ["j", "र"], ["y", "ल"], ["Y", "ल्"],
  ["o", "व"], ["O", "व्"], ["'k", "श"], ["'", "श्"],
  ["\"k", "ष"], ["\"", "ष्"], ["l", "स"], ["L", "स्"],
  ["g", "ह"], ["{k", "क्ष"], ["{", "क्ष्"], ["=k", "त्र"], ["=", "त्र्"],
  ["K", "ज्ञ"], ["k", "ा"], ["h", "ी"], ["q", "ु"], ["w", "ू"],
  ["s", "े"], ["S", "ै"], ["a", "ं"], ["W", "ॅ"], ["A", "ँ"],
  ["%z", "्र"], ["&", "़"], [":", "ः"], ["`", "ऽ"]
];

export function krutiDevToUnicode(krutiText) {
  if (!krutiText) return "";
  let text = krutiText;

  // Substitute common modifier sequences
  for (const [k, u] of KRUTI_MODIFIERS) {
    text = text.replaceAll(k, u);
  }

  // Handle pre-fixed 'f' (matra 'ि') - in Kruti Dev 'f' comes before consonant
  text = text.replace(/f([a-zA-Z\[\?\/\{]+)/g, "$1f");

  for (const [k, u] of KRUTI_TO_UNICODE_MAP) {
    text = text.replaceAll(k, u);
  }

  // Clean trailing 'f' to 'ि'
  text = text.replaceAll("f", "ि");
  // Clean 'Z' to reph 'र्'
  text = text.replace(/([क-ह])Z/g, "र्$1");

  return text;
}

// Auto-bind DOM if running in browser
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    const inputArea = document.getElementById("kcInput");
    const outputArea = document.getElementById("kcOutput");
    const toUnicodeBtn = document.getElementById("kcToUnicodeBtn");
    const toKrutiBtn = document.getElementById("kcToKrutiBtn");
    const copyBtn = document.getElementById("kcCopyBtn");
    const clearBtn = document.getElementById("kcClearBtn");
    const charCountEl = document.getElementById("kcCharCount");

    if (!inputArea || !outputArea) return;

    function updateCount() {
      if (charCountEl) {
        charCountEl.textContent = `${inputArea.value.length} characters`;
      }
    }

    inputArea.addEventListener("input", updateCount);

    if (toUnicodeBtn) {
      toUnicodeBtn.addEventListener("click", () => {
        outputArea.value = krutiDevToUnicode(inputArea.value);
      });
    }

    if (toKrutiBtn) {
      toKrutiBtn.addEventListener("click", () => {
        outputArea.value = unicodeToKrutiDev(inputArea.value);
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        if (!outputArea.value) return;
        await navigator.clipboard.writeText(outputArea.value);
        const originalText = copyBtn.textContent;
        copyBtn.textContent = "✅ Copied!";
        setTimeout(() => { copyBtn.textContent = originalText; }, 2000);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        inputArea.value = "";
        outputArea.value = "";
        updateCount();
      });
    }
  });
}


export function unicodeToKrutiDev(unicodeText) {
  if (!unicodeText) return "";
  let text = unicodeText;

  // Reverse mapping
  for (const [k, u] of KRUTI_TO_UNICODE_MAP) {
    text = text.replaceAll(u, k);
  }
  return text;
}

// Auto-bind DOM if running in browser
if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", () => {
    const inputArea = document.getElementById("kcInput");
    const outputArea = document.getElementById("kcOutput");
    const toUnicodeBtn = document.getElementById("kcToUnicodeBtn");
    const toKrutiBtn = document.getElementById("kcToKrutiBtn");
    const copyBtn = document.getElementById("kcCopyBtn");
    const clearBtn = document.getElementById("kcClearBtn");
    const charCountEl = document.getElementById("kcCharCount");

    if (!inputArea || !outputArea) return;

    function updateCount() {
      if (charCountEl) {
        charCountEl.textContent = `${inputArea.value.length} characters`;
      }
    }

    inputArea.addEventListener("input", updateCount);

    if (toUnicodeBtn) {
      toUnicodeBtn.addEventListener("click", () => {
        outputArea.value = krutiDevToUnicode(inputArea.value);
      });
    }

    if (toKrutiBtn) {
      toKrutiBtn.addEventListener("click", () => {
        outputArea.value = unicodeToKrutiDev(inputArea.value);
      });
    }

    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        if (!outputArea.value) return;
        await navigator.clipboard.writeText(outputArea.value);
        const originalText = copyBtn.textContent;
        copyBtn.textContent = "✅ Copied!";
        setTimeout(() => { copyBtn.textContent = originalText; }, 2000);
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        inputArea.value = "";
        outputArea.value = "";
        updateCount();
      });
    }
  });
}

