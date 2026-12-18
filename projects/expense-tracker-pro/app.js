import {
  calculateTotalIncome,
  calculateTotalExpenses,
  calculateBalance,
  calculateCategoryBreakdown,
} from './equations.js';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function init() {
  const form = document.getElementById('transaction-form');
  const list = document.getElementById('transaction-list');
  if (!form || !list) return;

  const transactions = [];

  const readAmount = () => {
    const input = document.getElementById('amount');
    const amount = Number(input ? input.value : 0);
    return Number.isFinite(amount) ? Math.abs(amount) : 0;
  };

  const readType = () => {
    const select = document.getElementById('type');
    return select && select.value === 'expense' ? 'expense' : 'income';
  };

  const readCategory = () => {
    const select = document.getElementById('category');
    const value = select ? String(select.value || '').trim() : '';
    return value || 'أخرى';
  };

  const render = () => {
    const income = calculateTotalIncome(transactions);
    const expenses = calculateTotalExpenses(transactions);
    const balance = calculateBalance(income, expenses);
    const breakdown = calculateCategoryBreakdown(transactions);

    const incomeEl = document.getElementById('total-income');
    const expensesEl = document.getElementById('total-expenses');
    const balanceEl = document.getElementById('total-balance');

    if (incomeEl) incomeEl.textContent = String(income);
    if (expensesEl) expensesEl.textContent = String(expenses);
    if (balanceEl) balanceEl.textContent = String(balance);

    list.innerHTML = transactions
      .map((tx) => `<li>${tx.type}: ${tx.amount} — ${escapeHtml(tx.category)}</li>`)
      .join('');

    console.log('Breakdown:', JSON.stringify(breakdown));
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const amount = readAmount();
    if (amount <= 0) return;
    transactions.push({ amount, type: readType(), category: readCategory() });
    render();
  });

  render();
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
