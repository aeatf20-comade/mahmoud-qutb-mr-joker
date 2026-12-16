document.addEventListener('DOMContentLoaded', () => {
 const navBtns = document.querySelectorAll('.nav-btn');
 const tabContents = document.querySelectorAll('.tab-content');
 const pageTitle = document.getElementById('page-title');

 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 tabContents.forEach(t => t.classList.remove('active'));
 btn.classList.add('active');
 document.getElementById(btn.getAttribute('data-tab')).classList.add('active');
 pageTitle.textContent = btn.textContent;
 });
 });

 let tasks = [
 { id: 1, title: 'متابعة عقود العملاء الجدد', category: 'مبيعات', priority: 'عالية', status: 'قيد التنفيذ', dueDate: '2025-03-01' },
 { id: 2, title: 'تحديث لوحة المؤشرات التشغيلية', category: 'عمليات', priority: 'متوسطة', status: 'جديدة', dueDate: '2025-03-05' },
 { id: 3, title: 'مراجعة الأداء الأسبوعي للفريق', category: 'إدارة', priority: 'عالية', status: 'مكتملة', dueDate: '2025-02-28' }
 ];

 const tasksTableBody = document.getElementById('tasks-table-body');
 const statTotal = document.getElementById('stat-total');
 const statInProgress = document.getElementById('stat-in-progress');
 const statCompleted = document.getElementById('stat-completed');

 const taskModal = document.getElementById('task-modal');
 const openAddModalBtn = document.getElementById('open-add-modal-btn');
 const closeModalBtn = document.getElementById('close-modal-btn');
 const taskForm = document.getElementById('task-form');
 const modalTitle = document.getElementById('modal-title');

 function renderTasks() {
 tasksTableBody.innerHTML = '';
 let inProgressCount = 0;
 let completedCount = 0;

 tasks.forEach(task => {
 if (task.status === 'قيد التنفيذ') inProgressCount++;
 if (task.status === 'مكتملة') completedCount++;

 let badgeClass = 'info';
 if (task.status === 'مكتملة') badgeClass = 'success';
 if (task.status === 'قيد التنفيذ') badgeClass = 'warning';

 const tr = document.createElement('tr');
 tr.innerHTML = `
 <td>${task.title}</td>
 <td>${task.category}</td>
 <td>${task.priority}</td>
 <td><span class="badge ${badgeClass}">${task.status}</span></td>
 <td>${task.dueDate}</td>
 <td>
 <button class="secondary-btn" onclick="editTask(${task.id})">تعديل</button>
 <button class="danger-btn" onclick="deleteTask(${task.id})">حذف</button>
 </td>
 `;
 tasksTableBody.appendChild(tr);
 });

 statTotal.textContent = tasks.length;
 statInProgress.textContent = inProgressCount;
 statCompleted.textContent = completedCount;
 }

 window.editTask = function(id) {
 const task = tasks.find(t => t.id === id);
 if (!task) return;
 document.getElementById('task-id').value = task.id;
 document.getElementById('task-title-input').value = task.title;
 document.getElementById('task-category-input').value = task.category;
 document.getElementById('task-priority-input').value = task.priority;
 document.getElementById('task-status-input').value = task.status;
 document.getElementById('task-date-input').value = task.dueDate;
 modalTitle.textContent = 'تعديل المهمة';
 taskModal.style.display = 'flex';
 };

 window.deleteTask = async function(id) {
 try {
 const res = await fetch('/api/handler', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ action: 'delete', id })
 });
 const json = await res.json();
 if (json.ok) {
 tasks = tasks.filter(t => t.id !== id);
 renderTasks();
 }
 } catch (e) {
 tasks = tasks.filter(t => t.id !== id);
 renderTasks();
 }
 };

 openAddModalBtn.addEventListener('click', () => {
 document.getElementById('task-id').value = '';
 taskForm.reset();
 modalTitle.textContent = 'إضافة مهمة جديدة';
 taskModal.style.display = 'flex';
 });

 closeModalBtn.addEventListener('click', () => {
 taskModal.style.display = 'none';
 });

 taskForm.addEventListener('submit', async (e) => {
 e.preventDefault();
 const id = document.getElementById('task-id').value;
 const title = document.getElementById('task-title-input').value.trim();
 const category = document.getElementById('task-category-input').value.trim();
 const priority = document.getElementById('task-priority-input').value;
 const status = document.getElementById('task-status-input').value;
 const dueDate = document.getElementById('task-date-input').value;

 if (!title || !category || !dueDate) {
 return;
 }

 const taskData = { title, category, priority, status, dueDate };

 try {
 const res = await fetch('/api/handler', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ action: id ? 'update' : 'create', id: id ? Number(id) : undefined, ...taskData })
 });
 const json = await res.json();
 if (json.ok) {
 if (id) {
 const idx = tasks.findIndex(t => t.id == id);
 if (idx !== -1) tasks[idx] = { id: Number(id), ...taskData };
 } else {
 tasks.push({ id: Date.now(), ...taskData });
 }
 renderTasks();
 taskModal.style.display = 'none';
 }
 } catch (err) {
 if (id) {
 const idx = tasks.findIndex(t => t.id == id);
 if (idx !== -1) tasks[idx] = { id: Number(id), ...taskData };
 } else {
 tasks.push({ id: Date.now(), ...taskData });
 }
 renderTasks();
 taskModal.style.display = 'none';
 }
 });

 const calcBtn = document.getElementById('calc-btn');
 calcBtn.addEventListener('click', () => {
 const total = parseFloat(document.getElementById('calc-total').value) || 1;
 const done = parseFloat(document.getElementById('calc-done').value) || 0;
 const rate = Math.round((done / total) * 100);
 document.getElementById('calc-result').innerHTML = `إجمالي المهام: ${total} | المهام المنجزة: ${done} | معدل الكفاءة والإنجاز: ${rate}%`;
 });

 async function loadData() {
 try {
 const response = await fetch('/api/handler');
 const json = await response.json();
 if(json.ok && json.data.tasks) {
 tasks = json.data.tasks;
 renderTasks();
 }
 } catch (e) {
 renderTasks();
 }
 }
 loadData();
});