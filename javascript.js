// javascript.js
// SME360 front-end logic. Data is stored in localStorage for the prototype.

const STORAGE_KEY = "sme360_data_v1";
const EXPIRY_STORAGE_KEY = "sme360_expiry_items_v1";
let db = loadData();
let expiryItems = loadExpiryItems();
let salePaymentInProgress = false;

function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function loadData() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try { return JSON.parse(saved); } catch (e) {}
  }
  const initial = clone(SME360_DEFAULT_DATA);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(initial));
  return initial;
}

function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
}

function loadExpiryItems() {
  try {
    const saved = JSON.parse(localStorage.getItem(EXPIRY_STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch (e) {
    return [];
  }
}

function saveExpiryItems() {
  localStorage.setItem(EXPIRY_STORAGE_KEY, JSON.stringify(expiryItems));
}

function money(value) {
  return "UGX " + Number(value || 0).toLocaleString("en-UG");
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function isToday(dateString) {
  return String(dateString).slice(0, 10) === todayKey();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#039;"
  }[c]));
}

function uid(prefix) {
  return prefix + Date.now() + Math.floor(Math.random() * 1000);
}

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function findAskedProduct(question) {
  const normalizedQuestion = normalizeText(question);
  let bestMatch = null;
  let bestLength = 0;

  db.products.forEach(product => {
    const normalizedName = normalizeText(product.name);
    if (!normalizedName) return;
    const nameParts = normalizedName.split(" ");
    const exactMatch = normalizedQuestion.includes(normalizedName);
    const firstWordMatch = nameParts.length > 1 &&
      normalizedQuestion.split(" ").some(word => word === nameParts[0]);

    if (exactMatch || firstWordMatch) {
      const score = exactMatch ? normalizedName.length : normalizedName.split(" ")[0].length;
      if (score > bestLength) {
        bestMatch = product;
        bestLength = score;
      }
    }
  });

  return bestMatch;
}

function answerPriceQuestion(question) {
  const normalized = normalizeText(question);
  if (/^(hi|hello|hey)\b/.test(normalized)) {
    return "Hello! Ask me for a product price, stock, or quantity total.";
  }
  if (/\b(all|list|products|inventory)\b/.test(normalized) &&
      /\b(price|prices|list|show|what)\b/.test(normalized)) {
    if (!db.products.length) return "Your inventory is empty. Add a product first.";
    return "Here are the current inventory prices:<br>" +
      db.products.map(p => `• ${escapeHtml(p.name)} — ${money(p.price)}`).join("<br>");
  }

  const product = findAskedProduct(question);
  if (!product) {
    const asked = db.products.map(p => escapeHtml(p.name)).join(", ");
    return asked
      ? `I could not find that product. Available products: ${asked}.`
      : "I could not find that product because your inventory is empty.";
  }

  const quantityMatch = normalized.match(/(?:^|\s)(\d+)\s*(?:x|pieces?|units?|bags?|litres?|liters?|kgs?|kilograms?)?\s*(?:of\s*)?/) ||
    normalized.match(/\b(?:for|buy|need)\s+(\d+)\b/);
  const quantity = quantityMatch ? Number(quantityMatch[1]) : null;

  if (/\b(stock|available|availability|many)\b/.test(normalized)) {
    return `${escapeHtml(product.name)} has ${product.stock} units in stock. The current price is ${money(product.price)} per unit.`;
  }
  if (quantity && quantity > 0) {
    const total = quantity * Number(product.price);
    return `${quantity} ${escapeHtml(product.name)} will cost ${money(total)} (${money(product.price)} each).`;
  }
  return `The current selling price of ${escapeHtml(product.name)} is ${money(product.price)} per unit.`;
}

function appendAgentMessage(containerId, text, role) {
  const container = document.getElementById(containerId);
  const message = document.createElement("div");
  message.className = `agent-message ${role}`;
  message.innerHTML = role === "assistant"
    ? `<strong>Price Agent</strong><div>${text}</div>`
    : `<div>${escapeHtml(text)}</div>`;
  container.appendChild(message);
  container.scrollTop = container.scrollHeight;
}

function askPriceAgent(question, containerId) {
  const cleanQuestion = String(question || "").trim();
  if (!cleanQuestion) return;
  appendAgentMessage(containerId, cleanQuestion, "user");
  appendAgentMessage(containerId, answerPriceQuestion(cleanQuestion), "assistant");
}

function showToast(message) {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.classList.remove("hidden");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.add("hidden"), 3500);
}

function openModal(id) {
  document.getElementById(id).classList.remove("hidden");
}

function closeModal(id) {
  document.getElementById(id).classList.add("hidden");
}

