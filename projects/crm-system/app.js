document.addEventListener('DOMContentLoaded', () => {
 const navBtns = document.querySelectorAll('.nav-btn');
 const tabContents = document.querySelectorAll('.tab-content');
 const pageTitle = document.getElementById('page-title');

 const titles = {
 operations: 'إدارة العمليات',
 sales: 'إدارة المبيعات',
 support: 'الدعم الفني'
 };

 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 tabContents.forEach(t => t.classList.remove('active'));
 
 btn.classList.add('active');
 const tabId = btn.getAttribute('data-tab');
 document.getElementById(tabId).classList.add('active');
 pageTitle.textContent = titles[tabId];
 });
 });

 async function loadData() {
 try {
 const res = await fetch('/api/handler');
 const data = await res.json();
 renderOperations(data.operations);
 renderSales(data.sales);
 renderSupport(data.support);
 } catch (e) {
 console.error('تعذر جلب البيانات، جار استخدام النسخة المحلية', e);
 renderOperations([{name: 'مشروع التطوير', owner: 'محمود قطب', status: 'جاري'}]);
 renderSales([{client: 'شركة النيل', value: '$5,000', status: 'مكتمل'}]);
 renderSupport([{id: '#101', issue: 'مشكلة تسجيل الدخول', priority: 'عالية'}]);
 }
 }

 function renderOperations(ops) {
 const tbody = document.querySelector('#ops-table tbody');
 tbody.innerHTML = ops.map(o => `<tr><td>${o.name}</td><td>${o.owner}</td><td>${o.status}</td></tr>`).join('');
 document.getElementById('ops-active').textContent = ops.length;
 document.getElementById('ops-rate').textContent = '85%';
 }

 function renderSales(sales) {
 const tbody = document.querySelector('#sales-table tbody');
 tbody.innerHTML = sales.map(s => `<tr><td>${s.client}</td><td>${s.value}</td><td>${s.status}</td></tr>`).join('');
 document.getElementById('sales-total').textContent = '$12,500';
 document.getElementById('sales-won').textContent = sales.length;
 }

 function renderSupport(sup) {
 const tbody = document.querySelector('#sup-table tbody');
 tbody.innerHTML = sup.map(t => `<tr><td>${t.id}</td><td>${t.issue}</td><td>${t.priority}</td></tr>`).join('');
 document.getElementById('sup-open').textContent = sup.length;
 }

 loadData();
});