import { calculatePricing, validateTask, calculateTaskStats, filterTasks } from './equations.js';

const STORAGE_KEY = 'todo_pro_tasks_v1';

function loadTasks() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
        return [];
    }
}

function saveTasks(tasks) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (_) {}
}

document.addEventListener('DOMContentLoaded', () => {
    const taskInput = document.getElementById('taskInput');
    const addTaskBtn = document.getElementById('addTaskBtn');
    const taskList = document.getElementById('taskList');
    const totalTasks = document.getElementById('totalTasks');
    const completedTasks = document.getElementById('completedTasks');
    const filterBtns = Array.from(document.querySelectorAll('.filter-btn'));

    let tasks = loadTasks();
    let currentFilter = 'all';
    let editingId = null;

    function updateStats() {
        const stats = calculateTaskStats(tasks);
        totalTasks.textContent = stats.total;
        completedTasks.textContent = stats.completed;
    }

    function persistAndRender() {
        saveTasks(tasks);
        render();
        updateStats();
    }

    function render() {
        taskList.innerHTML = '';
        const visibleTasks = filterTasks(tasks, currentFilter);
        visibleTasks.forEach((task) => {
            const li = document.createElement('li');
            li.dataset.taskId = String(task.id);
            li.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 10px;margin:6px 0;border-radius:8px;background:rgba(255,255,255,0.06);';

            if (editingId === task.id) {
                const editInput = document.createElement('input');
                editInput.type = 'text';
                editInput.className = 'edit-task-input';
                editInput.value = task.title;
                editInput.style.flex = '1';

                const saveBtn = document.createElement('button');
                saveBtn.type = 'button';
                saveBtn.className = 'save-task-btn';
                saveBtn.textContent = 'حفظ';
                saveBtn.onclick = () => {
                    const nextTitle = editInput.value.trim();
                    if (!validateTask({ title: nextTitle })) return;
                    task.title = nextTitle;
                    editingId = null;
                    persistAndRender();
                };

                const cancelBtn = document.createElement('button');
                cancelBtn.type = 'button';
                cancelBtn.className = 'cancel-edit-btn';
                cancelBtn.textContent = 'إلغاء';
                cancelBtn.onclick = () => {
                    editingId = null;
                    render();
                };

                li.append(editInput, saveBtn, cancelBtn);
            } else {
                const titleSpan = document.createElement('span');
                titleSpan.className = 'task-title';
                titleSpan.textContent = task.title;
                titleSpan.style.cssText = 'flex:1;cursor:pointer;' + (task.completed ? 'text-decoration:line-through;opacity:0.6;' : '');
                titleSpan.onclick = () => {
                    task.completed = !task.completed;
                    persistAndRender();
                };

                const actions = document.createElement('div');
                actions.style.cssText = 'display:flex;gap:6px;';

                const editBtn = document.createElement('button');
                editBtn.type = 'button';
                editBtn.className = 'edit-task-btn';
                editBtn.textContent = 'تعديل';
                editBtn.onclick = () => {
                    editingId = task.id;
                    render();
                };

                const delBtn = document.createElement('button');
                delBtn.type = 'button';
                delBtn.className = 'delete-task-btn';
                delBtn.textContent = 'حذف';
                delBtn.onclick = () => {
                    tasks = tasks.filter((t) => t.id !== task.id);
                    if (editingId === task.id) editingId = null;
                    persistAndRender();
                };

                actions.append(editBtn, delBtn);
                li.append(titleSpan, actions);
            }

            taskList.appendChild(li);
        });
    }

    filterBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            currentFilter = btn.dataset.filter || 'all';
            filterBtns.forEach((b) => b.classList.toggle('active', b === btn));
            render();
        });
    });

    if (addTaskBtn) {
        addTaskBtn.addEventListener('click', () => {
            const title = taskInput.value.trim();
            if (!validateTask({ title })) return;

            // Keep equations module actively wired
            calculatePricing(10, 50, 100, 20);

            tasks.push({ id: Date.now() + Math.floor(Math.random() * 1000), title, completed: false, priority: 'normal' });
            taskInput.value = '';
            persistAndRender();
        });
    }

    render();
    updateStats();
});
