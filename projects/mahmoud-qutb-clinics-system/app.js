document.addEventListener('DOMContentLoaded', () => {
 // التنقل بين الشاشات
 const navBtns = document.querySelectorAll('.nav-btn');
 const sections = document.querySelectorAll('.view-section');
 const pageTitle = document.getElementById('page-title');

 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 sections.forEach(s => s.classList.remove('active'));

 btn.classList.add('active');
 const target = btn.getAttribute('data-target');
 document.getElementById(target).classList.add('active');
 pageTitle.textContent = btn.textContent;
 });
 });

 // إدارة بيانات المرضى المحفوظة محلياً
 let patientsData = JSON.parse(localStorage.getItem('clinic_patients')) || [
 { id: 'P-101', name: 'محمود حسن', phone: '01012345678', age: 34, diagnosis: 'التهاب حاد بالحلق' },
 { id: 'P-102', name: 'فاطمة الزهراء', phone: '01298765432', age: 28, diagnosis: 'متابعة حمل' },
 { id: 'P-103', name: 'إبراهيم عادل', phone: '01155544332', age: 45, diagnosis: 'فحص دوري للضغط' }
 ];

 const patientsTbody = document.getElementById('patients-tbody');

 function renderPatients() {
 patientsTbody.innerHTML = '';
 patientsData.forEach((p, index) => {
 const tr = document.createElement('tr');
 tr.innerHTML = `
 <td>${p.id}</td>
 <td>${p.name}</td>
 <td>${p.phone}</td>
 <td>${p.age} سنة</td>
 <td>${p.diagnosis}</td>
 <td><button class="btn-secondary" onclick="deletePatient(${index})">حذف</button></td>
 `;
 patientsTbody.appendChild(tr);
 });
 localStorage.setItem('clinic_patients', JSON.stringify(patientsData));
 }

 window.deletePatient = function(index) {
 patientsData.splice(index, 1);
 renderPatients();
 };

 renderPatients();

 // نافذة إضافة مريض
 const patientModal = document.getElementById('patient-modal');
 const openModalBtn = document.getElementById('open-patient-modal');
 const closeModalBtn = document.getElementById('close-modal');
 const patientForm = document.getElementById('patient-form');

 openModalBtn.addEventListener('click', () => patientModal.classList.add('active'));
 closeModalBtn.addEventListener('click', () => patientModal.classList.remove('active'));

 patientForm.addEventListener('submit', (e) => {
 e.preventDefault();
 const name = document.getElementById('p-name').value;
 const phone = document.getElementById('p-phone').value;
 const age = document.getElementById('p-age').value;
 const diagnosis = document.getElementById('p-diagnosis').value;

 const newPatient = {
 id: 'P-' + Math.floor(100 + Math.random() * 900),
 name,
 phone,
 age,
 diagnosis
 };

 patientsData.push(newPatient);
 renderPatients();
 patientForm.reset();
 patientModal.classList.remove('active');
 });

 // مواعيد الحجوزات
 const appointmentsList = document.getElementById('appointments-list');
 const appointmentsData = [
 { time: '10:00 ص', patient: 'محمود حسن', doctor: 'د. عمرو', status: 'تم الكشف' },
 { time: '11:30 ص', patient: 'فاطمة الزهراء', doctor: 'د. سارة', status: 'منتظر' },
 { time: '01:00 م', patient: 'إبراهيم عادل', doctor: 'د. عمرو', status: 'محجوز' }
 ];

 function renderAppointments() {
 appointmentsList.innerHTML = '';
 appointmentsData.forEach(app => {
 const div = document.createElement('div');
 div.className = 'appointment-item';
 div.innerHTML = `
 <div>
 <strong>${app.time}</strong> - المريض: ${app.patient} (${app.doctor})
 </div>
 <span class="badge">${app.status}</span>
 `;
 appointmentsList.appendChild(div);
 });
 }
 renderAppointments();

 // الحاسبة الطبية والمالية
 const calcBtn = document.getElementById('calc-btn');
 calcBtn.addEventListener('click', () => {
 const visits = parseFloat(document.getElementById('calc-visits').value) || 0;
 const price = parseFloat(document.getElementById('calc-price').value) || 0;
 const expenses = parseFloat(document.getElementById('calc-expenses').value) || 0;
 const doctorRatio = parseFloat(document.getElementById('calc-doctor-ratio').value) || 0;

 const totalRevenue = visits * price;
 const doctorShare = totalRevenue * (doctorRatio / 100);
 const netProfit = totalRevenue - expenses - doctorShare;

 document.getElementById('res-revenue').textContent = totalRevenue.toLocaleString();
 document.getElementById('res-doctor-share').textContent = doctorShare.toLocaleString();
 document.getElementById('res-net-profit').textContent = netProfit.toLocaleString();
 });

 // حساب أولي عند الفتح
 calcBtn.click();
});