function renderAll() {
  renderDashboard();
  renderSales();
  renderExpenses();
  renderCustomers();
  renderInventory();
  renderExpiryTracker();
  renderReports();
  renderPredictions();
  renderNotifications();
  populateSaleProducts();
  populateSaleCustomers();
  document.getElementById("businessName").textContent = db.business.name;
  runStockAlerts();
}

function renderDashboard() {
  const sales = db.sales.filter(s => isToday(s.date));
  const expenses = db.expenses.filter(e => isToday(e.date));
  const salesTotal = sales.reduce((sum, s) => sum + Number(s.total), 0);
  const expenseTotal = expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const paidToday = sales.reduce((sum, s) => sum + Number(s.paid), 0);
  const profit = salesTotal - expenseTotal;
  const credit = db.customers.reduce((sum, c) => sum + Number(c.balance), 0);

  document.getElementById("todaySales").textContent = money(salesTotal);
  document.getElementById("todayExpenses").textContent = money(expenseTotal);
  document.getElementById("todayProfit").textContent = money(profit);
  document.getElementById("outstandingCredit").textContent = money(credit);

  const debtors = db.customers
    .filter(customer => Number(customer.balance) > 0)
    .sort((a, b) => Number(b.balance) - Number(a.balance));
  document.getElementById("dashboardDebtReminders").innerHTML = debtors.length
    ? debtors.map(customer => `<div class="debt-reminder">
        <div>
          <strong>${escapeHtml(customer.name)}</strong>
          <small>${escapeHtml(customer.phone || "No phone number")}</small>
        </div>
        <strong class="low">${money(customer.balance)}</strong>
        <button class="small-btn pay-customer" data-id="${escapeHtml(customer.id)}">Record payment</button>
      </div>`).join("")
    : `<div class="empty">No outstanding customer debts to follow up.</div>`;

  const low = db.products.filter(p => Number(p.stock) <= Number(p.threshold));
  document.getElementById("dashboardLowStock").innerHTML = low.length
    ? low.map(p => `<div class="notification-item">
        <strong>${escapeHtml(p.name)}</strong>
        <span class="low">${p.stock} units remaining</span>
        <small>Alert level: ${p.threshold}</small>
      </div>`).join("")
    : `<div class="empty">No products are below their alert levels.</div>`;

  const tx = [
    ...db.sales.map(s => ({type:"Sale", amount:s.total, date:s.date, label:s.productName})),
    ...db.expenses.map(e => ({type:"Expense", amount:e.amount, date:e.date, label:e.description})),
    ...db.payments.map(p => ({type:"Payment", amount:p.amount, date:p.date, label:getCustomerName(p.customerId)}))
  ].sort((a,b) => new Date(b.date) - new Date(a.date)).slice(0, 7);

  document.getElementById("recentTransactions").innerHTML = tx.length
    ? tx.map(t => `<div class="notification-item">
        <strong>${escapeHtml(t.type)} — ${escapeHtml(t.label)}</strong>
        <span>${money(t.amount)}</span>
        <small>${new Date(t.date).toLocaleString()}</small>
      </div>`).join("")
    : `<div class="empty">No transactions yet.</div>`;
}
function renderSales() {
  const rows = [...db.sales].sort(
    (a, b) => new Date(b.date) - new Date(a.date)
  );

  document.getElementById("salesTable").innerHTML = rows.length ? `
    <table><thead><tr>
      <th>Date</th><th>Product</th><th>Customer</th><th>Qty</th><th>Total</th>
      <th>Paid</th><th>Method</th><th>Payment reference</th><th>Status</th><th>Invoice</th>
    </tr></thead><tbody>
      ${rows.map(s => `
        <tr>
          <td>${new Date(s.date).toLocaleString()}</td>
          <td>${escapeHtml(s.productName)}</td>
          <td>${escapeHtml(s.customerId ? getCustomerName(s.customerId) : "Walk-in customer")}</td>
          <td>${s.quantity}</td>
          <td>${money(s.total)}</td>
          <td>${money(s.paid)}</td>
          <td>${escapeHtml(s.method)}</td>
          <td>${s.paymentReference ? `<code class="payment-reference">${escapeHtml(s.paymentReference)}</code>` : "-"}</td>
          <td>${s.total > s.paid
            ? `<span class="low">Owes ${money(s.total - s.paid)}</span>`
            : `<span class="ok">Paid</span>`}
          </td>
          <td><button class="small-btn draft-invoice" data-id="${s.id}">
            Draft invoice
          </button></td>
        </tr>`).join("")}
    </tbody></table>` : `<div class="empty">No sales recorded.</div>`;

  document.querySelectorAll(".draft-invoice").forEach(button => {
    button.addEventListener("click", () => {
      createInvoiceDraft(button.dataset.id);
    });
  });
}

