import {
 calculateMatchScore,
 calculateBandwidthGB,
 calculateSubscriptionPrice,
 calculateWatchProgress
} from './equations.js';
import { movies as defaultMovies, plans } from './data.js';

const SHARED_MOVIES_KEY = 'qutbflix_shared_movies';
const SHARED_LEADS_KEY = 'qutbflix_shared_leads';
const MYLIST_KEY = 'qutbflix_mylist';
const HISTORY_KEY = 'qutbflix_history';
const USER_GENRES = ['خيال علمي', 'أكشن', 'دراما'];

function safeParseJSON(key, fallback) {
 try {
 const raw = localStorage.getItem(key);
 return raw ? JSON.parse(raw) : fallback;
 } catch {
 return fallback;
 }
}

function isSafeMediaUrl(url) {
 if (!url || typeof url !== 'string') return false;
 try {
 const parsed = new URL(url, window.location.href);
 return ['http:', 'https:', 'blob:'].includes(parsed.protocol);
 } catch {
 return false;
 }
}

function getAllMovies() {
 const crmMovies = safeParseJSON(SHARED_MOVIES_KEY, []);
 const byId = new Map();
 defaultMovies.forEach(m => byId.set(m.id, m));
 if (Array.isArray(crmMovies)) {
 crmMovies.forEach(m => {
 if (m && m.id && m.title) byId.set(m.id, m);
 });
 }
 return Array.from(byId.values());
}

function createEl(tag, className, text) {
 const el = document.createElement(tag);
 if (className) el.className = className;
 if (text !== undefined && text !== null) el.textContent = String(text);
 return el;
}

