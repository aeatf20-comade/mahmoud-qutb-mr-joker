document.addEventListener('DOMContentLoaded', () => {
 const projectTypeSelect = document.getElementById('project-type');
 const usersCountInput = document.getElementById('users-count');
 const monetizationInput = document.getElementById('monetization');
 const calcBtn = document.getElementById('calc-btn');

 const resCost = document.getElementById('res-cost');
 const resRevenue = document.getElementById('res-revenue');
 const resProfit = document.getElementById('res-profit');

 function calculateProject() {
 const baseCost = parseFloat(projectTypeSelect.value) || 0;
 const users = parseFloat(usersCountInput.value) || 0;
 const arpu = parseFloat(monetizationInput.value) || 0;

 const monthlyRevenue = users * arpu;
 const estimatedDevelopmentCost = baseCost;
 // صافي الربح بعد خصم تكاليف التشغيل التقديرية (30% من العائد شهرياً)
 const monthlyOperatingCost = monthlyRevenue * 0.3;
 const netMonthlyProfit = monthlyRevenue - monthlyOperatingCost;

 resCost.textContent = `$${estimatedDevelopmentCost.toLocaleString()}`;
 resRevenue.textContent = `$${monthlyRevenue.toLocaleString()}`;
 resProfit.textContent = `$${netMonthlyProfit.toLocaleString()}`;
 }

 calcBtn.addEventListener('click', calculateProject);
 projectTypeSelect.addEventListener('change', calculateProject);
 usersCountInput.addEventListener('input', calculateProject);
 monetizationInput.addEventListener('input', calculateProject);

 // التشغيل الأول للحسابات
 calculateProject();

 // معالجة نموذج الاتصال
 const contactForm = document.getElementById('contact-form');
 const formSuccess = document.getElementById('form-success');

 contactForm.addEventListener('submit', (e) => {
 e.preventDefault();
 contactForm.reset();
 formSuccess.classList.remove('hidden');
 setTimeout(() => {
 formSuccess.classList.add('hidden');
 }, 5000);
 });
});
