const searchInput = document.getElementById("examDirectorySearch");
const scopeButtons = document.querySelectorAll(".exam-scope-btn");
const cards = document.querySelectorAll("[data-exam-card]");
const countLabel = document.getElementById("examDirectoryCount");

let activeScope = "all";

function filterExams() {
  const q = (searchInput?.value || "").trim().toLowerCase();
  let visible = 0;
  cards.forEach((c) => {
    const scope = c.getAttribute("data-scope") || "";
    const text = c.getAttribute("data-search") || "";
    const okScope = activeScope === "all" || scope === activeScope;
    const okText = !q || text.includes(q);
    const show = okScope && okText;
    c.classList.toggle("hidden", !show);
    if (show) visible += 1;
  });
  if (countLabel) countLabel.textContent = `Showing ${visible} exam preset${visible === 1 ? "" : "s"}`;
}

searchInput?.addEventListener("input", filterExams);

scopeButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    activeScope = btn.dataset.scope || "all";
    scopeButtons.forEach((b) => {
      const on = b === btn;
      b.className = on
        ? "exam-scope-btn rounded-full bg-emerald-600 text-white px-3.5 py-1.5 text-xs font-extrabold"
        : "exam-scope-btn rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-300";
    });
    filterExams();
  });
});
