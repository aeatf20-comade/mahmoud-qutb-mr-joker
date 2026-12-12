document.addEventListener('DOMContentLoaded', () => {
 // بيانات مبدئية حقيقية 
 let clients = JSON.parse(localStorage.getItem('crm_clients')) || [
 { id: 1, name: 'محمد عبد الله إبراهيم', phone: '01012345678', interest: 'فيلا مستقلة', status: 'مهتم جداً' },
 { id: 2, name: 'محمود حسن الشريف', phone: '01198765432', interest: 'شقة سكنية', status: 'تم الاتصال' },
 { id: 3, name: 'سارة خالد الدسوقي', phone: '01234567890', interest: 'محل تجاري', status: 'تم التعاقد' }
 ];

 let properties = JSON.parse(localStorage.getItem('crm_properties')) || [
 { id: 1, title: 'فيلا أ - كمبوند الياسمين', price: 4500000, area: 300, status: 'متاحة' },
 { id: 2, title: 'شقة 102 - برج النيل', price: 1800000, area: 150, status: 'محجوزة' },
 { id: 3, title: 'محل تجاري - مول العاصمة', price: 3200000, area: 90, status: 'متاحة' }
 ];

 // التنقل بين الأقسام
 const navBtns = document.querySelectorAll('.nav-btn');
 const tabContents = document.querySelectorAll('.tab-content');
 const pageTitle = document.getElementById('page-title');

 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 tabContents.forEach(t => t.classList.remove('active'));

 btn.classList.add('active');
 const targetId = btn.getAttribute('data-target');
 document.getElementById(targetId).classList.add('active');
 pageTitle.textContent = btn.textContent.trim().replace(/[^\u0600-\u06FF\s]/g, '');
 });
 });

 // دالة تحديث الإحصائيات
 function updateDashboard() {
 document.getElementById('stat-total-clients').textContent = clients.length;
 document.getElementById('stat-available-props').textContent = properties.filter(p => p.status === 'متاحة').length;
 
 const totalSales = properties.filter(p => p.status === 'مباعة' || p.status === 'محجوزة').reduce((acc, curr) => acc + curr.price, 0);
 document.getElementById('stat-total-sales').textContent = totalSales.toLocaleString() + ' ج.م';
 
 const totalComm = totalSales * 0.025;
 document.getElementById('stat-total-commissions').textContent = totalComm.toLocaleString() + ' ج.م';

 // جدول آخر العملاء
 const recentTbody = document.querySelector('#recent-clients-table tbody');
 recentTbody.innerHTML = '';
 clients.slice(-4).reverse().forEach(c => {
 recentTbody.innerHTML += `<tr><td>${c.name}</td><td>${c.phone}</td><td>${c.interest}</td><td><span class="badge available">${c.status}</span></td></tr>`;
 });
 }

 // عرض قائمة العملاء
 function renderClients() {
 const tbody = document.querySelector('#clients-table tbody');
 tbody.innerHTML = '';
 clients.forEach((c, index) => {
 tbody.innerHTML += `
 <tr>
 <td>${index + 1}</td>
 <td>${c.name}</td>
 <td>${c.phone}</td>
 <td>${c.interest}</td>
 <td><span class="badge available">${c.status}</span></td>
 <td><button class="btn-primary" style="padding:6px 12px;font-size:12px;" onclick="deleteClient(${c.id})">حذف</button></td>
 </tr>
 `;
 });
 localStorage.setItem('crm_clients', JSON.stringify(clients));
 updateDashboard();
 }

 window.deleteClient = function(id) {
 clients = clients.filter(c => c.id !== id);
 renderClients();
 };

 // عرض قائمة العقارات
 function renderProperties() {
 const container = document.getElementById('properties-container');
 container.innerHTML = '';
 properties.forEach(p => {
 const badgeClass = p.status === 'متاحة' ? 'available' : 'booked';
 container.innerHTML += `
 <div class="prop-card">
 <div class="prop-header">
 <h3>${p.title}</h3>
 <span class="badge ${badgeClass}">${p.status}</span>
 </div>
 <p style="color: var(--muted); font-size: 14px;">المساحة: ${p.area} متر مربع</p>
 <p style="font-size: 18px; font-weight: 900; color: var(--accent-cyan);">${p.price.toLocaleString()} ج.م</p>
 </div>
 `;
 });
 localStorage.setItem('crm_properties', JSON.stringify(properties));
 updateDashboard();
 }

 // إدارة المودال
 const clientModal = document.getElementById('client-modal');
 const propModal = document.getElementById('prop-modal');

 document.getElementById('open-add-client-modal').onclick = () => clientModal.classList.add('active');
 document.getElementById('open-add-prop-modal').onclick = () => propModal.classList.add('active');

 document.querySelectorAll('.close-modal').forEach(btn => {
 btn.onclick = () => {
 clientModal.classList.remove('active');
 propModal.classList.remove('active');
 };
 });

 // إضافة عميل جديد
 document.getElementById('client-form').onsubmit = (e) => {
 e.preventDefault();
 const newClient = {
 id: Date.now(),
 name: document.getElementById('client-name').value,
 phone: document.getElementById('client-phone').value,
 interest: document.getElementById('client-interest').value,
 status: document.getElementById('client-status').value
 };
 clients.push(newClient);
 renderClients();
 clientModal.classList.remove('active');
 e.target.reset();
 };

 // إضافة وحدة جديدة
 document.getElementById('prop-form').onsubmit = (e) => {
 e.preventDefault();
 const newProp = {
 id: Date.now(),
 title: document.getElementById('prop-title').value,
 price: parseFloat(document.getElementById('prop-price').value),
 area: parseFloat(document.getElementById('prop-area').value),
 status: document.getElementById('prop-status').value
 };
 properties.push(newProp);
 renderProperties();
 propModal.classList.remove('active');
 e.target.reset();
 };

 // حاسبة المبيعات والعمولات العاملة
 const calcPrice = document.getElementById('calc-price');
 const calcDownPct = document.getElementById('calc-down-payment-pct');
 const calcYears = document.getElementById('calc-years');
 const calcCommPct = document.getElementById('calc-commission-pct');

 function calculateResults() {
 const price = parseFloat(calcPrice.value) || 0;
 const downPct = parseFloat(calcDownPct.value) || 0;
 const years = parseFloat(calcYears.value) || 1;
 const commPct = parseFloat(calcCommPct.value) || 0;

 const downPayment = price * (downPct / 100);
 const remainingAmount = price - downPayment;
 const totalMonths = years * 12;
 const monthlyInstallment = remainingAmount / totalMonths;
 const commission = price * (commPct / 100);

 document.getElementById('res-down-payment').textContent = downPayment.toLocaleString() + ' ج.م';
 document.getElementById('res-monthly-installment').textContent = Math.round(monthlyInstallment).toLocaleString() + ' ج.م';
 document.getElementById('res-commission').textContent = commission.toLocaleString() + ' ج.م';
 }

 [calcPrice, calcDownPct, calcYears, calcCommPct].forEach(input => {
 input.addEventListener('input', calculateResults);
 });

 // التشغيل الأولي
 renderClients();
 renderProperties();
 calculateResults();
});