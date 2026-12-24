const STORAGE_KEY = "xiaozhangben.transactions.v1";
const categories = {
  expense: [
    { name: "餐饮", icon: "🍜" },
    { name: "交通", icon: "🚇" },
    { name: "购物", icon: "🛍️" },
    { name: "居家", icon: "🏠" },
    { name: "娱乐", icon: "🎬" },
    { name: "医疗", icon: "💊" },
    { name: "其他", icon: "📦" },
  ],
  income: [
    { name: "工资", icon: "💼" },
    { name: "奖金", icon: "🎁" },
    { name: "理财", icon: "📈" },
    { name: "兼职", icon: "💻" },
    { name: "其他", icon: "💰" },
  ],
};

const state = {
  date: new Date(),
  filter: "all",
  showAll: false,
  type: "expense",
  transactions: loadTransactions(),
};

const $ = (selector) => document.querySelector(selector);
const currency = new Intl.NumberFormat("zh-CN", {
  style: "currency",
  currency: "CNY",
  minimumFractionDigits: 2,
});
const monthFormatter = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
});
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  month: "long",
  day: "numeric",
  weekday: "long",
});

function loadTransactions() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) throw new Error("账本数据格式无效");
    return parsed.filter(isValidTransaction);
  } catch (error) {
    console.error("读取本地账本失败：", error);
    return [];
  }
}

function isValidTransaction(item) {
  return item
    && typeof item.id === "string"
    && (item.type === "income" || item.type === "expense")
    && typeof item.title === "string"
    && typeof item.category === "string"
    && Number.isFinite(item.amount)
    && item.amount > 0
    && /^\d{4}-\d{2}-\d{2}$/.test(item.date);
}

function saveTransactions() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.transactions));
    return true;
  } catch (error) {
    console.error("保存本地账本失败：", error);
    showToast("保存失败，请检查浏览器存储空间");
    return false;
  }
}

function monthKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function dateFromKey(value) {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = dateFromKey(value);
  return date.getFullYear() === Number(value.slice(0, 4))
    && date.getMonth() + 1 === Number(value.slice(5, 7))
    && date.getDate() === Number(value.slice(8, 10));
}

function formatCurrency(value) {
  return currency.format(value);
}

function iconFor(transaction) {
  return categories[transaction.type].find((item) => item.name === transaction.category)?.icon
    ?? categories[transaction.type].at(-1).icon;
}

function transactionsForMonth() {
  const key = monthKey(state.date);
  return state.transactions
    .filter((item) => item.date.startsWith(key))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

function renderSummary(monthTransactions) {
  const income = monthTransactions.filter((item) => item.type === "income");
  const expense = monthTransactions.filter((item) => item.type === "expense");
  const incomeTotal = income.reduce((sum, item) => sum + item.amount, 0);
  const expenseTotal = expense.reduce((sum, item) => sum + item.amount, 0);
  $("#balance-total").textContent = formatCurrency(incomeTotal - expenseTotal);
  $("#income-total").textContent = formatCurrency(incomeTotal);
  $("#expense-total").textContent = formatCurrency(expenseTotal);
  $("#income-count").textContent = income.length;
  $("#expense-count").textContent = expense.length;
  $("#breakdown-total").textContent = formatCurrency(expenseTotal);
}

function renderTransactions(monthTransactions) {
  const visible = monthTransactions.filter((item) => state.filter === "all" || item.type === state.filter);
  const displayed = state.showAll ? visible : visible.slice(0, 8);
  const list = $("#transaction-list");
  $("#record-count").textContent = `${visible.length} 笔记录`;
  $("#view-all").hidden = visible.length <= 8;
  $("#view-all").innerHTML = state.showAll ? '收起 <span aria-hidden="true">↑</span>' : '查看全部 <span aria-hidden="true">→</span>';

  if (displayed.length === 0) {
    const isFiltered = state.filter !== "all" && monthTransactions.length > 0;
    list.innerHTML = `<div class="empty-state"><span class="empty-state-icon" aria-hidden="true">${isFiltered ? "⌕" : "✳"}</span><strong>${isFiltered ? "没有找到相关记录" : "这个月还没有记录"}</strong><p>${isFiltered ? "试试切换其他收支类型" : "记下第一笔收支，开始了解自己的消费"}</p></div>`;
    return;
  }

  const grouped = new Map();
  for (const transaction of displayed) {
    if (!grouped.has(transaction.date)) grouped.set(transaction.date, []);
    grouped.get(transaction.date).push(transaction);
  }

  list.innerHTML = [...grouped].map(([date, items]) => {
    const day = dateFormatter.format(dateFromKey(date));
    const dayExpense = items.filter((item) => item.type === "expense").reduce((sum, item) => sum + item.amount, 0);
    const dayIncome = items.filter((item) => item.type === "income").reduce((sum, item) => sum + item.amount, 0);
    const dayTotal = dayExpense > 0 ? `支出 ${formatCurrency(dayExpense)}` : `收入 ${formatCurrency(dayIncome)}`;
    const rows = items.map((item) => `
      <div class="transaction-row">
        <span class="category-icon ${item.type}" aria-hidden="true">${iconFor(item)}</span>
        <div class="transaction-copy">
          <div class="transaction-title">${escapeHTML(item.title)}</div>
          <div class="transaction-detail">${escapeHTML(item.category)}${item.note ? ` · ${escapeHTML(item.note)}` : ""}</div>
        </div>
        <span class="transaction-amount ${item.type}">${item.type === "income" ? "+" : "−"}${formatCurrency(item.amount)}</span>
        <button class="delete-entry" type="button" data-delete="${escapeHTML(item.id)}" aria-label="删除${escapeHTML(item.title)}">×</button>
      </div>`).join("");
    return `<section class="transaction-day"><div class="day-heading"><span>${day}</span><span class="day-total">${dayTotal}</span></div>${rows}</section>`;
  }).join("");
}

function renderBreakdown(monthTransactions) {
  const expenses = monthTransactions.filter((item) => item.type === "expense");
  const total = expenses.reduce((sum, item) => sum + item.amount, 0);
  const totals = new Map();
  for (const item of expenses) totals.set(item.category, (totals.get(item.category) ?? 0) + item.amount);
  const sorted = [...totals].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const container = $("#breakdown-content");

  if (sorted.length === 0) {
    container.innerHTML = '<div class="breakdown-empty">还没有支出记录<br />记下日常花销，分类统计会显示在这里</div>';
    return;
  }

  const max = sorted[0][1];
  container.innerHTML = sorted.map(([category, amount]) => {
    const percentage = total > 0 ? Math.round((amount / total) * 100) : 0;
    const width = max > 0 ? Math.max((amount / max) * 100, 4) : 0;
    const icon = categories.expense.find((item) => item.name === category)?.icon ?? "📦";
    return `<div class="breakdown-item">
      <div class="breakdown-meta"><span class="breakdown-emoji" aria-hidden="true">${icon}</span><span class="breakdown-name">${escapeHTML(category)}</span><span class="breakdown-value">${formatCurrency(amount)}</span><span class="breakdown-percent">${percentage}%</span></div>
      <div class="progress-track"><div class="progress-fill" style="width:${width}%"></div></div>
    </div>`;
  }).join("");
}

function render() {
  $("#month-label").textContent = monthFormatter.format(state.date);
  const monthTransactions = transactionsForMonth();
  renderSummary(monthTransactions);
  renderTransactions(monthTransactions);
  renderBreakdown(monthTransactions);
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function updateCategoryOptions() {
  const select = $("#entry-category");
  select.innerHTML = categories[state.type]
    .map((category) => `<option value="${escapeHTML(category.name)}">${escapeHTML(category.name)}</option>`)
    .join("");
  document.querySelectorAll(".type-option").forEach((button) => {
    const selected = button.dataset.type === state.type;
    button.classList.toggle("selected", selected);
    button.setAttribute("aria-pressed", String(selected));
  });
}

function openForm() {
  $("#entry-form").reset();
  $("#entry-date").value = monthKey(new Date()) + `-${String(new Date().getDate()).padStart(2, "0")}`;
  $("#form-error").textContent = "";
  state.type = "expense";
  updateCategoryOptions();
  $("#entry-dialog").showModal();
  $("#entry-amount").focus();
}

let toastTimer;
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2400);
}

