// إدارة البيانات ومنطق التطبيق الكامل - Mahmoud Qutb Systems
document.addEventListener('DOMContentLoaded', () => {
 // بيانات افتراضية أولية للمهام
 const defaultTasks = [
 { id: 101, title: 'تحليل مبيعات الربع الثالث', agent: 'جابر (تحليل بيانات)', status: 'منجز', time: '12 دقيقة' },
 { id: 102, title: 'توليد محتوى تسويقي لـ Let\'s English', agent: 'سارة (محتوى)', status: 'قيد التنفيذ', time: '25 دقيقة' },
 { id: 103, title: 'تنظيم جدول مواعيد العملاء', agent: 'رامي (متابعة)', status: 'معلق', time: '5 دقائق' },
 { id: 104, title: 'الرد على استفسارات الدعم الفني', agent: 'منى (دعم فني)', status: 'منجز', time: '8 دقائق' }
 ];

 let tasks = JSON.parse(localStorage.getItem('mq_ai_tasks')) || defaultTasks;

 // عناصر الواجهة
 const navItems = document.querySelectorAll('.nav-item');
 const tabContents = document.querySelectorAll('.tab-content');
 const pageTitle = document.getElementById('page-title');
 
 // التنقل بين التبويبات
 navItems.forEach(item => {
 item.addEventListener('click', (e) => {
 e.preventDefault();
 navItems.forEach(nav => nav.classList.remove('active'));
 tabContents.forEach(tab => tab.classList.remove('active'));
 
 item.classList.add('active');
 const targetTab = document.getElementById(`tab-${item.dataset.tab}`);
 targetTab.classList.add('active');
 
 // تغيير عنوان الصفحة العلوي
 pageTitle.textContent = item.textContent;
 });
 });

 // دوال العرض والتحديث
 function renderAll() {
 renderDashboardStats();
 renderRecentTasks();
 renderTasksGrid(tasks);
 saveToLocalStorage();
 }

 function renderDashboardStats() {
 document.getElementById('total-tasks-count').textContent = tasks.length;
 const completed = tasks.filter(t => t.status === 'منجز').length;
 document.getElementById('completed-tasks-count').textContent = completed;
 }

 function renderRecentTasks() {
 const tbody = document.getElementById('recent-tasks-tbody');
 tbody.innerHTML = '';
 tasks.slice(-4).reverse().forEach(task => {
 const tr = document.createElement('tr');
 tr.innerHTML = `
 <td>#${task.id}</td>
 <td>${task.title}</td>
 <td>${task.agent}</td>
 <td><span class="status-badge ${task.status.replace(/\s+/g, '-')}">${task.status}</span></td>
 <td>${task.time}</td>
 `;
 tbody.appendChild(tr);
 });
 }

 function renderTasksGrid(dataList) {
 const grid = document.getElementById('tasks-grid-container');
 grid.innerHTML = '';
 if(dataList.length === 0) {
 grid.innerHTML = '<p style="color: var(--muted);">مفيش مهام مطابقة للبحث.</p>';
 return;
 }
 dataList.forEach(task => {
 const card = document.createElement('div');
 card.className = 'task-card';
 card.innerHTML = `
 <h3>مهمة #${task.id}</h3>
 <p style="margin: 10px 0; font-weight: bold;">${task.title}</p>
 <p style="color: var(--muted); font-size: 0.9rem;">الوكيل: ${task.agent}</p>
 <span class="status-badge ${task.status.replace(/\s+/g, '-')}">${task.status}</span>
 <div style="margin-top: 15px; display: flex; justify-content: space-between;">
 <button class="btn btn-primary" style="padding: 6px 12px; font-size: 0.8rem;" onclick="window.toggleTaskStatus(${task.id})">تبديل الحالة</button>
 <button class="btn" style="background: rgba(239, 68, 68, 0.2); color: #EF4444; padding: 6px 12px; font-size: 0.8rem;" onclick="window.deleteTask(${task.id})">حذف</button>
 </div>
 `;
 grid.appendChild(card);
 });
 }

 function saveToLocalStorage() {
 localStorage.setItem('mq_ai_tasks', JSON.stringify(tasks));
 }

 // إدارة نافذة إضافة مهمة
 const modal = document.getElementById('task-modal');
 document.getElementById('open-new-task-modal').addEventListener('click', () => {
 modal.style.display = 'flex';
 });
 document.getElementById('close-modal').addEventListener('click', () => {
 modal.style.display = 'none';
 });

 document.getElementById('new-task-form').addEventListener('submit', (e) => {
 e.preventDefault();
 const title = document.getElementById('task-title').value;
 const agent = document.getElementById('task-agent').value;
 const status = document.getElementById('task-status').value;

 const newTask = {
 id: Date.now().toString().slice(-4),
 title,
 agent,
 status,
 time: 'أينعت للتو'
 };

 tasks.push(newTask);
 renderAll();
 modal.style.display = 'none';
 document.getElementById('new-task-form').reset();
 });

 // دوال التفاعل العامة
 window.toggleTaskStatus = function(id) {
 tasks = tasks.map(t => {
 if(t.id == id) {
 if(t.status === 'معلق') t.status = 'قيد التنفيذ';
 else if(t.status === 'قيد التنفيذ') t.status = 'منجز';
 else t.status = 'معلق';
 }
 return t;
 });
 renderAll();
 };

 window.deleteTask = function(id) {
 tasks = tasks.filter(t => t.id != id);
 renderAll();
 };

 // البحث والفلاتر
 const searchInput = document.getElementById('search-input');
 const filterStatus = document.getElementById('filter-status');

 function filterTasks() {
 const query = searchInput.value.toLowerCase();
 const statusVal = filterStatus.value;

 const filtered = tasks.filter(t => {
 const matchQuery = t.title.toLowerCase().includes(query) || t.agent.toLowerCase().includes(query);
 const matchStatus = (statusVal === 'كل الحالات' || t.status === statusVal);
 return matchQuery && matchStatus;
 });
 renderTasksGrid(filtered);
 }

 searchInput.addEventListener('input', filterTasks);
 filterStatus.addEventListener('change', filterTasks);

 // حاسبة الأرباح والعائد (ROI Calculator)
 document.getElementById('calc-btn').addEventListener('click', () => {
 const tasksNum = parseFloat(document.getElementById('calc-tasks').value) || 0;
 const timeSavedMin = parseFloat(document.getElementById('calc-time').value) || 0;
 const hourlyRate = parseFloat(document.getElementById('calc-rate').value) || 0;

 const totalHoursSaved = (tasksNum * timeSavedMin) / 60;
 const totalMoneySaved = totalHoursSaved * hourlyRate;

 document.getElementById('result-money').textContent = totalMoneySaved.toLocaleString('ar-EG');
 document.getElementById('result-hours').textContent = totalHoursSaved.toFixed(1);
 });

 // التشغيل الأولي
 renderAll();
});