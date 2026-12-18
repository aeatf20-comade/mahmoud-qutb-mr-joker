/**
 * Expense Tracker Pro — Financial Equations
 * Pure, deterministic functions (no DOM / no side effects).
 */

function toAmount(value) {
  const amount = Number(value);
  return Number.isFinite(amount) ? Math.abs(amount) : 0;
}

function asTransactions(transactions) {
  return Array.isArray(transactions) ? transactions : [];
}

function isExpense(tx) {
  return Boolean(tx) && tx.type === 'expense';
}

/**
 * Net total: income minus expenses (can be negative).
 */
export function calculateTotal(transactions) {
  return asTransactions(transactions).reduce(
    (sum, tx) => sum + (isExpense(tx) ? -toAmount(tx.amount) : toAmount(tx.amount)),
    0
  );
}

/**
 * Balance = income - expenses. Negative means deficit.
 */
export function calculateBalance(income, expenses) {
  const inc = Number(income);
  const exp = Number(expenses);
  const safeIncome = Number.isFinite(inc) ? inc : 0;
  const safeExpenses = Number.isFinite(exp) ? exp : 0;
  return safeIncome - safeExpenses;
}

/**
 * Absolute amount per category (defaults to "أخرى").
 */
export function calculateCategoryBreakdown(transactions) {
  const breakdown = {};
  for (const tx of asTransactions(transactions)) {
    const rawCategory = tx && tx.category != null ? String(tx.category).trim() : '';
    const category = rawCategory || 'أخرى';
    breakdown[category] = (breakdown[category] || 0) + toAmount(tx && tx.amount);
  }
  return breakdown;
}

export function calculateTotalIncome(transactions) {
  return asTransactions(transactions)
    .filter((tx) => tx && tx.type === 'income')
    .reduce((sum, tx) => sum + toAmount(tx.amount), 0);
}

export function calculateTotalExpenses(transactions) {
  return asTransactions(transactions)
    .filter(isExpense)
    .reduce((sum, tx) => sum + toAmount(tx.amount), 0);
}
