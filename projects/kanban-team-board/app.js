document.addEventListener('DOMContentLoaded', () => {
    let tasks = JSON.parse(localStorage.getItem('kanban_tasks')) || [
        { id: '1', title: 'تصميم واجهة المستخدم', description: 'إنشاء تصميم أولي للوحة كانبان', status: 'todo', priority: 'high', dueDate: '2023-12-31' },
        { id: '2', title: 'برمجة منطق التطبيق', description: 'ربط الواجهة بالتخزين المحلي', status: 'in-progress', priority: 'medium', dueDate: '2023-12-25' },
        { id: '3', title: 'إعداد هيكل المشروع', description: 'تقسيم الملفات الأساسية', status: 'done', priority: 'low', dueDate: '2023-12-20' }
    ];

    let currentEditId = null;

    const taskModal = document.getElementById('task-modal');
    const taskForm = document.getElementById('task-form');
    const modalTitle = document.getElementById('modal-title');
    const openAddTaskModalBtn = document.getElementById('open-add-task-modal');
    const closeModalBtn = document.getElementById('close-modal');
    const cancelModalBtn = document.getElementById('cancel-modal');

    const searchInput = document.getElementById('search-input');
    const filterPriority = document.getElementById('filter-priority');
    const filterCategory = document.getElementById('filter-category');

    function saveTasks() {
        localStorage.setItem('kanban_tasks', JSON.stringify(tasks));
        render();
    }

    function calculateProgress() {
        const total = tasks.length;
        if (total === 0) return 0;
        const done = tasks.filter(t => t.status === 'done').length;
        return Math.round((done / total) * 100);
    }

    function renderStats() {
        const totalCount = tasks.length;
        const todoCount = tasks.filter(t => t.status === 'todo').length;
        const inProgressCount = tasks.filter(t => t.status === 'in-progress').length;
        const doneCount = tasks.filter(t => t.status === 'done').length;
        const progress = calculateProgress();

        document.getElementById('total-tasks').textContent = totalCount;
        document.getElementById('todo-tasks').textContent = todoCount;
        document.getElementById('in-progress-tasks').textContent = inProgressCount;
        document.getElementById('done-tasks').textContent = doneCount;

        document.getElementById('progress-fill').style.width = `${progress}%`;
        document.getElementById('progress-text').textContent = `${progress}%`;
    }

    function renderColumns() {
        const statuses = ['todo', 'in-progress', 'done'];
        
        const searchQuery = searchInput.value.toLowerCase();
        const priorityFilter = filterPriority.value;
        const categoryFilter = filterCategory.value;

        statuses.forEach(status => {
            const container = document.getElementById(`tasks-${status}`);
            container.innerHTML = '';

            const filteredTasks = tasks.filter(task => {
                const matchesStatus = task.status === status;
                const matchesSearch = task.title.toLowerCase().includes(searchQuery) || task.description.toLowerCase().includes(searchQuery);
                const matchesPriority = priorityFilter === 'all' || task.priority === priorityFilter;
                const matchesCategory = categoryFilter === 'all' || task.category === categoryFilter;

                return matchesStatus && matchesSearch && matchesPriority && matchesCategory;
            });

            document.getElementById(`count-${status}`).textContent = filteredTasks.length;

            if (filteredTasks.length === 0) {
                container.innerHTML = `<div class="empty-state">لا توجد مهام</div>`;
                return;
            }

            filteredTasks.forEach(task => {
                const card = document.createElement('div');
                card.className = `task-card priority-${task.priority}`;
                card.draggable = true;
                card.dataset.id = task.id;

                card.addEventListener('dragstart', (e) => {
                    e.dataTransfer.setData('text/plain', task.id);
                    card.classList.add('dragging');
                });

                card.addEventListener('dragend', () => {
                    card.classList.remove('dragging');
                });

                const priorityLabels = {
                    low: 'منخفضة',
                    medium: 'متوسطة',
                    high: 'عالية'
                };

                card.innerHTML = `
                    <div class="task-card-header">
                        <h4 class="task-title">${escapeHTML(task.title)}</h4>
                        <span class="task-priority">${priorityLabels[task.priority] || task.priority}</span>
                    </div>
                    <p class="task-desc">${escapeHTML(task.description || '')}</p>
                    <div class="task-footer">
                        <span class="task-date">📅 ${task.dueDate || 'بدون موعد'}</span>
                        <div class="task-actions">
                            <button class="icon-btn edit-btn" title="تعديل" data-id="${task.id}">✏️</button>
                            <button class="icon-btn delete-btn" title="حذف" data-id="${task.id}">🗑️</button>
                        </div>
                    </div>
                `;

                container.appendChild(card);
            });
        });
    }

    function setupDragAndDrop() {
        const columns = document.querySelectorAll('.kanban-tasks');

        columns.forEach(column => {
            column.addEventListener('dragover', e => {
                e.preventDefault();
                column.classList.add('drag-over');
            });

            column.addEventListener('dragleave', () => {
                column.classList.remove('drag-over');
            });

            column.addEventListener('drop', e => {
                e.preventDefault();
                column.classList.remove('drag-over');
                const taskId = e.dataTransfer.getData('text/plain');
                const newStatus = column.dataset.status;

                const task = tasks.find(t => t.id === taskId);
                if (task && task.status !== newStatus) {
                    task.status = newStatus;
                    saveTasks();
                }
            });
        });
    }

    function escapeHTML(str) {
        return str.replace(/[&<>'"]/g, 
            tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
        );
    }

    function render() {
        renderStats();
        renderColumns();
    }

    openAddTaskModalBtn.addEventListener('click', () => {
        currentEditId = null;
        modalTitle.textContent = 'إضافة مهمة جديدة';
        taskForm.reset();
        taskModal.classList.add('active');
    });

    closeModalBtn.addEventListener('click', () => {
        taskModal.classList.remove('active');
    });

    cancelModalBtn.addEventListener('click', () => {
        taskModal.classList.remove('active');
    });

    taskModal.addEventListener('click', (e) => {
        if (e.target === taskModal) {
            taskModal.classList.remove('active');
        }
    });

    taskForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = document.getElementById('task-title-input').value.trim();
        const description = document.getElementById('task-desc-input').value.trim();
        const priority = document.getElementById('task-priority-input').value;
        const dueDate = document.getElementById('task-date-input').value;
        const category = document.getElementById('task-category-input').value;
        const status = document.getElementById('task-status-input').value;

        if (!title) return;

        if (currentEditId) {
            const task = tasks.find(t => t.id === currentEditId);
            if (task) {
                task.title = title;
                task.description = description;
                task.priority = priority;
                task.dueDate = dueDate;
                task.category = category;
                task.status = status;
            }
        } else {
            const newTask = {
                id: Date.now().toString(),
                title,
                description,
                priority,
                dueDate,
                category,
                status
            };
            tasks.push(newTask);
        }

        saveTasks();
        taskModal.classList.remove('active');
    });

    document.addEventListener('click', (e) => {
        if (e.target.classList.contains('delete-btn')) {
            const id = e.target.dataset.id;
            if (confirm('هل أنت متأكد من حذف هذه المهمة؟')) {
                tasks = tasks.filter(t => t.id !== id);
                saveTasks();
            }
        }

        if (e.target.classList.contains('edit-btn')) {
            const id = e.target.dataset.id;
            const task = tasks.find(t => t.id === id);
            if (task) {
                currentEditId = task.id;
                modalTitle.textContent = 'تعديل المهمة';
                document.getElementById('task-title-input').value = task.title;
                document.getElementById('task-desc-input').value = task.description || '';
                document.getElementById('task-priority-input').value = task.priority;
                document.getElementById('task-date-input').value = task.dueDate || '';
                document.getElementById('task-category-input').value = task.category || 'general';
                document.getElementById('task-status-input').value = task.status;
                taskModal.classList.add('active');
            }
        }
    });

    searchInput.addEventListener('input', renderColumns);
    filterPriority.addEventListener('change', renderColumns);
    filterCategory.addEventListener('change', renderColumns);

    document.getElementById('clear-completed').addEventListener('click', () => {
        if (confirm('هل تريد حذف جميع المهام المنجزة؟')) {
            tasks = tasks.filter(t => t.status !== 'done');
            saveTasks();
        }
    });

    setupDragAndDrop();
    render();
});