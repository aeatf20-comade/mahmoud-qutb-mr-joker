class QutbStreamApp {
 constructor() {
 this.mediaList = [
 { id: 1, title: 'ملحمة الأبطال', category: 'أكشن', year: '2025' },
 { id: 2, title: 'أسرار الكون', category: 'وثائقي', year: '2024' }
 ];
 this.init();
 }
 init() {
 const savedProfile = localStorage.getItem('qutb_profile');
 if (savedProfile) document.getElementById('profile-gate').style.display = 'none';
 this.renderMedia();
 this.calculateMetrics();
 }
 selectProfile(type) {
 localStorage.setItem('qutb_profile', type);
 document.getElementById('profile-gate').style.display = 'none';
 }
 renderMedia() {
 const grid = document.getElementById('mediaGrid');
 grid.innerHTML = this.mediaList.map(m => `<div class="media-card"><h3>${m.title}</h3><p>${m.category}</p></div>`).join('');
 }
 calculateMetrics() {
 const subs = parseFloat(document.getElementById('subCount').value) || 0;
 const price = 19.99;
 const mrr = subs * price;
 document.getElementById('resMRR').textContent = '$' + mrr.toLocaleString();
 document.getElementById('resARPU').textContent = '$' + price.toFixed(2);
 }
}
const app = new QutbStreamApp();