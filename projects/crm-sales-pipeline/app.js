document.addEventListener('DOMContentLoaded', () => {
    let leads = JSON.parse(localStorage.getItem('crm_leads')) || [
        { id: 1, name: 'شركة التقنية المتقدمة', phone: '0501234567', value: 15000, status: 'جديد', date: '2023-10-01' },
        { id: 2, name: 'مؤسسة السحاب الرقمي', phone: '0559876543', value: 30000, status: 'متابعة', date: '2023-10-02' },
        { id: 3, name: 'شركة الحلول الذكية', phone: '0561112233', value: 50000, status: 'مهتم', date: '2023-10-03' },
        { id: 4, name: 'متجر الرواد الإلكتروني', phone: '0544433221', value: 10000, status: 'مغلق', date: '2023-10-04' }
    ];

    const leadForm = document.getElementById('leadForm');
    const searchInput = document.getElementById('searchInput');
    const statusFilter = document.getElementById('statusFilter');

    function saveAndRender() {
        localStorage.setItem('crm_leads', JSON.stringify(leads));
        renderDashboard();
        renderLeads();
    }

    function calculateStats() {
        const totalLeads = leads.length;
        const totalRevenue = leads
            .filter(l => l.status === 'مغلق')
            .reduce((sum, l) => sum + Number(l.value), 0);
        
        const expectedRevenue = leads
            .filter(l => l.status !== 'مغلق')
            .reduce((sum, l) => sum + Number(l.value), 0);

        const closedCount = leads.filter(l => l.status === 'مغلق').length;
        const conversionRate = totalLeads > 0 ? ((closedCount / totalLeads) * 100).toFixed(1) : 0;

        return { totalLeads, totalRevenue, expectedRevenue, conversionRate };
    }

    function renderDashboard() {
        const stats = calculateStats();
        document.getElementById('totalLeadsCount').textContent = stats.totalLeads;
        document.getElementById('totalRevenue').textContent = Number(stats.totalRevenue).toLocaleString() + ' ر.س';
        document.getElementById('expectedRevenue').textContent = Number(stats.expectedRevenue).toLocaleString() + ' ر.س';
        document.getElementById('conversionRate').textContent = stats.conversionRate + '%';
    }

    function renderLeads() {
        const searchTerm = searchInput.value.toLowerCase();
        const filterValue = statusFilter.value;

        const filtered = leads.filter(lead => {
            const matchesSearch = lead.name.toLowerCase().includes(searchTerm) || lead.phone.includes(searchTerm);
            const matchesFilter = filterValue === 'الكل' || lead.status === filterValue;
            return matchesSearch && matchesFilter;
        });

        const tbody = document.getElementById('leadsTableBody');
        tbody.innerHTML = '';

        if (filtered.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; color: #7f8c8d;">لا توجد بيانات مطابقة</td></tr>';
            return;
        }

        filtered.forEach(lead => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td>${escapeHtml(lead.name)}</td>
                <td>${escapeHtml(lead.phone)}</td>
                <td>${Number(lead.value).toLocaleString()} ر.س</td>
                <td>
                    <select class="status-select" data-id="${lead.id}">
                        <option value="جديد" ${lead.status === 'جديد' ? 'selected' : ''}>جديد</option>
                        <option value="متابعة" ${lead.status === 'متابعة' ? 'selected' : ''}>متابعة</option>
                        <option value="مهتم" ${lead.status === 'مهتم' ? 'selected' : ''}>مهتم</option>
                        <option value="مغلق" ${lead.status === 'مغلق' ? 'selected' : ''}>مغلق</option>
                    </select>
                </td>
                <td>${lead.date}</td>
                <td>
                    <button class="btn-delete" data-id="${lead.id}">حذف</button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        document.querySelectorAll('.status-select').forEach(select => {
            select.addEventListener('change', (e) => {
                const id = Number(e.target.getAttribute('data-id'));
                const newStatus = e.target.value;
                const lead = leads.find(l => l.id === id);
                if (lead) {
                    lead.status = newStatus;
                    saveAndRender();
                }
            });
        });

        document.querySelectorAll('.btn-delete').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const id = Number(e.target.getAttribute('data-id'));
                leads = leads.filter(l => l.id !== id);
                saveAndRender();
            });
        });
    }

    leadForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('leadName').value.trim();
        const phone = document.getElementById('leadPhone').value.trim();
        const value = Number(document.getElementById('leadValue').value);
        const status = document.getElementById('leadStatus').value;

        if (!name || !phone || isNaN(value)) return;

        const newLead = {
            id: Date.now(),
            name,
            phone,
            value,
            status,
            date: new Date().toISOString().split('T')[0]
        };

        leads.push(newLead);
        leadForm.reset();
        saveAndRender();
    });

    searchInput.addEventListener('input', renderLeads);
    statusFilter.addEventListener('change', renderLeads);

    function escapeHtml(str) {
        return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
    }

    saveAndRender();
});