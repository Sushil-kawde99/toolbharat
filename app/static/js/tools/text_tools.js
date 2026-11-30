/**
 * ToolBharat Word Counter & Text Transform Tools (Client-Side)
 */

export function initTextTools() {
  const input = document.getElementById("wtInput");
  const wordsEl = document.getElementById("wtWords");
  const charsEl = document.getElementById("wtChars");
  const charsNoSpaceEl = document.getElementById("wtCharsNoSpace");
  const sentencesEl = document.getElementById("wtSentences");
  const paragraphsEl = document.getElementById("wtParagraphs");
  const readingTimeEl = document.getElementById("wtReadingTime");
  const copyBtn = document.getElementById("wtCopyBtn");
  const clearBtn = document.getElementById("wtClearBtn");

  if (!input) return;

  function updateStats() {
    const text = input.value;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const chars = text.length;
    const charsNoSpace = text.replace(/\s/g, "").length;
    const sentences = text.trim() ? (text.match(/[\w|\)][.?!]+(\s|$)/g) || []).length || (text.trim().length > 0 ? 1 : 0) : 0;
    const paragraphs = text.trim() ? text.split(/\n+/).filter(p => p.trim().length > 0).length : 0;
    const readingTime = Math.ceil(words / 200); // 200 wpm avg reading speed

    if (wordsEl) wordsEl.textContent = words;
    if (charsEl) charsEl.textContent = chars;
    if (charsNoSpaceEl) charsNoSpaceEl.textContent = charsNoSpace;
    if (sentencesEl) sentencesEl.textContent = sentences;
    if (paragraphsEl) paragraphsEl.textContent = paragraphs;
    if (readingTimeEl) readingTimeEl.textContent = `${readingTime} min`;
  }

  input.addEventListener("input", updateStats);

  // Transformations
  document.getElementById("wtUpper")?.addEventListener("click", () => {
    input.value = input.value.toUpperCase();
    updateStats();
  });

  document.getElementById("wtLower")?.addEventListener("click", () => {
    input.value = input.value.toLowerCase();
    updateStats();
  });

  document.getElementById("wtTitle")?.addEventListener("click", () => {
    input.value = input.value.toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
    updateStats();
  });

  document.getElementById("wtSentence")?.addEventListener("click", () => {
    input.value = input.value.toLowerCase().replace(/(^\s*\w|[.?!]\s*\w)/g, c => c.toUpperCase());
    updateStats();
  });

  document.getElementById("wtSlug")?.addEventListener("click", () => {
    input.value = input.value.toLowerCase().trim().replace(/[\s\W-]+/g, "-");
    updateStats();
  });

  document.getElementById("wtCleanSpaces")?.addEventListener("click", () => {
    input.value = input.value.replace(/[ \t]+/g, " ").trim();
    updateStats();
  });

  if (copyBtn) {
    copyBtn.addEventListener("click", async () => {
      if (!input.value) return;
      await navigator.clipboard.writeText(input.value);
      const orig = copyBtn.textContent;
      copyBtn.textContent = "✅ Copied!";
      setTimeout(() => { copyBtn.textContent = orig; }, 2000);
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", () => {
      input.value = "";
      updateStats();
    });
  }

  updateStats();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initTextTools);
}
