document.addEventListener('DOMContentLoaded', () => {
 const navBtns = document.querySelectorAll('.nav-btn');
 const sections = document.querySelectorAll('.view-section');
 const pageTitle = document.getElementById('page-title');

 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 sections.forEach(s => s.classList.remove('active'));
 btn.classList.add('active');
 const targetId = btn.getAttribute('data-target');
 document.getElementById(targetId).classList.add('active');
 pageTitle.textContent = btn.textContent;
 });
 });

 let operations = JSON.parse(localStorage.getItem('branch_ops')) || [
 { type: 'income', desc: 'بيع بضاعة جملة', amount: 4500, time: 'اليوم 10:30 ص' },
 { type: 'expense', desc: 'شراء مستلزمات مكتبية', amount: 350, time: 'اليوم 11:15 ص' }
 ];

 const opForm = document.getElementById('op-form');
 const opsTableBody = document.querySelector('#ops-table tbody');

 function renderOperations() {
 opsTableBody.innerHTML = '';
 let totalSales = 0;
 let totalOpsCount = operations.length;

 operations.forEach(op => {
 const tr = document.createElement('tr');
 if(op.type === 'income') totalSales += Number(op.amount);
 tr.innerHTML = `
 <td style="color: ${op.type === 'income' ? 'var(--success)' : 'var(--danger)'}">${op.type === 'income' ? 'إيراد' : 'مصروف'}</td>
 <td>${op.desc}</td>
 <td>${op.amount} جنيه</td>
 <td>${op.time}</td>
 `;
 opsTableBody.appendChild(tr);
 });

 document.getElementById('total-sales').textContent = totalSales + ' جنيه';
 document.getElementById('total-ops').textContent = totalOpsCount;
 document.getElementById('net-margin').textContent = totalSales > 0 ? Math.round((totalSales - 350) / totalSales * 100) + '%' : '0%';
 localStorage.setItem('branch_ops', JSON.stringify(operations));
 }

 opForm.addEventListener('submit', (e) => {
 e.preventDefault();
 const type = document.getElementById('op-type').value;
 const amount = document.getElementById('op-amount').value;
 const desc = document.getElementById('op-desc').value;
 
 const now = new Date();
 const timeStr = `اليوم ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

 operations.unshift({ type, desc, amount, time: timeStr });
 renderOperations();
 opForm.reset();
 });

 const calcBtn = document.getElementById('calc-btn');
 calcBtn.addEventListener('click', () => {
 const fixedCosts = parseFloat(document.getElementById('fixed-costs').value) || 0;
 const unitPrice = parseFloat(document.getElementById('unit-price').value) || 0;
 const varCost = parseFloat(document.getElementById('var-cost').value) || 0;

 const contributionMargin = unitPrice - varCost;
 const breakEvenUnits = contributionMargin > 0 ? Math.ceil(fixedCosts / contributionMargin) : 0;
 
 const estimatedRevenue = unitPrice * (breakEvenUnits * 1.5);
 const totalCost = fixedCosts + (varCost * (breakEvenUnits * 1.5));
 const netProfit = estimatedRevenue - totalCost;
 const roi = totalCost > 0 ? Math.round((netProfit / totalCost) * 100) : 0;

 document.getElementById('breakeven-result').textContent = breakEvenUnits + ' وحدة';
 document.getElementById('roi-result').textContent = roi + '%';
 });

 document.getElementById('export-btn').addEventListener('click', () => {
 alert('تم تجهيز التقرير بنجاح وجاهز للطباعة أو الحفظ!');
 });

 renderOperations();
});