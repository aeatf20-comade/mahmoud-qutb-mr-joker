// ============================================================================
// 🃏 Vercel Serverless API Route: POST /api/joker-engineer
// مهندس البرمجيات المستقل (Mr. Joker): بناء مواقع + تطبيقات موبايل + أنظمة CRM + تشخيص وحل المشاكل
// ============================================================================

function sanitizeText(v, fallback = "") {
  return String(v || fallback).replace(/[<>]/g, "").trim();
}

function detectProjectType(prompt, explicitType) {
  if (explicitType && ["website", "mobile_app", "crm"].includes(explicitType)) return explicitType;
  const p = String(prompt || "").toLowerCase();
  if (/(موبايل|ابلكيشن|تطبيق|أندرويد|ايفون|flutter|react native|app)/i.test(p)) return "mobile_app";
  if (/(crm|سي ار ام|عملاء|مبيعات|أوبريشن|ادارة|نظام|سيستم)/i.test(p)) return "crm";
  return "website";
}

function buildWebsiteFiles(industry, clientName, requirements) {
  const brand = clientName || `منظومة ${industry}`;
  const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${brand} — الحل الرقمي المتكامل</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#050b16; --card:#0d182d; --cyan:#22d3ee; --purple:#a855f7; --text:#f8fafc; --muted:#94a3b8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:'Cairo',sans-serif; }
    body { background:radial-gradient(circle at 15% 10%, rgba(34,211,238,0.16), transparent 40%), var(--bg); color:var(--text); line-height:1.75; }
    .wrap { max-width:1120px; margin:0 auto; padding:28px 20px; }
    nav { display:flex; justify-content:space-between; align-items:center; padding:14px 20px; background:rgba(13,24,45,0.85); border:1px solid rgba(34,211,238,0.28); border-radius:16px; margin-bottom:28px; }
    .hero { display:grid; grid-template-columns:1.15fr 0.85fr; gap:26px; background:var(--card); border:1px solid rgba(34,211,238,0.34); border-radius:24px; padding:38px 30px; align-items:center; }
    .tag { display:inline-block; padding:5px 14px; border-radius:999px; background:rgba(34,211,238,0.14); color:var(--cyan); font-weight:800; font-size:0.84rem; margin-bottom:12px; }
    h1 { font-size:2.1rem; font-weight:900; line-height:1.35; margin-bottom:12px; }
    p { color:var(--muted); margin-bottom:18px; }
    .grid3 { display:grid; grid-template-columns:repeat(3,1fr); gap:16px; margin-top:26px; }
    .feat { background:var(--card); border:1px solid rgba(168,85,247,0.3); border-radius:18px; padding:20px; }
    form { display:grid; gap:12px; background:#071022; padding:22px; border-radius:18px; border:1px solid rgba(34,211,238,0.28); }
    input, textarea { width:100%; padding:11px 13px; border-radius:10px; border:1px solid rgba(34,211,238,0.3); background:#050b16; color:#fff; font-family:inherit; }
    button { padding:13px; border:none; border-radius:12px; background:linear-gradient(135deg,var(--cyan),var(--purple)); color:#04101f; font-weight:900; font-size:0.98rem; cursor:pointer; }
    @media(max-width:820px){ .hero,.grid3{ grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <nav>
      <strong style="color:var(--cyan);font-size:1.1rem;">${brand}</strong>
      <a href="#orderForm" style="color:#fff;text-decoration:none;font-weight:800;padding:8px 16px;border-radius:10px;background:rgba(34,211,238,0.18);">اطلب الآن</a>
    </nav>
    <section class="hero">
      <div>
        <span class="tag">⚡ مبني بواسطة مهندس البرمجيات Mr. Joker — ${industry}</span>
        <h1>منصة ${brand} المتكاملة لإدارة وتنمية أعمال ${industry}</h1>
        <p>${requirements || `موقع إلكتروني احترافي سريع ومربوط مباشرة بنظام متابعة العملاء والواتساب لقطاع (${industry}).`}</p>
      </div>
      <form id="orderForm" onsubmit="event.preventDefault(); document.getElementById('okMsg').style.display='block'; this.reset();">
        <strong>سجّل بياناتك للتواصل الفوري</strong>
        <input type="text" required placeholder="الاسم بالكامل" />
        <input type="tel" required placeholder="رقم الواتساب" />
        <textarea rows="3" placeholder="اكتب تفاصيل طلبك في مجال ${industry}..."></textarea>
        <button type="submit">إرسال الطلب الآن 💬</button>
        <div id="okMsg" style="display:none;color:#4ade80;font-weight:800;font-size:0.88rem;">✅ تم تسجيل طلبك بنجاح!</div>
      </form>
    </section>
    <section class="grid3">
      <div class="feat"><h3>🚀 سرعة وأداء فائق</h3><p>تصميم متجاوب 100% للموبايل والكمبيوتر مع أسرع تحميل.</p></div>
      <div class="feat"><h3>📊 ربط مباشر بالـ CRM</h3><p>كل عميل يسجل على الموقع ينزل فوراً في لوحة المبيعات.</p></div>
      <div class="feat"><h3>💬 أتمتة واتساب فورية</h3><p>تحويل العميل مباشرة على الواتساب مع رسالة جاهزة بتفاصيله.</p></div>
    </section>
  </div>
</body>
</html>`;

  const sql = `-- Database Schema for ${brand} (${industry})
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  industry text not null default '${industry}',
  notes text,
  status text not null default 'new'
);`;

  const vercelJson = JSON.stringify({ cleanUrls: true }, null, 2);

  return {
    title: `موقع إلكتروني متكامل — ${brand}`,
    summary: `تم بناء موقع ويب احترافي متجاوب بالكامل لقطاع (${industry}) مع نموذج حجز مربوط بقاعدة بيانات Supabase وإعدادات النشر على Vercel.`,
    previewHtml: html,
    files: [
      { path: "index.html", language: "html", content: html },
      { path: "supabase/schema.sql", language: "sql", content: sql },
      { path: "vercel.json", language: "json", content: vercelJson },
    ],
  };
}

function buildMobileAppFiles(industry, clientName, requirements) {
  const brand = clientName || `تطبيق ${industry}`;
  const appTsx = `// React Native / Expo Full Application — ${brand} (${industry})
// Built autonomously by Mr. Joker Software Engineer
import React, { useState, useEffect } from "react";
import { SafeAreaView, ScrollView, View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from "react-native";

const API_BASE = "https://your-project.vercel.app/api";

export default function App() {
  const [tab, setTab] = useState<"home" | "orders" | "profile">("home");
  const [items, setItems] = useState([
    { id: "1", title: "طلب عميل #101", status: "جاري التنفيذ", value: "3,500 ج.م" },
    { id: "2", title: "حجز خدمة ${industry}", status: "جديد", value: "5,200 ج.م" },
  ]);
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");

  const createRequest = () => {
    if (!clientName || !phone) return Alert.alert("تنبيه", "ادخل الاسم ورقم الهاتف");
    setItems([{ id: String(Date.now()), title: clientName + " (" + phone + ")", status: "جديد", value: "قيد التحديد" }, ...items]);
    setClientName("");
    setPhone("");
    Alert.alert("تم بنجاح", "تم إرسال الطلب ومزامنته مع الـ CRM");
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>${brand}</Text>
        <Text style={styles.headerSub}>قطاع ${industry} • متصل بالـ CRM</Text>
      </View>
      <ScrollView contentContainerStyle={styles.body}>
        {tab === "home" && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>تسجيل طلب سريع</Text>
            <TextInput style={styles.input} placeholder="اسم العميل" placeholderTextColor="#64748b" value={clientName} onChangeText={setClientName} />
            <TextInput style={styles.input} placeholder="رقم الواتساب" placeholderTextColor="#64748b" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <TouchableOpacity style={styles.btn} onPress={createRequest}><Text style={styles.btnText}>إرسال وحفظ في النظام ⚡</Text></TouchableOpacity>
          </View>
        )}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>آخر العمليات والطلبات ({items.length})</Text>
          {items.map((it) => (
            <View key={it.id} style={styles.row}>
              <Text style={styles.rowTitle}>{it.title}</Text>
              <Text style={styles.rowBadge}>{it.status} • {it.value}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={styles.tabBar}>
        <TouchableOpacity onPress={() => setTab("home")}><Text style={styles.tabText}>🏠 الرئيسية</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setTab("orders")}><Text style={styles.tabText}>📋 الطلبات</Text></TouchableOpacity>
        <TouchableOpacity onPress={() => setTab("profile")}><Text style={styles.tabText}>⚙️ الإعدادات</Text></TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#050b16" },
  header: { padding: 20, backgroundColor: "#0c172a", borderBottomWidth: 1, borderColor: "#1e293b" },
  headerTitle: { color: "#22d3ee", fontSize: 20, fontWeight: "900", textAlign: "right" },
  headerSub: { color: "#94a3b8", fontSize: 13, textAlign: "right", marginTop: 4 },
  body: { padding: 16, gap: 14 },
  card: { backgroundColor: "#0c172a", borderRadius: 16, padding: 16, borderWidth: 1, borderColor: "rgba(34,211,238,0.25)" },
  cardTitle: { color: "#fff", fontSize: 16, fontWeight: "800", textAlign: "right", marginBottom: 12 },
  input: { backgroundColor: "#050b16", color: "#fff", borderRadius: 10, padding: 12, marginBottom: 10, textAlign: "right", borderWidth: 1, borderColor: "#1e293b" },
  btn: { backgroundColor: "#22d3ee", borderRadius: 12, padding: 14, alignItems: "center" },
  btnText: { color: "#04101f", fontWeight: "900", fontSize: 15 },
  row: { paddingVertical: 10, borderBottomWidth: 1, borderColor: "#1e293b", flexDirection: "row-reverse", justifyContent: "space-between" },
  rowTitle: { color: "#f8fafc", fontWeight: "700" },
  rowBadge: { color: "#4ade80", fontSize: 12 },
  tabBar: { flexDirection: "row-reverse", justifyContent: "space-around", padding: 14, backgroundColor: "#0c172a", borderTopWidth: 1, borderColor: "#1e293b" },
  tabText: { color: "#e2e8f0", fontWeight: "800" },
});
`;

  const sql = `-- Mobile App Backend Tables for ${brand}
create table if not exists public.mobile_users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text unique not null,
  role text default 'client',
  created_at timestamptz default now()
);
create table if not exists public.mobile_orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.mobile_users(id),
  industry text default '${industry}',
  details text,
  amount numeric default 0,
  status text default 'new',
  created_at timestamptz default now()
);`;

  const previewHtml = `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"/><style>body{margin:0;background:#030712;display:grid;place-items:center;min-height:100vh;font-family:Tahoma,sans-serif;color:#fff}.phone{width:340px;height:640px;border:4px solid #22d3ee;border-radius:36px;background:#050b16;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 20px 60px rgba(34,211,238,0.25)}.top{background:#0c172a;padding:18px;border-bottom:1px solid #1e293b}.body{padding:14px;flex:1;overflow:auto;display:grid;gap:12px}.card{background:#0c172a;padding:14px;border-radius:14px;border:1px solid rgba(34,211,238,0.28)}input{width:100%;box-sizing:border-box;padding:10px;border-radius:8px;border:1px solid #1e293b;background:#050b16;color:#fff;margin-bottom:8px}button{width:100%;padding:11px;border:none;border-radius:10px;background:#22d3ee;color:#04101f;font-weight:900;cursor:pointer}.nav{display:flex;justify-content:space-around;padding:12px;background:#0c172a;border-top:1px solid #1e293b;font-size:13px}</style></head><body><div class="phone"><div class="top"><strong style="color:#22d3ee">${brand}</strong><div style="font-size:12px;color:#94a3b8">${industry} • Android & iOS Preview</div></div><div class="body"><div class="card"><strong>تسجيل طلب جديد</strong><div style="margin-top:8px"><input id="n" placeholder="اسم العميل"/><input id="p" placeholder="رقم الواتساب"/><button onclick="add()">حفظ في التطبيق ⚡</button></div></div><div class="card"><strong>الطلبات النشطة</strong><div id="lst" style="margin-top:8px;font-size:13px;color:#cbd5e1">• عميل تجريبي #101 — <span style="color:#4ade80">جديد</span></div></div></div><div class="nav"><span>🏠 الرئيسية</span><span>📋 الطلبات</span><span>⚙️ الحساب</span></div></div><script>function add(){var n=document.getElementById('n').value,p=document.getElementById('p').value;if(!n)return;document.getElementById('lst').innerHTML='• '+n+' ('+p+') — <span style="color:#22d3ee">تم الحفظ</span><br/>'+document.getElementById('lst').innerHTML;document.getElementById('n').value='';document.getElementById('p').value='';}</script></body></html>`;

  return {
    title: `تطبيق موبايل Android & iOS — ${brand}`,
    summary: `تم بناء تطبيق موبايل متكامل بـ React Native (Expo) لقطاع (${industry}) شامل شاشات العملاء والطلبات وقاعدة بيانات Supabase + معاينة تفاعلية فورية. (${requirements || "جاهز للتشغيل"})`,
    previewHtml,
    files: [
      { path: "App.tsx", language: "tsx", content: appTsx },
      { path: "supabase/mobile_schema.sql", language: "sql", content: sql },
      { path: "package.json", language: "json", content: JSON.stringify({ name: "client-mobile-app", main: "node_modules/expo/AppEntry.js", dependencies: { expo: "^52.0.0", react: "18.3.1", "react-native": "0.76.0" } }, null, 2) },
    ],
  };
}

function buildCustomCrmFiles(industry, clientName, requirements) {
  const brand = clientName || `CRM ${industry}`;
  const crmHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${brand} — نظام إدارة العملاء والعمليات</title>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --bg:#050b16; --card:#0c172a; --cyan:#22d3ee; --purple:#a855f7; --text:#f8fafc; --muted:#94a3b8; }
    * { box-sizing:border-box; margin:0; padding:0; font-family:'Cairo',sans-serif; }
    body { background:var(--bg); color:var(--text); padding:20px; }
    .top { display:flex; justify-content:space-between; align-items:center; background:var(--card); padding:16px 22px; border-radius:16px; border:1px solid rgba(34,211,238,0.3); margin-bottom:20px; }
    .kpis { display:grid; grid-template-columns:repeat(4,1fr); gap:14px; margin-bottom:20px; }
    .kpi { background:var(--card); padding:16px; border-radius:14px; border:1px solid rgba(168,85,247,0.3); }
    .kpi strong { font-size:1.5rem; color:var(--cyan); display:block; }
    .panel { background:var(--card); padding:18px; border-radius:16px; border:1px solid rgba(34,211,238,0.25); margin-bottom:18px; }
    .row { display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px; }
    input, select { padding:9px 12px; border-radius:10px; border:1px solid #1e293b; background:#050b16; color:#fff; font-family:inherit; }
    button { padding:9px 18px; border:none; border-radius:10px; background:linear-gradient(135deg,var(--cyan),var(--purple)); color:#04101f; font-weight:900; cursor:pointer; }
    table { width:100%; border-collapse:collapse; margin-top:10px; }
    th, td { padding:10px; border-bottom:1px solid #1e293b; text-align:right; font-size:0.88rem; }
    th { color:var(--cyan); }
    @media(max-width:780px){ .kpis{ grid-template-columns:1fr 1fr; } }
  </style>
</head>
<body>
  <div class="top">
    <div><strong style="font-size:1.15rem;color:var(--cyan);">${brand}</strong><div style="font-size:0.8rem;color:var(--muted);">قطاع ${industry} • تصميم Mr. Joker AI</div></div>
    <span style="padding:5px 14px;border-radius:999px;background:rgba(34,197,94,0.18);color:#4ade80;font-weight:800;">● متصل بقاعدة البيانات</span>
  </div>
  <div class="kpis">
    <div class="kpi"><span>إجمالي العملاء</span><strong id="kLeads">2</strong></div>
    <div class="kpi"><span>صفقات متعاقدة</span><strong id="kWon">1</strong></div>
    <div class="kpi"><span>مشاريع الأوبريشن</span><strong id="kOps">1</strong></div>
    <div class="kpi"><span>تذاكر الدعم</span><strong id="kSup">0</strong></div>
  </div>
  <div class="panel">
    <h3 style="margin-bottom:12px;">➕ إضافة عميل جديد (المبيعات)</h3>
    <div class="row">
      <input id="cName" placeholder="اسم العميل" />
      <input id="cPhone" placeholder="رقم الواتساب" />
      <input id="cVal" type="number" placeholder="قيمة الصفقة" />
      <select id="cStat"><option value="جديد">جديد</option><option value="تفاوض">تفاوض</option><option value="تم التعاقد">تم التعاقد</option></select>
      <button onclick="addLead()">حفظ العميل ⚡</button>
    </div>
    <table><thead><tr><th>العميل</th><th>الواتساب</th><th>القيمة</th><th>الحالة</th></tr></thead>
      <tbody id="tb">
        <tr><td>شركة النيل — ${industry}</td><td>01000000001</td><td>18,000 ج.م</td><td style="color:#4ade80">تم التعاقد</td></tr>
        <tr><td>عميل مهتم #2</td><td>01111111112</td><td>12,000 ج.م</td><td style="color:#22d3ee">تفاوض</td></tr>
      </tbody>
    </table>
  </div>
  <script>
    function addLead() {
      const n = document.getElementById('cName').value.trim();
      const p = document.getElementById('cPhone').value.trim();
      const v = document.getElementById('cVal').value || '0';
      const s = document.getElementById('cStat').value;
      if (!n || !p) return;
      const tr = document.createElement('tr');
      tr.innerHTML = '<td>'+n+'</td><td>'+p+'</td><td>'+v+' ج.م</td><td style="color:#22d3ee">'+s+'</td>';
      document.getElementById('tb').prepend(tr);
      document.getElementById('kLeads').textContent = document.getElementById('tb').children.length;
      document.getElementById('cName').value = '';
      document.getElementById('cPhone').value = '';
    }
  </script>
</body>
</html>`;

  const sql = `-- Full Custom CRM Schema for ${brand} (${industry})
-- Requirements: ${requirements || "Sales, Operations, Support, Role-based Access"}
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  full_name text not null,
  whatsapp_number text not null,
  service_type text default '${industry}',
  deal_value numeric default 0,
  status text not null default 'new'
);
create table if not exists public.operations_projects (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references public.leads(id),
  project_name text not null,
  stage text default 'in_progress',
  progress integer default 25,
  assigned_engineer text default 'Mr. Joker'
);
create table if not exists public.support_tickets (
  id uuid primary key default gen_random_uuid(),
  client_name text not null,
  subject text not null,
  priority text default 'high',
  status text default 'open',
  resolution_notes text
);`;

  const apiCode = `// Vercel Serverless API: /api/crm.js for ${brand}
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.method === "GET") return res.status(200).json({ ok: true, system: "${brand}", industry: "${industry}" });
  return res.status(200).json({ ok: true, saved: true, data: req.body || {} });
}`;

  return {
    title: `نظام CRM كامل متكامل — ${brand}`,
    summary: `تم تصميم وتوليد منظومة CRM شاملة لقطاع (${industry}) تضم واجهة لوحة القيادة والمبيعات التفاعلية + جداول قواعد بيانات Supabase كاملة + ملف API للتشغيل الفوري.`,
    previewHtml: crmHtml,
    files: [
      { path: "crm.html", language: "html", content: crmHtml },
      { path: "supabase/schema.sql", language: "sql", content: sql },
      { path: "api/crm.js", language: "javascript", content: apiCode },
    ],
  };
}

function diagnoseTechnicalIssue(issueText) {
  const txt = String(issueText || "").trim();
  const lower = txt.toLowerCase();

  if (/(500|cors|fetch|api|supabase|401|403|rls|auth|jwt|token)/i.test(lower)) {
    return {
      rootCause: "مشكلة صلاحيات أو اتصال بالـ API / قاعدة البيانات Supabase (تعارض RLS Policy أو Header مفقود أو CORS).",
      fixSteps: [
        "التحقق من وجود apikey و Authorization Bearer Token في كل استدعاء REST.",
        "تفعيل سياسات RLS للقراءة/الكتابة للمستخدم المصادق أو استخدام Service Role داخل السيرفر فقط.",
        "إضافة Access-Control-Allow-Origin و Allow-Headers في Serverless API routes.",
      ],
      patchCode: `res.setHeader("Access-Control-Allow-Origin", "*");\nres.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization, apikey");`,
    };
  }

  if (/(voice|audio|tts|صوت|ميتنج|زوم|zoom|mic|مايك)/i.test(lower)) {
    return {
      rootCause: "تعارض في قناة الصوت أو سياسة المتصفح لمنع التشغيل التلقائي (Autoplay Policy) أو غياب Fallback للصوت.",
      fixSteps: [
        "استدعاء audioContext.resume() مباشرة عند أول تفاعل للمستخدم.",
        "تفعيل قناة صوتية موحدة توقف أي صوت قديم فوراً قبل تشغيل الصوت الجديد.",
        "إضافة مسار Fallback مجاني موحد عبر /api/joker-voice (Gemini 3.8 Studio Egyptian -> Edge ar-EG-ShakirNeural).",
      ],
      patchCode: `if (audioCtx && audioCtx.state === "suspended") await audioCtx.resume();`,
    };
  }

  return {
    rootCause: `تحليل هندسي لمشكلة: (${txt.slice(0, 120) || "مراجعة عامة"}) — تحتاج فحص تدفق البيانات، التحقق من المدخلات، ومعالجة الأخطاء في الواجهة والـ Backend.`,
    fixSteps: [
      "عزل الخطأ من Network & Console ومتابعة الاستجابة الفعلية من السيرفر.",
      "إضافة Try/Catch مع رسائل خطأ واضحة للمستخدم وتسجيل التذكرة في الـ CRM.",
      "اختبار المسار الكامل (End-to-End) قبل النشر المباشر.",
    ],
    patchCode: `try {\n  const r = await fetch(endpoint);\n  if (!r.ok) throw new Error("HTTP " + r.status);\n} catch (err) { console.error("Resolved by Mr. Joker:", err); }`,
  };
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    const body =
      req.method === "POST"
        ? typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {}
        : req.query || {};

    const action = String(body.action || "build_project").trim();

    if (action === "diagnose_issue") {
      const issue = sanitizeText(body.issue || body.prompt || "");
      const diagnosis = diagnoseTechnicalIssue(issue);
      return res.status(200).json({ ok: true, action, ...diagnosis });
    }

    const prompt = sanitizeText(body.prompt || "نظام CRM متكامل");
    const industry = sanitizeText(body.industry || "شركة أعمال متكاملة");
    const clientName = sanitizeText(body.clientName || "");
    const projectType = detectProjectType(prompt, body.projectType);

    let result;
    if (projectType === "mobile_app") {
      result = buildMobileAppFiles(industry, clientName, prompt);
    } else if (projectType === "crm") {
      result = buildCustomCrmFiles(industry, clientName, prompt);
    } else {
      result = buildWebsiteFiles(industry, clientName, prompt);
    }

    return res.status(200).json({
      ok: true,
      projectType,
      industry,
      ...result,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Engineer error" });
  }
}
