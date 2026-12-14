document.addEventListener('DOMContentLoaded', () => {
 // التبديل بين التبويبات
 const navBtns = document.querySelectorAll('.nav-btn');
 const tabContents = document.querySelectorAll('.tab-content');
 const pageTitle = document.getElementById('page-title');

 const titles = {
 'dashboard': 'لوحة المؤشرات العامة',
 'sales': 'إدارة المبيعات والصفقات',
 'operations': 'العمليات والأدوات وربط الموقع',
 'calculator': 'حاسبة العائد والعمولات'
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

 // جلب البيانات من الـ API مع fallback محلي
 async function loadData() {
 try {
 const response = await fetch('api/handler');
 if (response.ok) {
 const data = await response.json();
 console.log('تم استرجاع البيانات بنجاح:', data);
 }
 } catch (error) {
 console.log('العمل بنظام التخزين المحلي الاحتياطي:', error);
 }
 }
 loadData();

 // منطق الحاسبة (محرك المعادلات الشامل)
 const calcBtn = document.getElementById('calc-btn');
 const calcResult = document.getElementById('calc-result');

 calcBtn.addEventListener('click', () => {
 const amount = parseFloat(document.getElementById('calc-amount').value) || 0;
 const rate = parseFloat(document.getElementById('calc-rate').value) || 0;

 // حساب العمولة وصافي العائد
 const commission = (amount * rate) / 100;
 const netRevenue = amount - commission;

 calcResult.innerHTML = `
 إجمالي قيمة الصفقة: $${amount.toLocaleString()}<br>
 مبلغ عمولة المبيعات (${rate}%): $${commission.toLocaleString()}<br>
 صافي العائد للشركة: $${netRevenue.toLocaleString()}
 `;
 });

 // إضافة صفقة جديدة تفاعلياً
 const addDealBtn = document.getElementById('add-deal-btn');
 addDealBtn.addEventListener('click', () => {
 const clientName = prompt('أدخل اسم العميل الجديد:');
 if (!clientName) return;
 const dealValue = prompt('أدخل قيمة الصفقة ($):');
 if (!dealValue) return;

 const tbody = document.getElementById('deals-tbody');
 const newRow = document.createElement('tr');
 newRow.innerHTML = `
 <td>${clientName}</td>
 <td>$${parseFloat(dealValue).toLocaleString()}</td>
 <td><span class="badge warning">جديدة</span></td>
 <td>${new Date().toISOString().split('T')[0]}</td>
 `;
 tbody.appendChild(newRow);
 });
});