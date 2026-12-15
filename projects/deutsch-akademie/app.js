document.addEventListener('DOMContentLoaded', () => {
 const courses = [
 {
 level: 'A1',
 title: 'مستوى التأسيس الشامل',
 desc: 'تعلم الحروف، القواعد الأساسية، وتكوين الجمل البسيطة والمحادثة اليومية.'
 },
 {
 level: 'A2',
 title: 'المستوى المتوسط الأول',
 desc: 'تطوير مهارة الاستماع والتحدث في مواقف الحياة اليومية والسفر.'
 },
 {
 level: 'B1',
 title: 'المستوى المتقدم',
 desc: 'القدرة على التعامل مع معظم المواقف وتعبير عن الآراء بطلاقة نسبية.'
 },
 {
 level: 'B2',
 title: 'المستوى الاحترافي',
 desc: 'الطلاقة الكاملة والقدرة على العمل والدراسة باللغة الألمانية.'
 }
 ];

 const coursesGrid = document.getElementById('courses-grid');
 if (coursesGrid) {
 coursesGrid.innerHTML = courses.map(c => `
 <div class="course-card">
 <div>
 <span class="course-badge">مستوى ${c.level}</span>
 <h3>${c.title}</h3>
 <p>${c.desc}</p>
 </div>
 <button class="btn-secondary" onclick="alert('أهلاً بيك! تم اختيار كورس ${c.level} بنجاح.')">احجز الكورس</button>
 </div>
 `).join('');
 }

 const questions = [
 {
 title: "إزاي تقول (صباح الخير) بالألمانية؟",
 options: ["Guten Abend", "Guten Morgen", "Gute Nacht"],
 correct: 1
 },
 {
 title: "معنى كلمة (Freund) هو ايه؟",
 options: ["صديق", "عدو", "مدير"],
 correct: 0
 },
 {
 title: "اختار التصريف الصح للفعل sein مع الضمير ich:",
 options: ["bist", "sind", "bin"],
 correct: 2
 }
 ];

 let currentQ = 0;
 let score = 0;

 const qTitle = document.getElementById('q-title');
 const qOptions = document.getElementById('q-options');
 const questionBox = document.getElementById('question-box');
 const testResult = document.getElementById('test-result');
 const resultText = document.getElementById('result-text');
 const restartTestBtn = document.getElementById('restart-test');

 function loadQuestion() {
 if (currentQ < questions.length) {
 const q = questions[currentQ];
 qTitle.textContent = `سؤال ${currentQ + 1}: ${q.title}`;
 qOptions.innerHTML = q.options.map((opt, idx) => `
 <button class="option-btn" onclick="window.answerQuestion(${idx})">${opt}</button>
 `).join('');
 } else {
 questionBox.classList.add('hidden');
 testResult.classList.remove('hidden');
 let levelResult = "مستوى A1 (تأسيس)";
 if (score >= 2) levelResult = "مستوى A2 (متوسط)";
 if (score === 3) levelResult = "مستوى B1 (متقدم)";
 resultText.textContent = `إجابتك صحيحة في ${score} من ${questions.length} أسئلة. مستواك المقترح هو: ${levelResult}`;
 }
 }

 window.answerQuestion = function(idx) {
 if (idx === questions[currentQ].correct) {
 score++;
 }
 currentQ++;
 loadQuestion();
 };

 if (restartTestBtn) {
 restartTestBtn.addEventListener('click', () => {
 currentQ = 0;
 score = 0;
 testResult.classList.add('hidden');
 questionBox.classList.remove('hidden');
 loadQuestion();
 });
 }

 if (qTitle) {
 loadQuestion();
 }

 const courseSelect = document.getElementById('course-select');
 const monthsSelect = document.getElementById('months-select');
 const totalPriceEl = document.getElementById('total-price');
 const monthlyInstallmentEl = document.getElementById('monthly-installment');

 function calculateFinance() {
 if (!courseSelect || !monthsSelect) return;
 const basePrice = parseFloat(courseSelect.value);
 const months = parseInt(monthsSelect.value);

 let finalPrice = basePrice;
 if (months === 1) {
 finalPrice = basePrice * 0.9;
 } else if (months === 3) {
 finalPrice = basePrice * 1.05;
 } else if (months === 6) {
 finalPrice = basePrice * 1.10;
 }

 const monthly = finalPrice / months;

 totalPriceEl.textContent = finalPrice.toFixed(0);
 monthlyInstallmentEl.textContent = monthly.toFixed(0);
 }

 if (courseSelect && monthsSelect) {
 courseSelect.addEventListener('change', calculateFinance);
 monthsSelect.addEventListener('change', calculateFinance);
 calculateFinance();
 }
});