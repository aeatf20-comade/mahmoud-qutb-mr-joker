import { calculateMatchScore, calculateSubscriptionPrice } from './equations.js';

const SHARED_MOVIES_KEY = 'qutbflix_shared_movies';
const SHARED_LEADS_KEY = 'qutbflix_shared_leads';
const syncChannel = typeof BroadcastChannel !== 'undefined'
 ? new BroadcastChannel('qutbflix_crm_sync')
 : null;

function safeParse(key, fallback) {
 try {
 const raw = localStorage.getItem(key);
 return raw ? JSON.parse(raw) : fallback;
 } catch {
 return fallback;
 }
}

function createEl(tag, className, text) {
 const el = document.createElement(tag);
 if (className) el.className = className;
 if (text !== undefined && text !== null) el.textContent = String(text);
 return el;
}

function getMovies() {
 const list = safeParse(SHARED_MOVIES_KEY, []);
 return Array.isArray(list) ? list : [];
}

function saveMovies(list) {
 localStorage.setItem(SHARED_MOVIES_KEY, JSON.stringify(list));
 if (syncChannel) syncChannel.postMessage({ type: 'movies_updated' });
}

function getLeads() {
 const list = safeParse(SHARED_LEADS_KEY, []);
 return Array.isArray(list) ? list : [];
}

function saveLeads(list) {
 localStorage.setItem(SHARED_LEADS_KEY, JSON.stringify(list));
 if (syncChannel) syncChannel.postMessage({ type: 'leads_updated' });
}

function renderMovies() {
 const container = document.getElementById('movie-list');
 if (!container) return;
 container.textContent = '';

 const movies = getMovies();
 if (movies.length === 0) {
 container.appendChild(createEl('p', 'empty', 'لم يتم رفع أفلام جديدة بعد. استخدم النموذج أعلاه لرفع فيلم.'));
 return;
 }

 movies.forEach((m) => {
 const card = createEl('div', 'card item-card');
 const info = createEl('div', 'item-info');
 info.append(
 createEl('strong', '', m.title),
 createEl('span', 'meta', ` | ${m.category} • ${m.duration} دقيقة • ⭐ ${m.rating}`)
 );
 const score = Math.round(calculateMatchScore(['أكشن', 'خيال علمي', 'دراما'], m.genres || [m.category], m.rating || 4, m.views || 500));
 info.appendChild(createEl('div', 'meta', `مؤشر الجاذبية (Match Score): ${score}%`));

 const delBtn = createEl('button', 'btn-danger', 'حذف');
 delBtn.onclick = () => {
 saveMovies(getMovies().filter(x => x.id !== m.id));
 renderMovies();
 };

 card.append(info, delBtn);
 container.appendChild(card);
 });
}

function renderLeads() {
 const container = document.getElementById('leads-list');
 const summary = document.getElementById('crm-summary');
 if (!container) return;
 container.textContent = '';

 const leads = getLeads();
 const totalRevenue = leads.reduce((sum, l) => {
 return sum + calculateSubscriptionPrice(l.plan || 'standard', 'monthly', l.discount || 0);
 }, 0);

 if (summary) {
 summary.textContent = `إجمالي العملاء: ${leads.length} | الإيراد الشهري المتوقع: ${totalRevenue.toFixed(0)} ج.م`;
 }

 if (leads.length === 0) {
 container.appendChild(createEl('p', 'empty', 'لا يوجد عملاء مسجلين حتى الآن.'));
 return;
 }

 leads.forEach((lead) => {
 const card = createEl('div', 'card item-card');
 const info = createEl('div', 'item-info');
 const price = calculateSubscriptionPrice(lead.plan || 'standard', 'monthly', lead.discount || 0);
 info.append(
 createEl('strong', '', `${lead.name} (${lead.phone})`),
 createEl('div', 'meta', `الاهتمام: ${lead.interestedIn || 'اشتراك'} | الباقة: ${lead.plan} | القيمة: ${price.toFixed(0)} ج.م`)
 );

 const controls = createEl('div', 'lead-controls');
 const statusSelect = document.createElement('select');
 ['جديد', 'تم التواصل', 'مشترك'].forEach(st => {
 const opt = document.createElement('option');
 opt.value = st;
 opt.textContent = st;
 if ((lead.status || 'جديد') === st) opt.selected = true;
 statusSelect.appendChild(opt);
 });
 statusSelect.onchange = () => {
 const updated = getLeads().map(l => l.id === lead.id ? { ...l, status: statusSelect.value } : l);
 saveLeads(updated);
 renderLeads();
 };

 const delBtn = createEl('button', 'btn-danger', 'حذف');
 delBtn.onclick = () => {
 saveLeads(getLeads().filter(l => l.id !== lead.id));
 renderLeads();
 };

 controls.append(statusSelect, delBtn);
 card.append(info, controls);
 container.appendChild(card);
 });
}