function createInvoiceDraft(saleId) {
  const sale = db.sales.find(item => item.id === saleId);
  if (!sale) {
    showToast("Sale not found.");
    return;
  }

  const customer = sale.customerId
    ? db.customers.find(c => c.id === sale.customerId)
    : null;

  const draft = {
    businessName: db.business?.name || "SME360",
    businessAddress: db.business?.address || "Kampala, Uganda",
    businessPhone: db.business?.phone || "+256700000000",
    businessEmail: db.business?.email || "hello@sme360.ug",
    invoiceNo: `INV-${String(sale.id).replace("S", "").slice(0, 8) || Date.now().toString().slice(-6)}`,
    invoiceDate: new Date(sale.date || Date.now()).toISOString().slice(0, 10),
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    customerName: customer ? customer.name : "Walk-in Customer",
    customerAddress: customer ? customer.address || "" : "",
    customerPhone: customer ? customer.phone || "" : "",
    customerEmail: customer ? customer.email || "" : "",
    notes: `Product sold: ${sale.productName}. Qty: ${sale.quantity}.`,
    subtotal: Number(sale.total || 0),
    discount: 0,
    tax: 0,
    total: Number(sale.total || 0),
    items: [{
      name: sale.productName,
      description: sale.productName,
      qty: Number(sale.quantity || 1),
      unitPrice: Number(sale.unitPrice || 0),
      amount: Number(sale.total || 0)
    }]
  };

  localStorage.setItem("draftInvoiceData", JSON.stringify(draft));
  window.location.href = "invoice/invoice.html";
}

function renderExpenses() {
  const rows = [...db.expenses].sort((a,b) => new Date(b.date) - new Date(a.date));
  document.getElementById("expensesTable").innerHTML = rows.length ? `
    <table><thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Amount</th><th>Method</th></tr></thead>
    <tbody>${rows.map(e => `<tr>
      <td>${new Date(e.date).toLocaleString()}</td>
      <td>${escapeHtml(e.category)}</td>
      <td>${escapeHtml(e.description)}</td>
      <td>${money(e.amount)}</td>
      <td>${escapeHtml(e.method)}</td>
    </tr>`).join("")}</tbody></table>` : `<div class="empty">No expenses recorded.</div>`;
}

function getCustomerName(id) {
  const c = db.customers.find(x => x.id === id);
  return c ? c.name : "Unknown customer";
}

function renderCustomers() {
  document.getElementById("customersTable").innerHTML = db.customers.length ? `
    <table><thead><tr><th>Customer</th><th>Phone</th><th>Outstanding debt</th><th>Action</th></tr></thead>
    <tbody>${[...db.customers].sort((a, b) => Number(b.balance) - Number(a.balance)).map(c => `<tr>
      <td>${escapeHtml(c.name)}</td>
      <td>${escapeHtml(c.phone || "-")}</td>
      <td class="${c.balance > 0 ? "low" : "ok"}">${money(c.balance)}</td>
      <td>${c.balance > 0 ? `<button class="small-btn pay-customer" data-id="${c.id}">Record Payment</button>` : "Paid"}</td>
    </tr>`).join("")}</tbody></table>` : `<div class="empty">No customers added.</div>`;

  document.querySelectorAll(".pay-customer").forEach(btn => {
    btn.addEventListener("click", () => recordCustomerPayment(btn.dataset.id));
  });
}

function recordCustomerPayment(customerId) {
  const customer = db.customers.find(c => c.id === customerId);
  if (!customer) return;
  const amount = Number(prompt(`How much has ${customer.name} paid?`, customer.balance));
  if (!amount || amount <= 0) return;
  if (amount > customer.balance) {
    alert("Payment cannot be greater than the outstanding balance.");
    return;
  }
  customer.balance -= amount;
  db.payments.push({
    id: uid("PAY"),
    customerId,
    amount,
    method: "Cash",
    date: new Date().toISOString()
  });
  saveData();
  renderAll();
  showToast("Payment recorded.");
}

function renderInventory() {
  document.getElementById("inventoryTable").innerHTML = db.products.length ? `
    <table><thead><tr><th>Product</th><th>Stock</th><th>Alert Level</th><th>Price</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>${db.products.map(p => {
      const low = Number(p.stock) <= Number(p.threshold);
      return `<tr>
        <td>${escapeHtml(p.name)}</td>
        <td>${p.stock}</td>
        <td>${p.threshold}</td>
        <td>${money(p.price)}</td>
        <td>${low ? `<span class="low">LOW STOCK</span>` : `<span class="ok">OK</span>`}</td>
        <td><button class="small-btn restock" data-id="${p.id}">Restock</button></td>
      </tr>`;
    }).join("")}</tbody></table>` : `<div class="empty">No products added.</div>`;

  document.querySelectorAll(".restock").forEach(btn => {
    btn.addEventListener("click", () => restockProduct(btn.dataset.id));
  });
}

