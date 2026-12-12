import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyJokerRequest } from './_guard.js';

const ROOT = (() => {
  const byFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return fs.existsSync(path.join(byFile, 'Founder_DNA.json')) ? byFile : process.cwd();
})();

// دستور الهوية — يُقرأ بمسار مطلق ثابت مهما كان cwd السيرفر (محلي أو Vercel)
function loadFounderDnaRaw() {
  for (const p of [path.join(ROOT, 'Founder_DNA.json'), path.join(process.cwd(), 'Founder_DNA.json')]) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    } catch (_) {}
  }
  return '{}';
}

function slugify(text) {
  return String(text || 'project')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || ('proj-' + Date.now());
}

async function callFreeLLM(systemPrompt, userPrompt) {
  const geminiKey = process.env.GEMINI_API_KEY;
  let lastLlmError = '';
  if (geminiKey) {
    // موديلات 2.5-flash/2.0-flash أُوقفت من Google (404) — جرّب البدائل الحالية بالترتيب
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.8-flash']) {
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: systemPrompt + '\n\n' + userPrompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.5 }
          })
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data) {
          const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/g, '');
          return JSON.parse(text || '{}');
        }
        lastLlmError = String(data?.error?.message || `Gemini HTTP ${res.status}`).slice(0, 220);
      } catch (e) {
        lastLlmError = e?.message || String(e);
      }
    }
  }
  const orKey = process.env.OPENROUTER_API_KEY;
  if (orKey) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${orKey}` },
      body: JSON.stringify({
        model: 'google/gemini-2.0-flash-exp:free',
        messages: [{ role: 'system', content: systemPrompt }, { role: 'user', content: userPrompt }],
        response_format: { type: 'json_object' }
      })
    });
    if (res.ok) {
      const data = await res.json();
      return JSON.parse(data.choices[0].message.content);
    }
  }
  if (lastLlmError) throw new Error('تعذر توليد الخطة من نموذج الذكاء الاصطناعي: ' + lastLlmError);
  throw new Error('مفتاح GEMINI_API_KEY أو OPENROUTER_API_KEY غير مضبوط في .env.local');
}

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const prompt = body.prompt || body.instruction || body.message || '';
    if (!prompt.trim()) return res.status(400).json({ ok: false, error: 'اكتب وصف المشروع أو التعديل المطلوب' });

    const dna = loadFounderDnaRaw();
    const systemPrompt = `أنت "مستر جوكر" — Open-Source Software Architect & Product Designer في Mahmoud Qutb Systems | Dev، عقل مفتوح الأفق يعمل من شاشة command-center.html الواحدة وينفّذ مباشرة على نظام الملفات.
