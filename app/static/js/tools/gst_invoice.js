/**
 * ToolBharat GST Invoice + UPI QR Code Generator (Client-Side)
 * Auto splits CGST/SGST vs IGST, calculates HSN totals, and generates live UPI QR code.
 */

let items = [
  { desc: "Web Development / Consulting Services", hsn: "998314", qty: 1, rate: 10000, gstRate: 18 }
];

export function initGstInvoice() {
  const itemsContainer = document.getElementById("invItemsContainer");
  const addItemBtn = document.getElementById("invAddItemBtn");
  const subtotalEl = document.getElementById("invSubtotal");
  const cgstRow = document.getElementById("invCgstRow");
  const cgstEl = document.getElementById("invCgst");
  const sgstRow = document.getElementById("invSgstRow");
  const sgstEl = document.getElementById("invSgst");
  const igstRow = document.getElementById("invIgstRow");
  const igstEl = document.getElementById("invIgst");
  const grandTotalEl = document.getElementById("invGrandTotal");
  const upiIdInput = document.getElementById("invUpiId");
  const qrContainer = document.getElementById("invQrCode");
  const printBtn = document.getElementById("invPrintBtn");
  const isInterstateCheck = document.getElementById("invIsInterstate");

  if (!itemsContainer) return;

  function renderItems() {
    itemsContainer.innerHTML = "";
    items.forEach((item, idx) => {
      const row = document.createElement("div");
      row.className = "grid grid-cols-12 gap-2 items-center text-xs py-2 border-b border-slate-100 dark:border-slate-800";
      row.innerHTML = `
        <div class="col-span-5">
          <input type="text" value="${escapeHtml(item.desc)}" placeholder="Item description" data-idx="${idx}" data-field="desc" class="inv-field w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-bold" />
        </div>
        <div class="col-span-2">
          <input type="text" value="${escapeHtml(item.hsn)}" placeholder="HSN" data-idx="${idx}" data-field="hsn" class="inv-field w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-mono" />
        </div>
        <div class="col-span-1">
          <input type="number" min="1" value="${item.qty}" data-idx="${idx}" data-field="qty" class="inv-field w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-center font-bold" />
        </div>
        <div class="col-span-2">
          <input type="number" step="0.01" value="${item.rate}" data-idx="${idx}" data-field="rate" class="inv-field w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 font-bold" />
        </div>
        <div class="col-span-1">
          <select data-idx="${idx}" data-field="gstRate" class="inv-field w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-1 py-1.5 font-bold">
            <option value="0" ${item.gstRate === 0 ? "selected" : ""}>0%</option>
            <option value="5" ${item.gstRate === 5 ? "selected" : ""}>5%</option>
            <option value="12" ${item.gstRate === 12 ? "selected" : ""}>12%</option>
            <option value="18" ${item.gstRate === 18 ? "selected" : ""}>18%</option>
            <option value="28" ${item.gstRate === 28 ? "selected" : ""}>28%</option>
          </select>
        </div>
        <div class="col-span-1 text-center">
          <button type="button" data-idx="${idx}" class="inv-del-btn text-rose-500 hover:text-rose-700 font-bold">✕</button>
        </div>
      `;
      itemsContainer.appendChild(row);
    });

    attachItemEvents();
    recalculate();
  }

  function escapeHtml(s) {
    return (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function attachItemEvents() {
    itemsContainer.querySelectorAll(".inv-field").forEach(el => {
      el.addEventListener("input", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        const field = e.target.dataset.field;
        let val = e.target.value;
        if (field === "qty" || field === "rate" || field === "gstRate") {
          val = parseFloat(val) || 0;
        }
        items[idx][field] = val;
        recalculate();
      });
    });

    itemsContainer.querySelectorAll(".inv-del-btn").forEach(el => {
      el.addEventListener("click", (e) => {
        const idx = parseInt(e.target.dataset.idx, 10);
        if (items.length > 1) {
          items.splice(idx, 1);
          renderItems();
        }
      });
    });
  }

  function recalculate() {
    let subtotal = 0;
    let totalTax = 0;

    items.forEach(it => {
      const taxable = (it.qty || 1) * (it.rate || 0);
      subtotal += taxable;
      totalTax += taxable * ((it.gstRate || 0) / 100);
    });

    const isInterstate = isInterstateCheck ? isInterstateCheck.checked : false;

    if (subtotalEl) subtotalEl.textContent = `₹ ${subtotal.toFixed(2)}`;

    if (isInterstate) {
      if (cgstRow) cgstRow.classList.add("hidden");
      if (sgstRow) sgstRow.classList.add("hidden");
      if (igstRow) igstRow.classList.remove("hidden");
      if (igstEl) igstEl.textContent = `₹ ${totalTax.toFixed(2)}`;
    } else {
      if (cgstRow) cgstRow.classList.remove("hidden");
      if (sgstRow) sgstRow.classList.remove("hidden");
      if (igstRow) igstRow.classList.add("hidden");
      if (cgstEl) cgstEl.textContent = `₹ ${(totalTax / 2).toFixed(2)}`;
      if (sgstEl) sgstEl.textContent = `₹ ${(totalTax / 2).toFixed(2)}`;
    }

    const grandTotal = subtotal + totalTax;
    if (grandTotalEl) grandTotalEl.textContent = `₹ ${grandTotal.toFixed(2)}`;

    updateUpiQr(grandTotal);
  }

  function updateUpiQr(amount) {
    if (!qrContainer) return;
    const upiId = upiIdInput ? upiIdInput.value.trim() : "";
    if (!upiId) {
      qrContainer.innerHTML = `<span class="text-xs text-slate-400">Enter UPI ID to generate QR</span>`;
      return;
    }

    const companyName = (document.getElementById("invMyCompany")?.value || "ToolBharat Merchant").trim();
    const upiUrl = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(companyName)}&am=${amount.toFixed(2)}&cu=INR`;

    qrContainer.innerHTML = "";
    if (window.QRCode) {
      new window.QRCode(qrContainer, {
        text: upiUrl,
        width: 100,
        height: 100,
        colorDark: "#0f172a",
        colorLight: "#ffffff",
        correctLevel: window.QRCode.CorrectLevel.M
      });
    }
  }

  if (addItemBtn) {
    addItemBtn.addEventListener("click", () => {
      items.push({ desc: "", hsn: "", qty: 1, rate: 0, gstRate: 18 });
      renderItems();
    });
  }

  if (isInterstateCheck) isInterstateCheck.addEventListener("change", recalculate);
  if (upiIdInput) upiIdInput.addEventListener("input", recalculate);

  if (printBtn) {
    printBtn.addEventListener("click", () => {
      window.print();
    });
  }

  renderItems();
}

if (typeof document !== "undefined") {
  document.addEventListener("DOMContentLoaded", initGstInvoice);
}