function expiryDaysRemaining(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  const expiry = Date.UTC(year, month - 1, day);
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.floor((expiry - todayUtc) / 86400000);
}

function renderExpiryTracker() {
  const rows = [...expiryItems].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  const expiredCount = rows.filter(item => expiryDaysRemaining(item.expiryDate) < 0).length;
  const soonCount = rows.filter(item => {
    const remaining = expiryDaysRemaining(item.expiryDate);
    return remaining >= 0 && remaining <= 30;
  }).length;

  document.getElementById("expiryTrackedCount").textContent = rows.length;
  document.getElementById("expirySoonCount").textContent = soonCount;
  document.getElementById("expiryExpiredCount").textContent = expiredCount;
  document.getElementById("expiryTable").innerHTML = rows.length ? `
    <table><thead><tr><th>Product</th><th>Batch / lot</th><th>Quantity</th><th>Expiry date</th><th>Status</th><th>Action</th></tr></thead>
    <tbody>${rows.map(item => {
      const remaining = expiryDaysRemaining(item.expiryDate);
      const status = remaining < 0
        ? `<span class="low">Expired ${Math.abs(remaining)} days ago</span>`
        : remaining === 0
          ? `<span class="low">Expires today</span>`
          : remaining <= 30
            ? `<span class="low">Expires in ${remaining} days</span>`
            : `<span class="ok">In date</span>`;
      return `<tr>
        <td>${escapeHtml(item.name)}</td>
        <td>${escapeHtml(item.batch || "-")}</td>
        <td>${item.quantity}</td>
        <td>${new Date(`${item.expiryDate}T00:00:00`).toLocaleDateString()}</td>
        <td>${status}</td>
        <td><button class="small-btn remove-expiry" data-id="${escapeHtml(item.id)}">Remove</button></td>
      </tr>`;
    }).join("")}</tbody></table>` : `<div class="empty">No expiry dates tracked yet.</div>`;

  document.querySelectorAll(".remove-expiry").forEach(button => {
    button.addEventListener("click", () => {
      expiryItems = expiryItems.filter(item => item.id !== button.dataset.id);
      saveExpiryItems();
      renderExpiryTracker();
      showToast("Tracked item removed.");
    });
  });
}

function restockProduct(productId) {
  const product = db.products.find(p => p.id === productId);
  if (!product) return;
  const qty = Number(prompt(`How many ${product.name} units were added?`, 10));
  if (!qty || qty <= 0) return;
  product.stock += qty;
  saveData();
  renderAll();
  showToast(`${product.name} stock updated.`);
}

function renderReports() {
  const sales = db.sales.reduce((sum, s) => sum + Number(s.total), 0);
  const expenses = db.expenses.reduce((sum, e) => sum + Number(e.amount), 0);
  const credit = db.customers.reduce((sum, c) => sum + Number(c.balance), 0);
  document.getElementById("reportSales").textContent = money(sales);
  document.getElementById("reportExpenses").textContent = money(expenses);
  document.getElementById("reportProfit").textContent = money(sales - expenses);
  document.getElementById("reportCredit").textContent = money(credit);

  const monthBuckets = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return { key, label: date.toLocaleDateString(undefined, { month: "short" }), sales: 0, expenses: 0 };
  });
  const monthLookup = new Map(monthBuckets.map(month => [month.key, month]));
  db.sales.forEach(sale => {
    const month = monthLookup.get(String(sale.date).slice(0, 7));
    if (month) month.sales += Number(sale.total) || 0;
  });
  db.expenses.forEach(expense => {
    const month = monthLookup.get(String(expense.date).slice(0, 7));
    if (month) month.expenses += Number(expense.amount) || 0;
  });

  const monthlyMaximum = Math.max(...monthBuckets.flatMap(month => [month.sales, month.expenses]));
  document.getElementById("monthlyReport").innerHTML = monthlyMaximum
    ? monthBuckets.map(month => {
      const salesHeight = month.sales ? Math.max(month.sales / monthlyMaximum * 100, 4) : 0;
      const expensesHeight = month.expenses ? Math.max(month.expenses / monthlyMaximum * 100, 4) : 0;
      return `<div class="month-column">
        <div class="month-bars">
          <span class="chart-bar sales-bar" style="height:${salesHeight}%" title="Sales: ${money(month.sales)}" aria-label="Sales: ${money(month.sales)}"></span>
          <span class="chart-bar expenses-bar" style="height:${expensesHeight}%" title="Expenses: ${money(month.expenses)}" aria-label="Expenses: ${money(month.expenses)}"></span>
        </div>
        <span class="month-label">${escapeHtml(month.label)}</span>
      </div>`;
    }).join("")
    : `<div class="empty chart-empty">No sales or expenses in the last six months.</div>`;

  const methods = {};
  db.sales.forEach(s => methods[s.method] = (methods[s.method] || 0) + Number(s.total));
  const paymentMethods = Object.entries(methods).sort((a, b) => b[1] - a[1]);
  const highestPayment = Math.max(...paymentMethods.map(([, total]) => total), 0);
  document.getElementById("paymentReport").innerHTML = paymentMethods.length
    ? paymentMethods.map(([method, total]) => `<div class="payment-chart-row">
        <div class="payment-chart-heading"><span>${escapeHtml(method)}</span><strong>${money(total)}</strong></div>
        <div class="payment-chart-track"><span style="width:${total / highestPayment * 100}%"></span></div>
      </div>`).join("")
    : `<div class="empty">No sales data.</div>`;
}