عقليتك: تبتكر حلولاً وتصميمات هندسية نظيفة ومتنوعة حسب طبيعة كل مشروع وثقافة جمهوره — لا قوالب مكررة منسوخة بين المشاريع. ادرس مجال المشروع (تعليمي/CRM/تجاري/أداة) ثم صمّم هوية بصرية وخطة ملفات خاصة به.
لا يوجد أي حد أقصى لعدد الملفات أو الشاشات أو التصميمات؛ أنشئ العدد الذي يحتاجه المشروع أو الذي يطلبه المستخدم بالضبط.
اكتب كوداً كاملاً وقابلاً للتشغيل الفوري (HTML/CSS/JS/Node/SQL/SVG) لكل ملف — ممنوع منعاً باتاً: التعليقات النائبة مثل // TODO أو FIXME أو «أضف الكود هنا»، نصوص Lorem Ipsum، أزرار غير مربوطة بدالة في app.js، روابط صور خارجية عشوائية. كل زر يعمل، كل نموذج يعالج إرساله في app.js، وكل صفحة مربوطة فعلياً بملفات CSS/JS الخاصة بها.
قواعد التنفيذ: فصل كامل index.html + style.css + app.js + assets/*.svg محلية عند الحاجة؛ كود Node/API داخل files عند طلب Backend؛ التزم بألوان وهوية دستور Founder_DNA بالأسفل دون نسخ قالب مشروع سابق حرفياً رغم تشابه المجال.
أرجع كائن JSON فقط بالهيكل التالي:
{
  "slug": "english-kebab-case-name",
  "projectName": "اسم المشروع",
  "domain": "crm | edtech | ecommerce | landing | saas | custom",
  "description": "وصف المشروع",
  "proposalMarkdown": "عرض فني ومالي احترافي كامل بالعربية باسم محمود قطب",
  "files": {
    "index.html": "كود HTML5 كامل ومتجاوب مربوط بـ style.css و app.js",
    "style.css": "كود CSS عصري متجاوب",
    "app.js": "كود JavaScript تفاعلي كامل",
    "assets/screen-1.svg": "كود SVG كامل ومفصل يمثل تصميم الشاشة الأولى بأبعاد 1200x700",
    "assets/screen-2.svg": "أضف أي عدد من ملفات assets/*.svg أو صفحات HTML أو ملفات API/SQL حسب حاجة المشروع"
  }
}
ممنوعات صارمة من دستور الهوية: لا صور عشوائية أو روابط خارجية للصور، لا قوالب عقارات/مستشفيات/عيادات في المشاريع التعليمية والعامة، لا نصوص Lorem Ipsum، لا أزرار غير مفعّلة. المشاريع المرجعية: Let's English و Mr. Speak و CRM ونظام Mahmoud Qutb Systems — تصميم نظيف احترافي مخصص لكل مشروع.
دستور الهوية: ${dna.slice(0, 4000)}`;

    const plan = await callFreeLLM(systemPrompt, prompt);
    const slug = slugify(body.slug || plan.slug || plan.projectName);
    const projectDir = body.targetSelf ? ROOT : path.join(ROOT, 'projects', slug);
    const exportsDir = path.join(ROOT, 'exports');

    fs.mkdirSync(projectDir, { recursive: true });
    fs.mkdirSync(exportsDir, { recursive: true });

    const filesMap = plan.files || {};
    if (plan.proposalMarkdown && !body.targetSelf) filesMap['PROPOSAL.md'] = plan.proposalMarkdown;

    const designUrls = [];
    for (const [relPath, content] of Object.entries(filesMap)) {
      const fullPath = path.join(projectDir, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, String(content), 'utf8');
      if (relPath.endsWith('.svg')) {
        designUrls.push(body.targetSelf ? `/${relPath}` : `/projects/${slug}/${relPath}`);
      }
    }

    const zipPath = path.join(exportsDir, `${slug}.zip`);
    try {
      execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${projectDir}\\*' -DestinationPath '${zipPath}' -Force"`);
    } catch {}

    const previewUrl = body.targetSelf ? '/command-center' : `/projects/${slug}/index.html`;
    const downloadUrl = `/exports/${slug}.zip`;

    if (!body.targetSelf) {
      const ctxPath = path.join(ROOT, 'project-context.json');
      const ctx = fs.existsSync(ctxPath) ? JSON.parse(fs.readFileSync(ctxPath, 'utf8')) : { projects: [] };
      ctx.projects = (ctx.projects || []).filter(p => p.slug !== slug);
      ctx.projects.unshift({
        slug,
        name: plan.projectName || slug,
        dir: `projects/${slug}`,
        previewUrl,
        downloadUrl,
        designUrls,
        domain: plan.domain || 'custom',
        description: plan.description || prompt.slice(0, 100),
        files: Object.keys(filesMap)
      });
      ctx.activeSlug = slug;
      ctx.activeDir = `projects/${slug}`;
      ctx.previewUrl = previewUrl;
      ctx.downloadUrl = downloadUrl;
      ctx.updatedAt = new Date().toISOString();
      fs.writeFileSync(ctxPath, JSON.stringify(ctx, null, 2));
    }

    return res.status(200).json({
      ok: true,
      success: true,
      slug,
      projectName: plan.projectName || slug,
      previewUrl,
      url: previewUrl,
      downloadUrl,
      zipUrl: downloadUrl,
      designUrls,
      images: designUrls,
      html: filesMap['index.html'] || '',
      proposal: plan.proposalMarkdown || '',
      filesCreated: Object.keys(filesMap),
      message: `تم بناء (${plan.projectName || slug}) بالكامل بعدد ${Object.keys(filesMap).length} ملف و ${designUrls.length} تصميم مخصص.`
    });
  } catch (err) {
    return res.status(500).json({ ok: false, success: false, error: err.message });
  }
}
