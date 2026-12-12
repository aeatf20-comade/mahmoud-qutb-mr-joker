document.addEventListener('DOMContentLoaded', () => {
 // استرجاع البيانات من التخزين المحلي أو إنشاء بيانات افتراضية
 let appointments = JSON.parse(localStorage.getItem('clinic_appointments')) || [
 { id: 1, name: 'محمد إبراهيم', phone: '01012345678', type: 'كشف جديد', price: 200, status: 'منتظر' },
 { id: 2, name: 'فاطمة علي', phone: '01298765432', type: 'إعادة', price: 100, status: 'تم الكشف' }
 ];

 const navBtns = document.querySelectorAll('.nav-btn');
 const sections = document.querySelectorAll('.content-section');
 const sectionTitle = document.getElementById('section-title');

 // التنقل بين الأقسام
 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 sections.forEach(s => s.classList.remove('active'));
 
 btn.classList.add('active');
 const targetId = btn.getAttribute('data-target');
 document.getElementById(targetId).classList.add('active');
 sectionTitle.textContent = btn.textContent;
 });
 });

 // نموذج الحجز السريع
 const quickForm = document.getElementById('quick-booking-form');
 quickForm.addEventListener('submit', (e) => {
 e.preventDefault();
 const name = document.getElementById('qb-name').value;
 const phone = document.getElementById('qb-phone').value;
 const type = document.getElementById('qb-type').value;
 
 let price = 200;
 if (type === 'إعادة') price = 100;
 if (type === 'استشارة') price = 150;

 const newAppointment = {
 id: Date.now(),
 name,
 phone,
 type,
 price,
 status: 'منتظر'
 };

 appointments.push(newAppointment);
 saveAndRefresh();
 quickForm.reset();
 alert('تم إضافة الحجز بنجاح يا فندم!');
 });

 function saveAndRefresh() {
 localStorage.setItem('clinic_appointments', JSON.stringify(appointments));
 renderDashboard();
 renderAppointments();
 renderPatients();
 calculateFinance();
 }

 function renderDashboard() {
 document.getElementById('stat-today-patients').textContent = appointments.length;
 let totalRev = appointments.reduce((sum, item) => sum + item.price, 0);
 document.getElementById('stat-today-revenue').textContent = totalRev + ' ج.م';
 }

 function renderAppointments() {
 const tbody = document.querySelector('#appointments-table tbody');
 tbody.innerHTML = '';
 
 appointments.forEach(app => {
 const tr = document.createElement('tr');
 tr.innerHTML = `
 <td>${app.name}</td>
 <td>${app.phone}</td>
 <td>${app.type}</td>
 <td><span style="color: var(--accent);">${app.status}</span></td>
 <td><button onclick="deleteAppointment(${app.id})" style="background: #EF4444; color: white; border: none; padding: 6px 12px; border-radius: 4px; cursor: pointer;">حذف</button></td>
 `;
 tbody.appendChild(tr);
 });
 }

 window.deleteAppointment = function(id) {
 appointments = appointments.filter(a => a.id !== id);
 saveAndRefresh();
 };

 function renderPatients() {
 const grid = document.getElementById('patients-grid-container');
 grid.innerHTML = '';

 appointments.forEach(app => {
 const card = document.createElement('div');
 card.className = 'patient-card';
 card.innerHTML = `
 <h4>${app.name}</h4>
 <p>التليفون: ${app.phone}</p>
 <p>آخر زيارة: ${app.type}</p>
 `;
 grid.appendChild(card);
 });
 }

 // حاسبة الأرباح
 const calcBtn = document.getElementById('calc-btn');
 calcBtn.addEventListener('click', calculateFinance);

 function calculateFinance() {
 let totalRev = appointments.reduce((sum, item) => sum + item.price, 0);
 let expenses = parseFloat(document.getElementById('fin-expenses').value) || 0;
 let netProfit = totalRev - expenses;

 document.getElementById('fin-total-revenue').textContent = totalRev + ' ج.م';
 document.getElementById('fin-net-profit').textContent = netProfit + ' ج.م';
 }

 // التشغيل الأولي
 saveAndRefresh();
});
