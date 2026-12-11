const MOVIES = [
  {
    id: "coffee_chat", level: "A1-A2", title: "Coffee Shop Small Talk", ar: "محادثة الكافيه اليومية", img: "assets/card-1.svg",
    lines: [
      { en: "Hey, can I grab an iced latte before we head out?", ar: "ممكن آخد آيس لاتيه سريع قبل ما نطلع؟" },
      { en: "Sure thing! It's on me today.", ar: "أكيد طبعاً! الحساب عليا النهاردة." },
      { en: "You always treat me — next round is mine!", ar: "دايماً بتعزمني — المرة الجاية عليا!" }
    ],
    quiz: [
      { q: "معنى 'It's on me today'؟", opts: ["الحساب عليا النهاردة", "أنا مشغول", "الجو حر"], ans: 0 },
      { q: "معنى 'grab' هنا؟", opts: ["يأخذ سريعاً", "يغلق", "ينام"], ans: 0 },
      { q: "معنى 'next round is mine'؟", opts: ["المرة الجاية عليا", "مش عايز أشرب", "تأخرنا"], ans: 0 }
    ]
  },
  {
    id: "pursuit", level: "B1-B2", title: "The Pursuit of Fluency", ar: "مقابلة العمل والثقة بالنفس", img: "assets/card-2.svg",
    lines: [
      { en: "I'm the kind of person who won't quit until I figure it out.", ar: "أنا النوع اللي مبيستسلمش غير لما يلاقي الحل." },
      { en: "Honestly, that mindset goes a long way in our team.", ar: "بصراحة، العقلية دي بتفرق كتير جداً في فريقنا." },
      { en: "Thank you — I'm ready to hit the ground running.", ar: "شكراً لحضرتك — أنا جاهز أبدأ شغل فوراً بكل طاقتي." }
    ],
    quiz: [
      { q: "معنى 'figure it out'؟", opts: ["يصل للحل", "ينسى", "يخرج"], ans: 0 },
      { q: "معنى 'goes a long way'؟", opts: ["يؤثر بشكل كبير", "شارع طويل", "مستحيل"], ans: 0 },
      { q: "معنى 'hit the ground running'؟", opts: ["يبدأ العمل فوراً بحماس", "يتوقف", "يقرأ"], ans: 0 }
    ]
  },
  {
    id: "deep_debate", level: "C1", title: "Deep Tech Debate", ar: "حوارات الذكاء الاصطناعي المتقدمة", img: "assets/card-3.svg",
    lines: [
      { en: "Once an idea takes root, it reshapes every workflow.", ar: "بمجرد ما فكرة تثبت، بتعيد تشكيل كل مسار العمل." },
      { en: "Architectural clarity precedes every reliable line of code.", ar: "وضوح المعمارية بيسبق كل سطر كود سليم." }
    ],
    quiz: [
      { q: "معنى 'takes root'؟", opts: ["يتجذر ويثبت", "يختفي", "يرحل"], ans: 0 },
      { q: "معنى 'precedes'؟", opts: ["يسبق", "يعيق", "يمسح"], ans: 0 },
      { q: "معنى 'reliable'؟", opts: ["موثوق يعتمد عليه", "ضعيف", "قديم"], ans: 0 }
    ]
  }
];

const LEVELS = [
  { key: "A1-A2", label: "🟢 المستوى المبتدئ (A1–A2) — مواقف الحياة اليومية" },
  { key: "B1-B2", label: "🟡 المستوى المتوسط (B1–B2) — العمل والطلاقة" },
  { key: "C1", label: "🟣 المستوى المتقدم (C1) — الحوارات التحليلية" }
];

let activeMovie = MOVIES[1];
let lineIdx = 0;
let hideArabic = false;

function renderShelves() {
  const q = (document.getElementById("mnSearch")?.value || "").trim().toLowerCase();
  const host = document.getElementById("shelvesHost");
  host.innerHTML = LEVELS.map((lv) => {
    const items = MOVIES.filter((m) => m.level === lv.key && (!q || m.title.toLowerCase().includes(q) || m.ar.includes(q) || m.level.toLowerCase().includes(q)));
    if (!items.length) return "";
    return `<section>
      <h2 class="mn-shelf-title">${lv.label}</h2>
      <div class="mn-shelf">
        ${items.map((m) => `<article class="mn-card" data-movie-id="${m.id}">
          <img src="${m.img}" alt="${m.title}" class="poster-art" />
          <div class="mn-card-body"><strong>${m.title}</strong><span>${m.level} • ${m.ar}</span></div>
        </article>`).join("")}
      </div>
    </section>`;
  }).join("") || "<p>لا توجد نتائج مطابقة.</p>";
  host.querySelectorAll("[data-movie-id]").forEach((el) => {
    el.addEventListener("click", () => openMoviePlayer(el.getAttribute("data-movie-id")));
  });
}