document.addEventListener('DOMContentLoaded', () => {
 let myList = safeParseJSON(MYLIST_KEY, []);
 let history = safeParseJSON(HISTORY_KEY, {});
 let activeCategory = 'all';
 let showMyListOnly = false;

 const catalogContainer = document.getElementById('catalog-container');
 const searchInput = document.getElementById('search-input');
 const navLinks = document.querySelectorAll('.nav-links a[data-category]');
 const myListNav = document.getElementById('my-list-nav');

 const heroTitle = document.getElementById('hero-title');
 const heroDesc = document.getElementById('hero-desc');
 const heroPlayBtn = document.getElementById('hero-play-btn');
 const heroInfoBtn = document.getElementById('hero-info-btn');
 const heroListBtn = document.getElementById('hero-list-btn');

 const modal = document.getElementById('media-modal');
 const modalBody = document.getElementById('modal-body');
 const closeModalBtn = document.getElementById('close-modal-btn');

 const syncChannel = typeof BroadcastChannel !== 'undefined'
 ? new BroadcastChannel('qutbflix_crm_sync')
 : null;

 function updateHero(featured) {
 if (!featured) return;
 if (heroTitle) heroTitle.textContent = featured.title;
 if (heroDesc) heroDesc.textContent = featured.description || '';
 if (heroPlayBtn) heroPlayBtn.onclick = () => openModal(featured, true);
 if (heroInfoBtn) heroInfoBtn.onclick = () => openModal(featured, false);
 if (heroListBtn) {
 const saved = myList.includes(featured.id);
 heroListBtn.textContent = saved ? '✓ في قائمتي' : '+ أضف لقائمتي';
 heroListBtn.onclick = () => {
 toggleMyList(featured.id);
 updateHero(featured);
 renderCatalog();
 };
 }
 }

 function toggleMyList(movieId) {
 const idx = myList.indexOf(movieId);
 if (idx > -1) myList.splice(idx, 1);
 else myList.push(movieId);
 localStorage.setItem(MYLIST_KEY, JSON.stringify(myList));
 }

 function buildMovieCard(item) {
 const card = createEl('div', 'media-card');
 card.dataset.id = item.id;

 const poster = createEl('div', 'card-poster');
 poster.style.background = item.bannerColor || '#222';
 const badge = createEl('span', 'card-match-badge');
 const matchPct = calculateMatchScore(
 USER_GENRES,
 Array.isArray(item.genres) ? item.genres : [item.category || 'عام'],
 (Number(item.rating) || 0) * 2,
 item.views || 0
 );
 badge.textContent = `تطابق ${matchPct}%`;
 const posterTitle = createEl('div', 'card-poster-title', item.title);
 poster.append(badge, posterTitle);

 const totalSec = (Number(item.duration) || 90) * 60;
 const watchedSec = history[item.id] || 0;
 const progress = calculateWatchProgress(watchedSec, totalSec);

 const progressTrack = createEl('div', 'card-progress-track');
 const progressFill = createEl('div', 'card-progress-fill');
 progressFill.style.width = `${progress.percent}%`;
 progressTrack.appendChild(progressFill);

 const info = createEl('div', 'media-info');
 const titleEl = createEl('div', 'media-title', item.title);
 const metaEl = createEl('div', 'media-meta');
 metaEl.append(
 createEl('span', '', `${item.year || 2025} • ${item.duration || 90} د`),
 createEl('span', '', `⭐ ${item.rating || 4.5}`)
 );

 info.append(titleEl, metaEl);
 card.append(poster, progressTrack, info);
 card.addEventListener('click', () => openModal(item, false));
 return card;
 }

 function renderCatalog() {
 if (!catalogContainer) return;
 catalogContainer.textContent = '';

 const allMovies = getAllMovies();
 updateHero(allMovies[0]);

 const q = (searchInput ? searchInput.value : '').trim().toLowerCase();
 const filtered = allMovies.filter(item => {
 if (showMyListOnly && !myList.includes(item.id)) return false;
 if (activeCategory !== 'all' && item.category !== activeCategory) return false;
 if (q) {
 const hay = `${item.title} ${item.description || ''} ${item.category || ''}`.toLowerCase();
 if (!hay.includes(q)) return false;
 }
 return true;
 });

 if (filtered.length === 0) {
 catalogContainer.appendChild(
 createEl('p', 'empty-state', 'لا توجد أعمال مطابقة حالياً.')
 );
 return;
 }

 const groupedCategories = [...new Set(filtered.map(m => m.category || 'أخرى'))];
 groupedCategories.forEach(cat => {
 const items = filtered.filter(m => (m.category || 'أخرى') === cat);
 const section = createEl('section', 'category-section');
 section.appendChild(createEl('h2', 'row-title', cat));
 const row = createEl('div', 'media-row');
 items.forEach(item => row.appendChild(buildMovieCard(item)));
 section.appendChild(row);
 catalogContainer.appendChild(section);
 });
 }

 function saveLeadToCRM(name, phone, planKey, movieTitle) {
 const leads = safeParseJSON(SHARED_LEADS_KEY, []);
 const newLead = {
 id: `lead_${Date.now()}`,
 name,
 phone,
 plan: planKey,
 interestedIn: movieTitle || 'اشتراك منصة',
 status: 'جديد',
 createdAt: new Date().toISOString()
 };
 leads.unshift(newLead);
 localStorage.setItem(SHARED_LEADS_KEY, JSON.stringify(leads));
 if (syncChannel) syncChannel.postMessage({ type: 'leads_updated' });
 }

 function openModal(item, autoplay) {
 if (!modal || !modalBody) return;
 modalBody.textContent = '';

 const title = createEl('h2', 'modal-title', item.title);
 const meta = createEl(
 'p',
 'modal-meta',
 `${item.year || 2025} | ${item.duration || 90} دقيقة | ${item.category || 'عام'} | ⭐ ${item.rating || 4.5}`
 );
 const desc = createEl('p', 'modal-desc', item.description || '');

 const totalSec = (Number(item.duration) || 90) * 60;
 const initialWatched = history[item.id] || 0;
 const prog = calculateWatchProgress(initialWatched, totalSec);
 const progLabel = createEl(
 'p',
 'modal-progress-label',
 `نسبة المشاهدة: ${prog.percent}% (المتبقي ${Math.ceil(prog.remainingSeconds / 60)} دقيقة)`
 );

 modalBody.append(title, meta, desc, progLabel);

 if (isSafeMediaUrl(item.videoUrl)) {
 const video = document.createElement('video');
 video.controls = true;
 video.className = 'modal-video';
 video.src = item.videoUrl;
 if (initialWatched > 0 && initialWatched < totalSec) {
 video.currentTime = initialWatched;
 }
 if (autoplay) video.autoplay = true;
 video.addEventListener('timeupdate', () => {
 history[item.id] = Math.floor(video.currentTime);
 localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
 const live = calculateWatchProgress(video.currentTime, video.duration || totalSec);
 progLabel.textContent = `نسبة المشاهدة: ${live.percent}% (المتبقي ${Math.ceil(live.remainingSeconds / 60)} دقيقة)`;
 });
 modalBody.appendChild(video);
 }

 const actions = createEl('div', 'modal-actions');
 const listBtn = createEl(
 'button',
 'btn btn-secondary',
 myList.includes(item.id) ? 'إزالة من قائمتي' : 'أضف لقائمتي'
 );
 listBtn.onclick = () => {
 toggleMyList(item.id);
 listBtn.textContent = myList.includes(item.id) ? 'إزالة من قائمتي' : 'أضف لقائمتي';
 renderCatalog();
 };

 const crmBtn = createEl('button', 'btn', 'سجل اهتمامك (يربط بالـ CRM)');
 const crmForm = createEl('form', 'crm-quick-form');
 crmForm.style.display = 'none';

 const nameInput = document.createElement('input');
 nameInput.type = 'text';
 nameInput.placeholder = 'الاسم';
 nameInput.required = true;

 const phoneInput = document.createElement('input');
 phoneInput.type = 'tel';
 phoneInput.placeholder = 'رقم الهاتف';
 phoneInput.required = true;

 const submitLeadBtn = createEl('button', 'btn', 'إرسال للـ CRM');
 submitLeadBtn.type = 'submit';
 const leadStatus = createEl('span', 'lead-status', '');

 crmForm.append(nameInput, phoneInput, submitLeadBtn, leadStatus);
 crmBtn.onclick = () => {
 crmForm.style.display = crmForm.style.display === 'none' ? 'flex' : 'none';
 };
 crmForm.onsubmit = (e) => {
 e.preventDefault();
 saveLeadToCRM(nameInput.value.trim(), phoneInput.value.trim(), 'standard', item.title);
 leadStatus.textContent = 'تم إرسال الطلب إلى QutbFlix CRM بنجاح!';
 nameInput.value = '';
 phoneInput.value = '';
 };

 actions.append(listBtn, crmBtn);
 modalBody.append(actions, crmForm);
 modal.style.display = 'flex';
 }

 if (closeModalBtn && modal) {
 closeModalBtn.onclick = () => {
 modal.style.display = 'none';
 modalBody.textContent = '';
 renderCatalog();
 };
 }

 navLinks.forEach(link => {
 link.addEventListener('click', (e) => {
 e.preventDefault();
 showMyListOnly = false;
 activeCategory = link.dataset.category || 'all';
 navLinks.forEach(l => l.classList.remove('active'));
 link.classList.add('active');
 renderCatalog();
 });
 });

 if (myListNav) {
 myListNav.addEventListener('click', (e) => {
 e.preventDefault();
 showMyListOnly = !showMyListOnly;
 renderCatalog();
 });
 }

 if (searchInput) {
 searchInput.addEventListener('input', () => renderCatalog());
 }

 // Subscription Calculator (calculateSubscriptionPrice)
 const runSubCalcBtn = document.getElementById('run-sub-calc');
 function updateSubscriptionCalc() {
 const plan = document.getElementById('calc-plan')?.value || 'standard';
 const cycle = document.getElementById('calc-cycle')?.value || 'monthly';
 const discount = parseFloat(document.getElementById('calc-discount')?.value) || 0;
 const res = calculateSubscriptionPrice(plan, cycle, discount);

 const priceEl = document.getElementById('res-price');
 const savingEl = document.getElementById('res-saving');
 if (priceEl) priceEl.textContent = `${res.totalPrice} (شهرياً: ${res.monthlyEquivalent})`;
 if (savingEl) savingEl.textContent = `${res.annualSavings}`;
 }
 if (runSubCalcBtn) runSubCalcBtn.addEventListener('click', updateSubscriptionCalc);

 // Bandwidth Calculator (calculateBandwidthGB)
 const runBwCalcBtn = document.getElementById('run-bw-calc');
 function updateBandwidthCalc() {
 const duration = parseFloat(document.getElementById('calc-duration')?.value) || 0;
 const quality = document.getElementById('calc-quality')?.value || '720p';
 const gb = calculateBandwidthGB(duration, quality);
 const gbEl = document.getElementById('res-gb');
 if (gbEl) gbEl.textContent = `${gb}`;
 }
 if (runBwCalcBtn) runBwCalcBtn.addEventListener('click', updateBandwidthCalc);

 // Live sync when CRM adds/updates movies
 window.addEventListener('storage', (e) => {
 if (e.key === SHARED_MOVIES_KEY) renderCatalog();
 });
 if (syncChannel) {
 syncChannel.onmessage = (e) => {
 if (e.data?.type === 'movies_updated') renderCatalog();
 };
 }

 // Initial render + run both calculators so results show immediately
 renderCatalog();
 updateSubscriptionCalc();
 updateBandwidthCalc();
});
