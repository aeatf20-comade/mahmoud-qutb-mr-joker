document.addEventListener('DOMContentLoaded', () => {
 const navBtns = document.querySelectorAll('.nav-btn');
 const tabContents = document.querySelectorAll('.tab-content');

 navBtns.forEach(btn => {
 btn.addEventListener('click', () => {
 navBtns.forEach(b => b.classList.remove('active'));
 tabContents.forEach(c => c.classList.remove('active'));

 btn.classList.add('active');
 const tabId = btn.getAttribute('data-tab') + '-tab';
 document.getElementById(tabId).classList.add('active');
 });
 });

 let isArabicToEnglish = true;
 const swapBtn = document.getElementById('swap-btn');
 const sourceLangLabel = document.getElementById('source-lang-label');
 const targetLangLabel = document.getElementById('target-lang-label');
 const sourceText = document.getElementById('source-text');
 const targetText = document.getElementById('target-text');
 const charCounter = document.getElementById('char-counter');
 const translateNowBtn = document.getElementById('translate-now-btn');
 const clearBtn = document.getElementById('clear-btn');
 const speakBtn = document.getElementById('speak-btn');
 const copyBtn = document.getElementById('copy-btn');
 const saveBtn = document.getElementById('save-btn');

 swapBtn.addEventListener('click', () => {
 isArabicToEnglish = !isArabicToEnglish;
 if (isArabicToEnglish) {
 sourceLangLabel.textContent = 'العربية';
 targetLangLabel.textContent = 'الإنجليزية';
 sourceText.placeholder = 'اكتب النص هنا للترجمة...';
 } else {
 sourceLangLabel.textContent = 'الإنجليزية';
 targetLangLabel.textContent = 'العربية';
 sourceText.placeholder = 'Type text here to translate...';
 }
 });

 sourceText.addEventListener('input', () => {
 const len = sourceText.value.length;
 charCounter.textContent = len;
 });

 clearBtn.addEventListener('click', () => {
 sourceText.value = '';
 targetText.innerHTML = '<p class="placeholder-text">الترجمة ستظهر هنا فوراً...</p>';
 charCounter.textContent = '0';
 });

 const sampleDictionary = [
 { word: 'Architecture', meaning: 'هندسة معمارية أو برمجية متكاملة' },
 { word: 'Deployment', meaning: 'النشر والتشغيل على الخوادم الحية' },
 { word: 'Asynchronous', meaning: 'غير متزامن في العمليات البرمجية' },
 { word: 'Scalability', meaning: 'قابلية التوسع والنظام المرن' }
 ];

 const dictResults = document.getElementById('dict-results');
 function renderDictionary(items) {
 dictResults.innerHTML = items.map(item => `
 <div class="dict-card">
 <h4>${item.word}</h4>
 <p>${item.meaning}</p>
 </div>
 `).join('');
 }
 renderDictionary(sampleDictionary);

 const dictSearch = document.getElementById('dict-search');
 dictSearch.addEventListener('input', (e) => {
 const query = e.target.value.toLowerCase();
 const filtered = sampleDictionary.filter(d => d.word.toLowerCase().includes(query) || d.meaning.includes(query));
 renderDictionary(filtered);
 });

 const historyList = document.getElementById('history-list');
 let historyData = [
 { source: 'مرحباً بك في نظام محمود قطب', target: 'Welcome to Mahmoud Qutb System' },
 { source: 'تطوير الويب الشامل', target: 'Full-Stack Web Development' }
 ];

 function renderHistory() {
 historyList.innerHTML = historyData.map(h => `
 <div class="history-item">
 <span>${h.source}</span>
 <span style="color: var(--accent-gold);">${h.target}</span>
 </div>
 `).join('');
 }
 renderHistory();

 const offlinePhraseMap = {
 'انت عامل اي': 'How are you doing?',
 'أنت عامل إيه': 'How are you doing?',
 'عامل ايه': 'How are you?',
 'صباح الخير': 'Good morning',
 'مساء الخير': 'Good evening',
 'شكرا جزيلا': 'Thank you very much',
 'مرحباً بك في نظام محمود قطب': 'Welcome to Mahmoud Qutb System',
 'how are you': 'أنت عامل إيه؟',
 'good morning': 'صباح الخير',
 'thank you': 'شكراً جزيلاً'
 };

 translateNowBtn.addEventListener('click', async () => {
 const text = sourceText.value.trim();
 if (!text) return;

 targetText.innerHTML = '<p class="placeholder-text">⏳ جاري الترجمة الفورية بدقة...</p>';

 const langPair = isArabicToEnglish ? 'ar|en' : 'en|ar';
 let translated = '';

 try {
 const mmRes = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(langPair)}`);
 if (mmRes.ok) {
 const mmData = await mmRes.json();
 const candidate = mmData?.responseData?.translatedText || '';
 if (candidate && candidate.toLowerCase() !== text.toLowerCase() && !/MYMEMORY WARNING/i.test(candidate)) {
 translated = candidate;
 }
 }
 } catch (_) {}

 if (!translated) {
 const norm = text.toLowerCase().trim();
 translated = offlinePhraseMap[norm] || '';
 }

 if (!translated) {
 try {
 const res = await fetch('/api/joker-brain', {
 method: 'POST',
 headers: { 'Content-Type': 'application/json' },
 body: JSON.stringify({ message: isArabicToEnglish ? `ترجم الجملة دي للإنجليزية فقط بدون شرح: ${text}` : `ترجم الجملة دي للعربية فقط بدون شرح: ${text}` })
 });
 const data = await res.json();
 if (data?.reply) translated = data.reply;
 } catch (_) {}
 }

 if (!translated) {
 translated = 'تعذر الاتصال بمحرك الترجمة حالياً — تأكد من الإنترنت وجرّب تاني.';
 }

 targetText.innerHTML = `<p>${translated}</p>`;
 historyData.unshift({ source: text, target: translated });
 renderHistory();
 });

 copyBtn.addEventListener('click', () => {
 const textToCopy = targetText.textContent;
 navigator.clipboard.writeText(textToCopy);
 alert('تم نسخ النص بنجاح!');
 });

 speakBtn.addEventListener('click', () => {
 if ('speechSynthesis' in window) {
 const utterance = new SpeechSynthesisUtterance(targetText.textContent);
 utterance.lang = isArabicToEnglish ? 'en-US' : 'ar-SA';
 window.speechSynthesis.speak(utterance);
 }
 });
});