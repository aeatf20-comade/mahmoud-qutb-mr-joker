import { calculateNetProfit, calculateProfitMargin, calculateBreakEvenPoint } from './equations.js';

document.addEventListener('DOMContentLoaded', () => {
 const form = document.getElementById('profit-form');
 if (!form) return;

 const readNumber = (id) => {
  const el = document.getElementById(id);
  return el ? parseFloat(el.value) || 0 : 0;
 };

 form.addEventListener('submit', (e) => {
  e.preventDefault();

  try {
   const revenue = readNumber('revenue');
   const totalExpenses = readNumber('total-expenses');
   const fixedCosts = readNumber('fixed-costs');
   const pricePerUnit = readNumber('price-per-unit');
   const vcPerUnit = readNumber('vc-per-unit');

   const netProfit = calculateNetProfit(revenue, totalExpenses);
   const profitMargin = calculateProfitMargin(netProfit, revenue);
   const breakEven = calculateBreakEvenPoint(fixedCosts, pricePerUnit, vcPerUnit);

   document.getElementById('net-profit-result').textContent = netProfit.toFixed(2);
   document.getElementById('profit-margin-result').textContent = profitMargin.toFixed(2) + '%';
   document.getElementById('break-even-result').textContent = breakEven;
  } catch (err) {
   console.error('Profit Engine error:', err);
   alert('خطأ في الحساب: ' + err.message);
  }
 });
});
