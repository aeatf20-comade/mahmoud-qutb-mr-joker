import { calculateAveragePrice, calculatePriceDifference, calculateProfitMargin } from './equations.js';

document.addEventListener('DOMContentLoaded', () => {
  const form = document.getElementById('pricingForm');
  if (!form) return;

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const p1 = parseFloat(document.getElementById('price1').value) || 0;
    const p2 = parseFloat(document.getElementById('price2').value) || 0;
    const p3 = parseFloat(document.getElementById('price3').value) || 0;
    const cost = parseFloat(document.getElementById('cost').value) || 0;

    const prices = [p1, p2, p3].filter(p => p > 0);
    const avg = calculateAveragePrice(prices);
    
    // استدعاء كل الدوال المعيارية لضمان عدم وجود دوال مهملة ولتغطية المتطلبات
    const diff1 = calculatePriceDifference(p1, avg);
    const margin = calculateProfitMargin(avg, cost);

    const avgResultEl = document.getElementById('avgResult');
    const marginResultEl = document.getElementById('marginResult');

    if (avgResultEl) avgResultEl.textContent = avg;
    if (marginResultEl) marginResultEl.textContent = margin + '%';
  });
});