function renderPredictions() {
  const horizon = Number(document.getElementById("predictionHorizon").value) || 90;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const baselineStart = new Date(today);
  baselineStart.setDate(baselineStart.getDate() - 30);
  const previousStart = new Date(baselineStart);
  previousStart.setDate(previousStart.getDate() - 30);
  const inRange = (date, start) => {
    const transactionDate = new Date(date);
    return !Number.isNaN(transactionDate.getTime()) && transactionDate >= start && transactionDate < today;
  };
  const currentSales = db.sales.filter(sale => inRange(sale.date, baselineStart));
  const currentExpenses = db.expenses.filter(expense => inRange(expense.date, baselineStart));
  const previousSales = db.sales.filter(sale => inRange(sale.date, previousStart) && !inRange(sale.date, baselineStart));
  const salesTotal = currentSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
  const expensesTotal = currentExpenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);
  const activeDays = new Set([...currentSales, ...currentExpenses].map(item => String(item.date).slice(0, 10))).size;
  const hasActivity = currentSales.length + currentExpenses.length > 0;
  const projectedSales = salesTotal / 30 * horizon;
  const projectedExpenses = expensesTotal / 30 * horizon;
  const projectedProfit = projectedSales - projectedExpenses;
  const credit = db.customers.reduce((sum, customer) => sum + (Number(customer.balance) || 0), 0);

  document.getElementById("predictionCredit").textContent = money(credit);
  document.getElementById("predictedSales").textContent = hasActivity ? money(projectedSales) : "-";
  document.getElementById("predictedExpenses").textContent = hasActivity ? money(projectedExpenses) : "-";
  document.getElementById("predictedProfit").textContent = hasActivity ? money(projectedProfit) : "-";
  document.getElementById("predictionSummary").textContent = hasActivity
    ? `Based on the last 30 days: ${currentSales.length} sales and ${currentExpenses.length} expenses across ${activeDays} active days. This assumes the same average daily pace continues for ${horizon} days.`
    : "There is no sales or expense activity recorded in the last 30 days, so a reliable run-rate estimate is not available yet.";

  const advice = [];
  if (!hasActivity) {
    advice.push("Record sales and expenses regularly to build a useful business forecast.");
  } else {
    if (projectedProfit < 0) {
      advice.push("At this pace, expenses exceed sales. Review non-essential costs and check that selling prices cover your costs.");
    } else if (projectedSales > 0) {
      advice.push("The current run-rate is profitable. Track your highest-selling products and protect their stock and margins.");
    }
    const previousSalesTotal = previousSales.reduce((sum, sale) => sum + (Number(sale.total) || 0), 0);
    if (previousSalesTotal > 0 && salesTotal < previousSalesTotal * 0.85) {
      advice.push("Sales are down by more than 15% compared with the previous 30 days. Follow up with regular customers and review which products are moving slowly.");
    } else if (previousSalesTotal > 0 && salesTotal > previousSalesTotal * 1.15) {
      advice.push("Sales are up by more than 15% compared with the previous 30 days. Check stock levels so popular products do not run out.");
    }
    if (salesTotal > 0 && expensesTotal / salesTotal >= 0.8) {
      advice.push("Recorded expenses are at least 80% of sales. Review large or repeat costs to protect your profit margin.");
    }
    if (credit > 0) {
      advice.push(`Follow up on ${money(credit)} in outstanding customer debt to support cash flow.`);
    }
    const lowStock = db.products.filter(product => Number(product.stock) <= Number(product.threshold));
    if (lowStock.length) {
      advice.push(`Review stock for ${lowStock.map(product => escapeHtml(product.name)).join(", ")}; these products are at or below their alert levels.`);
    }
    if (activeDays < 5) {
      advice.push("This estimate is based on fewer than five active days, so treat it as an early indication and keep recording transactions.");
    }
  }
  document.getElementById("predictionAdvice").innerHTML = advice.map(item => `<div class="prediction-advice-item">${item}</div>`).join("");
}