function renderLine() {
  const cur = activeMovie.lines[lineIdx] || activeMovie.lines[0];
  document.getElementById("pmSubEn").textContent = cur.en;
  const arEl = document.getElementById("pmSubAr");
  arEl.textContent = cur.ar;
  arEl.style.display = hideArabic ? "none" : "block";
}

function renderQuiz() {
  const box = document.getElementById("quizBox");
  box.innerHTML = activeMovie.quiz.map((q, qi) => `<div>
    <div>${qi + 1}. ${q.q}</div>
    <div class="mn-quiz-opts">${q.opts.map((opt, oi) => `<button type="button" class="mn-opt" data-ok="${oi === q.ans ? "1" : "0"}">${opt}</button>`).join("")}</div>
  </div>`).join("");
  box.querySelectorAll(".mn-opt").forEach((btn) => {
    btn.addEventListener("click", () => btn.classList.add(btn.getAttribute("data-ok") === "1" ? "ok" : "bad"));
  });
}

function openMoviePlayer(id) {
  activeMovie = MOVIES.find((m) => m.id === id) || MOVIES[0];
  lineIdx = 0;
  document.getElementById("pmTitle").textContent = `${activeMovie.title} — ${activeMovie.ar}`;
  document.getElementById("pmMeta").textContent = `المستوى: ${activeMovie.level} • ${activeMovie.lines.length} جمل تفاعلية`;
  document.getElementById("pmBackdrop").src = activeMovie.img;
  document.getElementById("jokerExplainBox").classList.add("hidden");
  renderLine();
  renderQuiz();
  document.getElementById("playerModal").classList.remove("hidden");
}

async function askJokerAboutLine() {
  const cur = activeMovie.lines[lineIdx] || activeMovie.lines[0];
  const box = document.getElementById("jokerExplainBox");
  const btn = document.getElementById("askJokerBtn");
  box.classList.remove("hidden");
  box.textContent = "⏳ مستر جوكر يشرح التعبير الآن...";
  btn.disabled = true;
  try {
    const token = localStorage.getItem("mq_joker_admin_token") || "";
    const headers = { "Content-Type": "application/json", ...(token ? { "x-joker-token": token } : {}) };
    const r = await fetch("/api/joker-brain", {
      method: "POST",
      headers,
      body: JSON.stringify({ message: `اشرح لي بإيجاز باللهجة المصرية التعبير التالي ونطقه: "${cur.en}"` })
    });
    const d = await r.json();
    box.textContent = d?.reply ? `🃏 ${d.reply}${d.details ? "\n" + d.details : ""}` : `🃏 ${cur.ar}`;
  } catch (_) {
    box.textContent = `🃏 المعنى: ${cur.ar}`;
  } finally {
    btn.disabled = false;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("mnSearch")?.addEventListener("input", renderShelves);
  document.getElementById("stealthBtn")?.addEventListener("click", () => {
    document.body.classList.toggle("stealth-mode");
    document.getElementById("stealthBtn").textContent = document.body.classList.contains("stealth-mode") ? "✅ وضع التخفي مُفعّل" : "🕵️ وضع التخفي (Stealth)";
  });
  document.getElementById("heroPlayBtn")?.addEventListener("click", () => openMoviePlayer("pursuit"));
  document.getElementById("heroBrowseBtn")?.addEventListener("click", () => openMoviePlayer("coffee_chat"));
  document.getElementById("closePlayerBtn")?.addEventListener("click", () => document.getElementById("playerModal").classList.add("hidden"));
  document.getElementById("prevLineBtn")?.addEventListener("click", () => { lineIdx = (lineIdx - 1 + activeMovie.lines.length) % activeMovie.lines.length; renderLine(); });
  document.getElementById("nextLineBtn")?.addEventListener("click", () => { lineIdx = (lineIdx + 1) % activeMovie.lines.length; renderLine(); });
  document.getElementById("toggleArBtn")?.addEventListener("click", () => {
    hideArabic = !hideArabic;
    document.getElementById("toggleArBtn").textContent = hideArabic ? "👁️ إظهار العربي" : "👁️ إخفاء العربي";
    renderLine();
  });
  document.getElementById("askJokerBtn")?.addEventListener("click", askJokerAboutLine);
  renderShelves();
});
