/**
 * ToolBharat Typing Speed Test Engine (Client-Side)
 * Designed for Indian Typing Aspirants (GCC-TBC, MPSC, High Court Clerk, SSC CHSL)
 */

const PASSAGES = {
  en: [
    "India is a diverse country known for its rich cultural heritage, democratic traditions, and rapid technological advancement. From the Himalayan peaks in the north to the coastal regions in the south, the nation represents unity in diversity.",
    "Efficient keyboard typing is an essential digital skill for government examinations and office management. Regular practice helps students achieve high speed and accuracy required for GCC-TBC thirty and forty words per minute certification.",
    "Digital governance and administrative services in Maharashtra enable citizens to access public utilities transparently. Land records, online certificates, and examination portals have transformed public administration."
  ],
  mr: [
    "महाराष्ट्र हे भारतातील एक अग्रगण्य आणि पुरोगामी राज्य आहे. सह्याद्रीच्या डोंगररांगा, समृद्ध इतिहास आणि संतांची भूमी म्हणून या राज्याला विशेष ओळख लाभली आहे.",
    "शासकीय टंकलेखन परीक्षा आणि भरती प्रक्रियेमध्ये संगणक टायपिंगचा वेग आणि अचूकता अत्यंत महत्त्वाची ठरते. दररोज नियमित सराव केल्याने गती सुधारते."
  ],
  hi: [
    "भारत एक विशाल और सुंदर देश है जहां विभिन्न भाषाएं, धर्म और संस्कृतियां एक साथ फलती-फूलती हैं। यहां की एकता ही इसकी सबसे बड़ी ताकत है।",
    "सरकारी नौकरी की परीक्षाओं में टाइपिंग टेस्ट एक अनिवार्य चरण होता है। सही उंगलियों की स्थिति और एकाग्रता से अच्छी गति हासिल की जा सकती है।"
  ]
};

let targetText = "";
let timerInterval = null;
let timeLeft = 60;
let totalTime = 60;
let isRunning = false;
let startTime = null;

export function initTypingTest() {
  const langSelect = document.getElementById("ttLang");
  const timeSelect = document.getElementById("ttDuration");
  const passageEl = document.getElementById("ttPassage");
  const inputEl = document.getElementById("ttInput");
  const startBtn = document.getElementById("ttStartBtn");
  const resetBtn = document.getElementById("ttResetBtn");
  const timerBadge = document.getElementById("ttTimerBadge");
  const wpmBadge = document.getElementById("ttWpmBadge");
  const accBadge = document.getElementById("ttAccBadge");
  const resultCard = document.getElementById("ttResultCard");
  const resNetWpm = document.getElementById("ttResNetWpm");
  const resGrossWpm = document.getElementById("ttResGrossWpm");
  const resAcc = document.getElementById("ttResAcc");
  const resErrors = document.getElementById("ttResErrors");

  if (!passageEl || !inputEl) return;

  function loadPassage() {
    const lang = langSelect ? langSelect.value : "en";
    const list = PASSAGES[lang] || PASSAGES.en;
    targetText = list[Math.floor(Math.random() * list.length)];
    renderPassage("");
    inputEl.value = "";
    inputEl.disabled = true;
    if (resultCard) resultCard.classList.add("hidden");
  }

  function renderPassage(typed) {
    let html = "";
    for (let i = 0; i < targetText.length; i++) {
      const char = targetText[i];
      if (i < typed.length) {
        if (typed[i] === char) {
          html += `<span class="text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40">${escapeHtml(char)}</span>`;
        } else {
          html += `<span class="text-rose-600 dark:text-rose-400 bg-rose-100 dark:bg-rose-950/60 underline">${escapeHtml(char)}</span>`;
        }
      } else if (i === typed.length) {
        html += `<span class="bg-indigo-300 dark:bg-indigo-600 animate-pulse underline">${escapeHtml(char)}</span>`;
      } else {
        html += `<span>${escapeHtml(char)}</span>`;
      }
    }
    passageEl.innerHTML = html;
  }

  function escapeHtml(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function startTest() {
    loadPassage();
    totalTime = parseInt(timeSelect ? timeSelect.value : "60", 10);
    timeLeft = totalTime;
    isRunning = true;
    startTime = Date.now();
    inputEl.disabled = false;
    inputEl.value = "";
    inputEl.focus();
    if (startBtn) startBtn.disabled = true;

    clearInterval(timerInterval);
    timerInterval = setInterval(() => {
      timeLeft--;
      if (timerBadge) timerBadge.textContent = `${timeLeft}s`;
      calculateStats();
      if (timeLeft <= 0) {
        finishTest();
      }
    }, 1000);
  }

  function calculateStats() {
    const typed = inputEl.value;
    const elapsedMinutes = (Date.now() - startTime) / 60000 || 0.001;
    const grossWpm = Math.round((typed.length / 5) / elapsedMinutes);

    let errors = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] !== targetText[i]) errors++;
    }

    const netWpm = Math.max(0, Math.round(grossWpm - (errors / elapsedMinutes)));
    const acc = typed.length > 0 ? Math.max(0, Math.round(((typed.length - errors) / typed.length) * 100)) : 100;

    if (wpmBadge) wpmBadge.textContent = `${netWpm} WPM`;
    if (accBadge) accBadge.textContent = `${acc}% ACC`;

    return { grossWpm, netWpm, acc, errors };
  }

  function finishTest() {
    clearInterval(timerInterval);
    isRunning = false;
    inputEl.disabled = true;
    if (startBtn) startBtn.disabled = false;
    const stats = calculateStats();

    if (resultCard) {
      resultCard.classList.remove("hidden");
      if (resNetWpm) resNetWpm.textContent = `${stats.netWpm} WPM`;
      if (resGrossWpm) resGrossWpm.textContent = `${stats.grossWpm} WPM`;
      if (resAcc) resAcc.textContent = `${stats.acc}%`;
      if (resErrors) resErrors.textContent = `${stats.errors}`;
    }
  }

  inputEl.addEventListener("input", () => {
    if (!isRunning) return;
    renderPassage(inputEl.value);
    calculateStats();
    if (inputEl.value.length >= targetText.length) {
      finishTest();
    }
  });

  if (startBtn) startBtn.addEventListener("click", startTest);
  if (resetBtn) resetBtn.addEventListener("click", () => {
    clearInterval(timerInterval);
    isRunning = false;
    if (startBtn) startBtn.disabled = false;
    loadPassage();
    if (timerBadge) timerBadge.textContent = `${timeSelect ? timeSelect.value : "60"}s`;
    if (wpmBadge) wpmBadge.textContent = "0 WPM";
    if (accBadge) accBadge.textContent = "100% ACC";
  });

  if (langSelect) langSelect.addEventListener("change", loadPassage);

  // Initial load
  loadPassage();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initTypingTest);
}
