function formatMoney(amount) {
  return new Intl.NumberFormat("en-UG", {
    style: "currency",
    currency: business.currency || "UGX",
    maximumFractionDigits: 0
  }).format(Number(amount) || 0);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#039;"
  }[character]));
}

function loadInvoice() {
  const savedDraft = localStorage.getItem("sme360_invoice_draft");
  const invoice = savedDraft ? JSON.parse(savedDraft) : sampleInvoice;

  document.getElementById("businessName").textContent = business.name;
  document.getElementById("businessAddress").textContent = business.address || "";
  document.getElementById("businessPhone").textContent = business.phone || "";
  document.getElementById("businessEmail").textContent = business.email || "";

  document.getElementById("invoiceNo").textContent = invoice.invoiceNo;
  document.getElementById("invoiceDate").textContent = invoice.date;
  document.getElementById("dueDate").textContent = invoice.dueDate;

  const customer = invoice.supplier || {};
  document.getElementById("supplierName").textContent = customer.name || "";
  document.getElementById("supplierAddress").textContent = customer.address || "";
  document.getElementById("supplierPhone").textContent = customer.phone || "";
  document.getElementById("supplierEmail").textContent = customer.email || "";

  const items = invoice.items || [];
  let subtotal = 0;

  document.getElementById("invoiceItems").innerHTML = items.map((item, index) => {
    const quantity = Number(item.quantity) || 0;
    const price = Number(item.price) || 0;
    const amount = quantity * price;
    subtotal += amount;

    return `<tr>
      <td>${index + 1}</td>
      <td>${escapeHTML(item.name)}</td>
      <td>${quantity}</td>
      <td>${formatMoney(price)}</td>
      <td>${formatMoney(amount)}</td>
    </tr>`;
  }).join("");

  const discount = Number(invoice.discount) || 0;
  const taxableAmount = Math.max(0, subtotal - discount);
  const tax = taxableAmount * (Number(invoice.taxRate) || 0) / 100;
  const total = taxableAmount + tax;

  document.getElementById("subtotal").textContent = formatMoney(subtotal);
  document.getElementById("discount").textContent = formatMoney(discount);
  document.getElementById("tax").textContent = formatMoney(tax);
  document.getElementById("grandTotal").textContent = formatMoney(total);
  document.getElementById("invoiceNotes").textContent = invoice.notes || "";
}

function printInvoice() {
  window.print();
}

async function downloadPDF() {
  // Opens the browser's print dialog; choose "Save as PDF".
  window.print();
}

function sendWhatsApp() {
  const invoiceNo = document.getElementById("invoiceNo").textContent;
  const total = document.getElementById("grandTotal").textContent;
  const customer = document.getElementById("supplierName").textContent;
  const message = `Invoice ${invoiceNo} for ${customer}. Total: ${total}.`;

  window.open(`https://wa.me/?text=${encodeURIComponent(message)}`, "_blank");
}

document.addEventListener("DOMContentLoaded", loadInvoice);