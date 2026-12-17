document.addEventListener('DOMContentLoaded', () => {
  const API_ENDPOINT = 'api/handler';

  const navBtns = document.querySelectorAll('.nav-btn');
  const tabContents = document.querySelectorAll('.tab-content');
  const pageTitle = document.getElementById('page-title');
  const roleSwitcher = document.getElementById('role-switcher');
  const rolePermissionsLabel = document.getElementById('role-permissions-label');
  const toastBanner = document.getElementById('toast-banner');

  const statDealsCount = document.getElementById('stat-deals-count');
  const statDealsValue = document.getElementById('stat-deals-value');
  const statTotal = document.getElementById('stat-total');
  const statInProgress = document.getElementById('stat-in-progress');
  const statCompleted = document.getElementById('stat-completed');

  const dealsTableBody = document.getElementById('deals-table-body');
  const dealStageFilter = document.getElementById('deal-stage-filter');
  const dealModal = document.getElementById('deal-modal');
  const dealModalTitle = document.getElementById('deal-modal-title');
  const openDealModalBtn = document.getElementById('open-deal-modal-btn');
  const closeDealModalBtn = document.getElementById('close-deal-modal-btn');
  const dealForm = document.getElementById('deal-form');

  const tasksTableBody = document.getElementById('tasks-table-body');
  const taskStatusFilter = document.getElementById('task-status-filter');
  const taskModal = document.getElementById('task-modal');
  const modalTitle = document.getElementById('modal-title');
  const openAddModalBtn = document.getElementById('open-add-modal-btn');
  const closeModalBtn = document.getElementById('close-modal-btn');
  const taskForm = document.getElementById('task-form');

  const integrationStatusText = document.getElementById('integration-status-text');
  const toggleIntegrationBtn = document.getElementById('toggle-integration-btn');

  const calcBtn = document.getElementById('calc-btn');
  const calcResult = document.getElementById('calc-result');

  let currentRole = 'admin';
  let toastTimer = null;

  let integration = { websiteConnected: true, lastSync: new Date().toISOString() };
  let deals = [
    { id: 101, clientName: 'أحمد المنشاوي', company: 'شركة النور للتجارة', amount: 45000, stage: 'مكتملة', followUpDate: '2026-12-20' },
    { id: 102, clientName: 'سارة عبد الرحمن', company: 'مؤسسة الفجر الرقمي', amount: 32000, stage: 'قيد التفاوض', followUpDate: '2026-12-24' },
    { id: 103, clientName: 'كريم الشافعي', company: 'مجموعة الدلتا اللوجستية', amount: 58000, stage: 'جديدة', followUpDate: '2026-12-28' },
  ];
  let tasks = [
    { id: 1, title: 'متابعة عقود العملاء الجدد', category: 'مبيعات', priority: 'عالية', status: 'قيد التنفيذ', dueDate: '2026-12-22' },
    { id: 2, title: 'تحديث لوحة المؤشرات التشغيلية', category: 'عمليات', priority: 'متوسطة', status: 'جديدة', dueDate: '2026-12-25' },
    { id: 3, title: 'مراجعة الأداء الأسبوعي للفريق', category: 'إدارة', priority: 'عالية', status: 'مكتملة', dueDate: '2026-12-18' },
  ];

  function showToast(msg) {
    toastBanner.textContent = msg;
    toastBanner.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBanner.classList.remove('visible'), 3200);
  }

  function canEditSales() {
    return currentRole === 'admin' || currentRole === 'sales';
  }

  function canEditOperations() {
    return currentRole === 'admin' || currentRole === 'operations';
  }

  function formatMoney(val) {
    return `${(Number(val) || 0).toLocaleString('en-US')} ج.م`;
  }

  function createCell(text) {
    const td = document.createElement('td');
    td.textContent = String(text ?? '');
    return td;
  }

  function createBadgeCell(text, badgeClass) {
    const td = document.createElement('td');
    const span = document.createElement('span');
    span.className = `badge ${badgeClass}`;
    span.textContent = String(text ?? '');
    td.appendChild(span);
    return td;
  }

  function updateKpis() {
    const totalDealsValue = deals
      .filter((d) => d.stage !== 'مفقودة')
      .reduce((sum, d) => sum + (Number(d.amount) || 0), 0);
    const inProgressCount = tasks.filter((t) => t.status === 'قيد التنفيذ').length;
    const completedCount = tasks.filter((t) => t.status === 'مكتملة').length;

    statDealsCount.textContent = String(deals.length);
    statDealsValue.textContent = formatMoney(totalDealsValue);
    statTotal.textContent = String(tasks.length);
    statInProgress.textContent = String(inProgressCount);
    statCompleted.textContent = String(completedCount);
  }

  function renderIntegration() {
    const active = Boolean(integration.websiteConnected);
    integrationStatusText.textContent = active
      ? 'الحالة: متصل حياً بقاعدة بيانات الـ CRM لاستقبال طلبات الموقع تلقائياً ✅'
      : 'الحالة: الربط متوقف مؤقتاً — اضغط لتفعيل استقبال العملاء من الموقع ⏸️';
    toggleIntegrationBtn.disabled = !canEditOperations();
  }

  function renderDeals() {
    dealsTableBody.textContent = '';
    const stageVal = dealStageFilter.value;
    const filtered = stageVal === 'all' ? deals : deals.filter((d) => d.stage === stageVal);
    const editable = canEditSales();
    openDealModalBtn.disabled = !editable;

    filtered.forEach((deal) => {
      const tr = document.createElement('tr');
      let badgeClass = 'info';
      if (deal.stage === 'مكتملة') badgeClass = 'success';
      else if (deal.stage === 'قيد التفاوض') badgeClass = 'warning';
      else if (deal.stage === 'مفقودة') badgeClass = 'danger';

      tr.appendChild(createCell(deal.clientName));
      tr.appendChild(createCell(deal.company));
      tr.appendChild(createCell(formatMoney(deal.amount)));
      tr.appendChild(createBadgeCell(deal.stage, badgeClass));
      tr.appendChild(createCell(deal.followUpDate));

      const actionsTd = document.createElement('td');
      actionsTd.className = 'actions-cell';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'secondary-btn';
      editBtn.textContent = 'تعديل';
      editBtn.disabled = !editable;
      editBtn.addEventListener('click', () => openEditDeal(deal.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'danger-btn';
      delBtn.textContent = 'حذف';
      delBtn.disabled = !editable;
      delBtn.addEventListener('click', () => removeDeal(deal.id));

      actionsTd.appendChild(editBtn);
      actionsTd.appendChild(delBtn);
      tr.appendChild(actionsTd);
      dealsTableBody.appendChild(tr);
    });

    updateKpis();
  }

  function renderTasks() {
    tasksTableBody.textContent = '';
    const statusVal = taskStatusFilter.value;
    const filtered = statusVal === 'all' ? tasks : tasks.filter((t) => t.status === statusVal);
    const editable = canEditOperations();
    openAddModalBtn.disabled = !editable;

    filtered.forEach((task) => {
      const tr = document.createElement('tr');
      let badgeClass = 'info';
      if (task.status === 'مكتملة') badgeClass = 'success';
      else if (task.status === 'قيد التنفيذ') badgeClass = 'warning';

      tr.appendChild(createCell(task.title));
      tr.appendChild(createCell(task.category));
      tr.appendChild(createCell(task.priority));
      tr.appendChild(createBadgeCell(task.status, badgeClass));
      tr.appendChild(createCell(task.dueDate));

      const actionsTd = document.createElement('td');
      actionsTd.className = 'actions-cell';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'secondary-btn';
      editBtn.textContent = 'تعديل';
      editBtn.disabled = !editable;
      editBtn.addEventListener('click', () => openEditTask(task.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'danger-btn';
      delBtn.textContent = 'حذف';
      delBtn.disabled = !editable;
      delBtn.addEventListener('click', () => removeTask(task.id));

      actionsTd.appendChild(editBtn);
      actionsTd.appendChild(delBtn);
      tr.appendChild(actionsTd);
      tasksTableBody.appendChild(tr);
    });

    updateKpis();
  }

  function applyRolePermissions() {
    currentRole = roleSwitcher.value;
    const roleDescriptions = {
      admin: 'صلاحيات كاملة على المبيعات والعمليات والإعدادات',
      sales: 'صلاحية تعديل الصفقات والعملاء (عرض العمليات للقراءة فقط)',
      operations: 'صلاحية إدارة المهام وربط الموقع (عرض المبيعات للقراءة فقط)',
    };
    rolePermissionsLabel.textContent = roleDescriptions[currentRole] || '';
    renderDeals();
    renderTasks();
    renderIntegration();
  }

  roleSwitcher.addEventListener('change', () => {
    applyRolePermissions();
    showToast(`تم التبديل إلى صلاحية: ${roleSwitcher.options[roleSwitcher.selectedIndex].text}`);
  });

  navBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      navBtns.forEach((b) => b.classList.remove('active'));
      tabContents.forEach((t) => t.classList.remove('active'));
      btn.classList.add('active');
      const targetTab = document.getElementById(btn.getAttribute('data-tab'));
      if (targetTab) targetTab.classList.add('active');
      pageTitle.textContent = btn.textContent;
    });
  });

  dealStageFilter.addEventListener('change', renderDeals);
  taskStatusFilter.addEventListener('change', renderTasks);

  // --- إدارة الصفقات (Deals CRUD) ---
  function openEditDeal(id) {
    if (!canEditSales()) return;
    const deal = deals.find((d) => Number(d.id) === Number(id));
    if (!deal) return;
    document.getElementById('deal-id').value = String(deal.id);
    document.getElementById('deal-client-input').value = deal.clientName;
    document.getElementById('deal-company-input').value = deal.company;
    document.getElementById('deal-amount-input').value = String(deal.amount);
    document.getElementById('deal-stage-input').value = deal.stage;
    document.getElementById('deal-date-input').value = deal.followUpDate;
    dealModalTitle.textContent = 'تعديل بيانات الصفقة';
    dealModal.classList.add('open');
  }

  async function removeDeal(id) {
    if (!canEditSales()) return;
    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'deal', action: 'delete', id }),
      });
      const json = await res.json();
      if (json.ok) {
        deals = deals.filter((d) => Number(d.id) !== Number(id));
        renderDeals();
        showToast('تم حذف الصفقة وحفظ التحديث');
        return;
      }
    } catch (_) {}
    deals = deals.filter((d) => Number(d.id) !== Number(id));
    renderDeals();
    showToast('تم حذف الصفقة محلياً');
  }

  openDealModalBtn.addEventListener('click', () => {
    if (!canEditSales()) return;
    document.getElementById('deal-id').value = '';
    dealForm.reset();
    document.getElementById('deal-date-input').value = new Date().toISOString().slice(0, 10);
    dealModalTitle.textContent = 'إضافة صفقة جديدة';
    dealModal.classList.add('open');
  });

  closeDealModalBtn.addEventListener('click', () => dealModal.classList.remove('open'));

  dealForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canEditSales()) return;
    const idRaw = document.getElementById('deal-id').value;
    const dealData = {
      clientName: document.getElementById('deal-client-input').value.trim(),
      company: document.getElementById('deal-company-input').value.trim(),
      amount: Number(document.getElementById('deal-amount-input').value) || 0,
      stage: document.getElementById('deal-stage-input').value,
      followUpDate: document.getElementById('deal-date-input').value,
    };
    if (!dealData.clientName || !dealData.company || !dealData.followUpDate) return;

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'deal',
          action: idRaw ? 'update' : 'create',
          id: idRaw ? Number(idRaw) : undefined,
          ...dealData,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        if (idRaw) {
          const idx = deals.findIndex((d) => Number(d.id) === Number(idRaw));
          if (idx !== -1) deals[idx] = json.item || { id: Number(idRaw), ...dealData };
        } else {
          deals.unshift(json.item || { id: Date.now(), ...dealData });
        }
        renderDeals();
        dealModal.classList.remove('open');
        showToast(json.message || 'تم حفظ الصفقة بنجاح');
        return;
      }
    } catch (_) {}

    if (idRaw) {
      const idx = deals.findIndex((d) => Number(d.id) === Number(idRaw));
      if (idx !== -1) deals[idx] = { id: Number(idRaw), ...dealData };
    } else {
      deals.unshift({ id: Date.now(), ...dealData });
    }
    renderDeals();
    dealModal.classList.remove('open');
    showToast('تم حفظ الصفقة في الذاكرة المحلية');
  });

  // --- إدارة المهام (Tasks CRUD) ---
  function openEditTask(id) {
    if (!canEditOperations()) return;
    const task = tasks.find((t) => Number(t.id) === Number(id));
    if (!task) return;
    document.getElementById('task-id').value = String(task.id);
    document.getElementById('task-title-input').value = task.title;
    document.getElementById('task-category-input').value = task.category;
    document.getElementById('task-priority-input').value = task.priority;
    document.getElementById('task-status-input').value = task.status;
    document.getElementById('task-date-input').value = task.dueDate;
    modalTitle.textContent = 'تعديل المهمة';
    taskModal.classList.add('open');
  }

  async function removeTask(id) {
    if (!canEditOperations()) return;
    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity: 'task', action: 'delete', id }),
      });
      const json = await res.json();
      if (json.ok) {
        tasks = tasks.filter((t) => Number(t.id) !== Number(id));
        renderTasks();
        showToast('تم حذف المهمة وحفظ التحديث');
        return;
      }
    } catch (_) {}
    tasks = tasks.filter((t) => Number(t.id) !== Number(id));
    renderTasks();
    showToast('تم حذف المهمة محلياً');
  }

  openAddModalBtn.addEventListener('click', () => {
    if (!canEditOperations()) return;
    document.getElementById('task-id').value = '';
    taskForm.reset();
    document.getElementById('task-date-input').value = new Date().toISOString().slice(0, 10);
    modalTitle.textContent = 'إضافة مهمة جديدة';
    taskModal.classList.add('open');
  });

  closeModalBtn.addEventListener('click', () => taskModal.classList.remove('open'));

  taskForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!canEditOperations()) return;
    const idRaw = document.getElementById('task-id').value;
    const taskData = {
      title: document.getElementById('task-title-input').value.trim(),
      category: document.getElementById('task-category-input').value.trim(),
      priority: document.getElementById('task-priority-input').value,
      status: document.getElementById('task-status-input').value,
      dueDate: document.getElementById('task-date-input').value,
    };
    if (!taskData.title || !taskData.category || !taskData.dueDate) return;

    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          entity: 'task',
          action: idRaw ? 'update' : 'create',
          id: idRaw ? Number(idRaw) : undefined,
          ...taskData,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        if (idRaw) {
          const idx = tasks.findIndex((t) => Number(t.id) === Number(idRaw));
          if (idx !== -1) tasks[idx] = json.item || { id: Number(idRaw), ...taskData };
        } else {
          tasks.unshift(json.item || { id: Date.now(), ...taskData });
        }
        renderTasks();
        taskModal.classList.remove('open');
        showToast(json.message || 'تم حفظ المهمة بنجاح');
        return;
      }
    } catch (_) {}

    if (idRaw) {
      const idx = tasks.findIndex((t) => Number(t.id) === Number(idRaw));
      if (idx !== -1) tasks[idx] = { id: Number(idRaw), ...taskData };
    } else {
      tasks.unshift({ id: Date.now(), ...taskData });
    }
    renderTasks();
    taskModal.classList.remove('open');
    showToast('تم حفظ المهمة في الذاكرة المحلية');
  });

  toggleIntegrationBtn.addEventListener('click', async () => {
    if (!canEditOperations()) return;
    const nextState = !integration.websiteConnected;
    try {
      const res = await fetch(API_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'toggle_integration', websiteConnected: nextState }),
      });
      const json = await res.json();
      if (json.ok && json.data?.integration) {
        integration = json.data.integration;
        renderIntegration();
        showToast(json.message);
        return;
      }
    } catch (_) {}
    integration.websiteConnected = nextState;
    renderIntegration();
    showToast('تم تحديث حالة ربط الموقع');
  });

  // --- حاسبة الأرباح والعمولات ونقطة التعادل ---
  function runProfitCalculator() {
    const revenue = Math.max(0, parseFloat(document.getElementById('calc-revenue').value) || 0);
    const cost = Math.max(0, parseFloat(document.getElementById('calc-cost').value) || 0);
    const commRate = Math.min(95, Math.max(0, parseFloat(document.getElementById('calc-commission-rate').value) || 0));

    const commission = (revenue * commRate) / 100;
    const totalOutflow = cost + commission;
    const netProfit = revenue - totalOutflow;
    const netMarginPct = revenue > 0 ? (netProfit / revenue) * 100 : 0;
    const roiPct = totalOutflow > 0 ? (netProfit / totalOutflow) * 100 : 0;
    const breakEvenRevenue = commRate < 100 ? cost / (1 - commRate / 100) : 0;

    calcResult.textContent =
      `عمولة المبيعات (${commRate}%): ${formatMoney(Math.round(commission))} | ` +
      `صافي ربح الشركة: ${formatMoney(Math.round(netProfit))} | ` +
      `هامش الربح الصافي: ${netMarginPct.toFixed(1)}% | ` +
      `العائد ROI: ${roiPct.toFixed(1)}% | ` +
      `إيراد التعادل لتغطية التكلفة والعمولة: ${formatMoney(Math.ceil(breakEvenRevenue))}`;
  }

  calcBtn.addEventListener('click', runProfitCalculator);
  runProfitCalculator();

  async function loadData() {
    try {
      const response = await fetch(API_ENDPOINT);
      const json = await response.json();
      if (json.ok && json.data) {
        if (Array.isArray(json.data.tasks)) tasks = json.data.tasks;
        if (Array.isArray(json.data.deals)) deals = json.data.deals;
        if (json.data.integration) integration = json.data.integration;
      }
    } catch (_) {}
    applyRolePermissions();
  }

  loadData();
});