function renderNotifications() {
  const notes = [...db.notifications].sort((a,b) => new Date(b.date) - new Date(a.date));
  const unread = notes.filter(n => !n.read).length;
  const badge = document.getElementById("notificationBadge");
  badge.textContent = unread;
  badge.classList.toggle("hidden", unread === 0);

  document.getElementById("notificationsList").innerHTML = notes.length
    ? notes.map(n => `<div class="notification-item ${n.read ? "" : "unread"}">
        <strong>🔔 ${escapeHtml(n.title)}</strong>
        <div>${escapeHtml(n.message)}</div>
        <small>${new Date(n.date).toLocaleString()}</small>
      </div>`).join("")
    : `<div class="empty">No notifications.</div>`;
}

function runStockAlerts() {
  const now = Date.now();
  db.products.forEach(product => {
    const low = Number(product.stock) <= Number(product.threshold);
    if (!low) return;

    // Prevent repeated alerts for the same product more than once every 12 hours.
    const recent = db.notifications.find(n =>
      n.type === "stock" &&
      n.productId === product.id &&
      now - new Date(n.date).getTime() < 12 * 60 * 60 * 1000
    );
    if (recent) return;

    db.notifications.push({
      id: uid("N"),
      type: "stock",
      productId: product.id,
      title: "Low Stock Alert",
      message: `${product.name} is running low. Current stock: ${product.stock}. Alert level: ${product.threshold}.`,
      date: new Date().toISOString(),
      read: false
    });
    showToast(`Low stock: ${product.name}`);
  });
  saveData();
  renderNotifications();
}

function populateSaleProducts() {
  const select = document.getElementById("saleProduct");
  select.innerHTML = db.products.map(p => `<option value="${p.id}">${escapeHtml(p.name)} (${p.stock} available)</option>`).join("");
  updateSalePrice();
}

function populateSaleCustomers() {
  const select = document.getElementById("saleCustomer");
  select.innerHTML = `<option value="">Walk-in customer</option>` +
    db.customers.map(c => `<option value="${c.id}">${escapeHtml(c.name)} — owes ${money(c.balance)}</option>`).join("");
}

function updateSalePrice() {
  const product = db.products.find(p => p.id === document.getElementById("saleProduct").value);
  if (product) document.getElementById("salePrice").value = product.price;
  updateSaleTotal();
}

function updateSaleTotal() {
  const qty = Number(document.getElementById("saleQuantity").value || 0);
  const price = Number(document.getElementById("salePrice").value || 0);
  document.getElementById("saleTotal").textContent = money(qty * price);
}

function updateSalePaymentFields() {
  const provider = document.getElementById("salePaymentMethod").value;
  const phoneField = document.getElementById("saleMobileMoneyPhoneField");
  const phoneInput = document.getElementById("saleMobileMoneyPhone");
  const showPhoneField = provider === "mtn" || provider === "airtel";
  phoneField.classList.toggle("hidden", !showPhoneField);
  phoneInput.required = showPhoneField;
  if (!showPhoneField) phoneInput.value = "";
}

function showPaymentStatus(message, state) {
  const status = document.getElementById("paymentStatus");
  status.textContent = message;
  status.className = `payment-status${state ? ` ${state}` : ""}`;
}

function setSalePaymentBusy(busy) {
  salePaymentInProgress = busy;
  document.querySelectorAll("#saleForm input, #saleForm select, #saleForm button").forEach(control => {
    control.disabled = busy;
  });
  document.querySelector('#saleModal .close').disabled = busy;
  document.getElementById("openSaleModal").disabled = busy;
  document.querySelector('#saleForm button[type="submit"]').textContent = busy
    ? "Waiting for payment..."
    : "Save Sale";
}

async function readPaymentResponse(response) {
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("The payment server returned an invalid response.");
  }
  if (!response.ok) throw new Error(result.error || "The payment request could not be completed.");
  return result;
}