document.querySelectorAll("[data-open-form]").forEach((button) => button.addEventListener("click", openForm));
document.querySelectorAll("[data-close-form]").forEach((button) => button.addEventListener("click", () => $("#entry-dialog").close()));
$("#entry-dialog").addEventListener("click", (event) => {
  if (event.target === $("#entry-dialog")) $("#entry-dialog").close();
});
document.querySelectorAll(".type-option").forEach((button) => button.addEventListener("click", () => {
  state.type = button.dataset.type;
  updateCategoryOptions();
}));

$("#entry-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const amount = Number(form.get("amount"));
  const title = String(form.get("title")).trim();
  const date = String(form.get("date"));
  const error = $("#form-error");

  if (!Number.isFinite(amount) || amount <= 0) {
    error.textContent = "请输入大于 0 的有效金额";
    return;
  }
  if (!title) {
    error.textContent = "请填写这笔记录的名称";
    return;
  }
  if (!isValidDate(date)) {
    error.textContent = "请选择有效日期";
    return;
  }

  const transaction = {
    id: crypto.randomUUID(),
    type: state.type,
    title,
    amount: Math.round(amount * 100) / 100,
    category: String(form.get("category")),
    date,
    note: String(form.get("note")).trim(),
    createdAt: Date.now(),
  };
  state.transactions.push(transaction);
  if (!saveTransactions()) {
    state.transactions.pop();
    return;
  }
  state.date = dateFromKey(date);
  state.filter = "all";
  state.showAll = false;
  document.querySelectorAll(".filter-tab").forEach((tab) => {
    const active = tab.dataset.filter === "all";
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-pressed", String(active));
  });
  render();
  $("#entry-dialog").close();
  showToast("记录已保存");
});

document.querySelectorAll(".filter-tab").forEach((button) => button.addEventListener("click", () => {
  state.filter = button.dataset.filter;
  state.showAll = false;
  document.querySelectorAll(".filter-tab").forEach((tab) => {
    const active = tab === button;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-pressed", String(active));
  });
  render();
}));

$("#transaction-list").addEventListener("click", (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const transaction = state.transactions.find((item) => item.id === button.dataset.delete);
  if (!transaction) return;
  if (!window.confirm(`确定删除“${transaction.title}”这条记录吗？`)) return;
  state.transactions = state.transactions.filter((item) => item.id !== transaction.id);
  if (!saveTransactions()) {
    state.transactions.push(transaction);
    return;
  }
  render();
  showToast("记录已删除");
});

$("#view-all").addEventListener("click", () => {
  state.showAll = !state.showAll;
  render();
});
$("#previous-month").addEventListener("click", () => {
  state.date = new Date(state.date.getFullYear(), state.date.getMonth() - 1, 1);
  state.showAll = false;
  render();
});
$("#next-month").addEventListener("click", () => {
  state.date = new Date(state.date.getFullYear(), state.date.getMonth() + 1, 1);
  state.showAll = false;
  render();
});
$("#today-label").textContent = new Intl.DateTimeFormat("zh-CN", {
  year: "numeric",
  month: "long",
  day: "numeric",
}).format(new Date());
render();