document.addEventListener('DOMContentLoaded', () => {
 const movieForm = document.getElementById('movie-upload-form');
 const uploadStatus = document.getElementById('upload-status');

 if (movieForm) {
 movieForm.addEventListener('submit', (e) => {
 e.preventDefault();
 const title = document.getElementById('m-title').value.trim();
 const category = document.getElementById('m-category').value;
 const duration = Number(document.getElementById('m-duration').value) || 90;
 const rating = Number(document.getElementById('m-rating').value) || 4.5;
 const genresRaw = document.getElementById('m-genres').value;
 const genres = genresRaw.split(',').map(s => s.trim()).filter(Boolean);
 const urlInput = document.getElementById('m-video-url').value.trim();
 const fileInput = document.getElementById('m-video-file');
 const desc = document.getElementById('m-desc').value.trim();

 let videoUrl = urlInput || 'https://www.w3schools.com/html/mov_bbb.mp4';
 if (fileInput && fileInput.files && fileInput.files[0]) {
 videoUrl = URL.createObjectURL(fileInput.files[0]);
 }

 const newMovie = {
 id: `crm_${Date.now()}`,
 title,
 type: 'movie',
 category,
 rating,
 year: new Date().getFullYear(),
 duration,
 views: 1000,
 genres: genres.length ? genres : [category],
 description: desc || 'تم رفعه عبر لوحة QutbFlix CRM',
 videoUrl,
 bannerColor: '#b20710'
 };

 const movies = getMovies();
 movies.unshift(newMovie);
 saveMovies(movies);
 renderMovies();
 movieForm.reset();
 if (uploadStatus) uploadStatus.textContent = `تم نشر "${title}" وربطه بمنصة QutbFlix!`;
 });
 }

 const leadForm = document.getElementById('lead-form');
 if (leadForm) {
 leadForm.addEventListener('submit', (e) => {
 e.preventDefault();
 const name = document.getElementById('l-name').value.trim();
 const phone = document.getElementById('l-phone').value.trim();
 const plan = document.getElementById('l-plan').value;
 const discount = Number(document.getElementById('l-discount').value) || 0;

 const leads = getLeads();
 leads.unshift({
 id: `lead_${Date.now()}`,
 name,
 phone,
 plan,
 discount,
 interestedIn: 'إضافة يدوية من CRM',
 status: 'جديد',
 createdAt: new Date().toISOString()
 });
 saveLeads(leads);
 renderLeads();
 leadForm.reset();
 });
 }

 window.addEventListener('storage', (e) => {
 if (e.key === SHARED_LEADS_KEY) renderLeads();
 if (e.key === SHARED_MOVIES_KEY) renderMovies();
 });
 if (syncChannel) {
 syncChannel.onmessage = (e) => {
 if (e.data?.type === 'leads_updated') renderLeads();
 if (e.data?.type === 'movies_updated') renderMovies();
 };
 }

 renderMovies();
 renderLeads();
});