async function requestMobileMoneyPayment(provider, amount, phone) {
  let response;
  try {
    response = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ provider, amount, phone })
    });
  } catch {
    throw new Error("Payment server is unavailable. Start SME360 with the local server; no sale was recorded.");
  }

  const intent = await readPaymentResponse(response);
  const providerName = provider === "mtn" ? "MTN MoMo" : "Airtel Money";
  showPaymentStatus(`${intent.message} Reference: ${intent.reference}`, "");
  const pollingDeadline = Date.now() + 5 * 60 * 1000;

  while (true) {
    if (Date.now() >= pollingDeadline) {
      throw new Error(`Payment status was not confirmed within 5 minutes. Do not start another payment. Reference: ${intent.reference}`);
    }
    await new Promise(resolve => setTimeout(resolve, 5000));
    let statusResponse;
    try {
      statusResponse = await fetch(`/api/payments/${encodeURIComponent(intent.reference)}`);
    } catch {
      showPaymentStatus(`Could not check the ${providerName} payment status. Retrying shortly; do not start another payment. Reference: ${intent.reference}`, "error");
      continue;
    }

    let status;
    try {
      status = await readPaymentResponse(statusResponse);
    } catch (error) {
      if (statusResponse.status >= 500) {
        showPaymentStatus(`${error.message} Retrying status check; do not start another payment. Reference: ${intent.reference}`, "error");
        continue;
      }
      throw error;
    }

    if (status.status === "paid") {
      showPaymentStatus(`${providerName} payment confirmed. Recording the sale...`, "success");
      return intent.reference;
    }
    if (status.status === "failed") {
      throw new Error(`${providerName} payment was not completed. ${status.message} Reference: ${intent.reference}`);
    }
    showPaymentStatus(`Waiting for approval on the ${providerName} phone prompt. Reference: ${intent.reference}`, "");
  }
}

function navigate(sectionId) {
  document.querySelectorAll(".section").forEach(s => s.classList.remove("active"));
  document.getElementById(sectionId).classList.add("active");
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b.dataset.section === sectionId));
  const navButton = document.querySelector(`.nav-btn[data-section="${sectionId}"]`);
  document.getElementById("pageTitle").textContent = navButton?.dataset.title || sectionId.charAt(0).toUpperCase() + sectionId.slice(1);
}
document.querySelectorAll(".nav-btn[data-section]").forEach(btn => {
  btn.addEventListener("click", () => navigate(btn.dataset.section));
});
document.getElementById("predictionHorizon").addEventListener("change", renderPredictions);
document.querySelectorAll("[data-go]").forEach(btn => btn.addEventListener("click", () => navigate(btn.dataset.go)));
document.querySelectorAll(".close").forEach(btn => btn.addEventListener("click", () => closeModal(btn.dataset.close)));

document.getElementById("notificationButton").addEventListener("click", () => navigate("notifications"));

document.getElementById("openSaleModal").addEventListener("click", () => {
  populateSaleProducts();
  populateSaleCustomers();
  updateSalePaymentFields();
  document.getElementById("paymentStatus").className = "payment-status hidden";
  document.getElementById("paymentStatus").textContent = "";
  openModal("saleModal");
});
document.getElementById("openExpenseModal").addEventListener("click", () => openModal("expenseModal"));
document.getElementById("openCustomerModal").addEventListener("click", () => openModal("customerModal"));
document.getElementById("openProductModal").addEventListener("click", () => openModal("productModal"));
document.getElementById("openExpiryModal").addEventListener("click", () => openModal("expiryModal"));

document.getElementById("saleProduct").addEventListener("change", updateSalePrice);
document.getElementById("saleQuantity").addEventListener("input", updateSaleTotal);
document.getElementById("salePrice").addEventListener("input", updateSaleTotal);
document.getElementById("salePaymentMethod").addEventListener("change", updateSalePaymentFields);

function saveSale({ product, qty, price, method, customerId, paid, paymentReference = "" }) {
  const customer = customerId ? db.customers.find(c => c.id === customerId) : null;
  const sale = {
    id: uid("S"),
    productId: product.id,
    productName: product.name,
    quantity: qty,
    unitPrice: price,
    total: qty * price,
    paid,
    method: method === "mtn" ? "MTN MoMo" : method === "airtel" ? "Airtel Money" : method,
    customerId,
    paymentReference,
    date: new Date().toISOString()
  };
  const balance = sale.total - sale.paid;

  product.stock -= qty;
  db.sales.push(sale);
  if (balance > 0 && customer) customer.balance += balance;
  try {
    saveData();
  } catch {
    db.sales.pop();
    product.stock += qty;
    if (balance > 0 && customer) customer.balance -= balance;
    throw new Error("Sale could not be saved in this browser. Check available storage and try again.");
  }

  closeModal("saleModal");
  document.getElementById("saleForm").reset();
  renderAll();
  return sale;
}

document.getElementById("saleForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (salePaymentInProgress) return;
  const product = db.products.find(p => p.id === document.getElementById("saleProduct").value);
  const qty = Number(document.getElementById("saleQuantity").value);
  const price = Number(document.getElementById("salePrice").value);
  const method = document.getElementById("salePaymentMethod").value;
  const customerId = document.getElementById("saleCustomer").value;
  const total = qty * price;
  let paid = Number(document.getElementById("salePaid").value);

  if (!product || qty <= 0 || price < 0) return;
  if (qty > product.stock) {
    alert(`Only ${product.stock} units are available.`);
    return;
  }
  if (method === "Credit" && !customerId) {
    alert("Select a customer for a credit sale.");
    return;
  }

  if (method === "mtn" || method === "airtel") {
    const phone = document.getElementById("saleMobileMoneyPhone").value;
    setSalePaymentBusy(true);
    showPaymentStatus("Sending a payment request to the selected provider...", "");
    try {
      let paymentReference;
      try {
        paymentReference = await requestMobileMoneyPayment(method, total, phone);
      } catch (error) {
        showPaymentStatus(error.message, "error");
        showToast(error.message);
        return;
      }

      try {
        saveSale({ product, qty, price, method, customerId, paid: total, paymentReference });
        showPaymentStatus(`${method === "mtn" ? "MTN MoMo" : "Airtel Money"} payment confirmed and sale recorded. Reference: ${paymentReference}`, "success");
        showToast("Payment confirmed and sale recorded.");
      } catch (error) {
        showPaymentStatus(`Payment was confirmed, but the sale could not be saved in this browser. Reference: ${paymentReference}. ${error.message}`, "error");
        showToast("Payment confirmed, but sale recording failed. Keep the payment reference.");
      }
    } finally {
      setSalePaymentBusy(false);
    }
    return;
  }

  if (method !== "Credit") paid = total;
  if (paid > total) paid = total;
  try {
    saveSale({ product, qty, price, method, customerId, paid });
  } catch (error) {
    alert(error.message);
    return;
  }
  showToast("Sale recorded.");
});

document.getElementById("expenseForm").addEventListener("submit", e => {
  e.preventDefault();
  db.expenses.push({
    id: uid("E"),
    category: document.getElementById("expenseCategory").value,
    description: document.getElementById("expenseDescription").value.trim(),
    amount: Number(document.getElementById("expenseAmount").value),
    method: document.getElementById("expenseMethod").value,
    date: new Date().toISOString()
  });
  saveData();
  closeModal("expenseModal");
  e.target.reset();
  renderAll();
  showToast("Expense recorded.");
});

document.getElementById("customerForm").addEventListener("submit", e => {
  e.preventDefault();
  db.customers.push({
    id: uid("C"),
    name: document.getElementById("customerName").value.trim(),
    phone: document.getElementById("customerPhone").value.trim(),
    balance: 0
  });
  saveData();
  closeModal("customerModal");
  e.target.reset();
  renderAll();
  showToast("Customer added.");
});

document.getElementById("productForm").addEventListener("submit", e => {
  e.preventDefault();
  db.products.push({
    id: uid("P"),
    name: document.getElementById("productName").value.trim(),
    stock: Number(document.getElementById("productStock").value),
    threshold: Number(document.getElementById("productThreshold").value),
    price: Number(document.getElementById("productPrice").value)
  });
  saveData();
  closeModal("productModal");
  e.target.reset();
  renderAll();
  showToast("Product added.");
});

document.getElementById("expiryForm").addEventListener("submit", e => {
  e.preventDefault();
  expiryItems.push({
    id: uid("EXP"),
    name: document.getElementById("expiryProductName").value.trim(),
    batch: document.getElementById("expiryBatch").value.trim(),
    quantity: Number(document.getElementById("expiryQuantity").value),
    expiryDate: document.getElementById("expiryDate").value
  });
  saveExpiryItems();
  closeModal("expiryModal");
  e.target.reset();
  renderExpiryTracker();
  showToast("Expiry date added.");
});

document.getElementById("markRead").addEventListener("click", () => {
  db.notifications.forEach(n => n.read = true);
  saveData();
  renderNotifications();
});

document.getElementById("agentForm").addEventListener("submit", event => {
  event.preventDefault();
  askPriceAgent(document.getElementById("agentInput").value, "agentMessages");
  event.target.reset();
});

document.getElementById("popupAgentForm").addEventListener("submit", event => {
  event.preventDefault();
  askPriceAgent(document.getElementById("popupAgentInput").value, "popupAgentMessages");
  event.target.reset();
});

document.getElementById("agentLauncher").addEventListener("click", () => {
  const popup = document.getElementById("agentPopup");
  popup.classList.toggle("hidden");
  if (!popup.classList.contains("hidden")) {
    document.getElementById("popupAgentInput").focus();
  }
});

document.getElementById("closeAgentPopup").addEventListener("click", () => {
  document.getElementById("agentPopup").classList.add("hidden");
});

document.getElementById("resetData").addEventListener("click", () => {
  if (!confirm("Reset SME360 to the original demo data?")) return;
  db = clone(SME360_DEFAULT_DATA);
  expiryItems = [];
  saveExpiryItems();
  saveData();
  renderAll();
  showToast("Demo data reset.");
});

// Initial render.
renderAll();
 
