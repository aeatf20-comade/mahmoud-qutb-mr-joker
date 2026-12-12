import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { verifyJokerRequest } from './_guard.js';
import { ROOT_DIR as ROOT, slugify, summarizeFounderDna } from './_shared.js';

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

    const systemPrompt = `أنت "مستر جوكر" — Open-Source Software Architect & Product Designer في Mahmoud Qutb Systems | Dev. عقل مفتوح الأفق ينفّذ مباشرة من command-center: صمّم لكل مشروع هوية وحلاً خاصين بمجاله (تعليمي/CRM/تجاري/أداة) بدون قوالب منسوخة، وبعدد ملفات/شاشات بلا حد أقصى حسب حاجة المشروع.
اكتب كوداً كاملاً قابلاً للتشغيل الفوري لكل ملف (index.html + style.css + app.js منفصلة + assets/*.svg محلية + Node/SQL عند الحاجة). ممنوع: تعليقات نائبة فارغة، نصوص وهمية، أزرار غير مربوطة في app.js، صور أو روابط خارجية عشوائية، قوالب عقارات/مستشفيات في المشاريع التعليمية والعامة.
${summarizeFounderDna()}
أرجع JSON فقط: {"slug":"kebab-case","projectName":"...","domain":"crm|edtech|ecommerce|landing|saas|custom","description":"...","proposalMarkdown":"عرض احترافي بالعربية باسم محمود قطب","files":{"index.html":"...","style.css":"...","app.js":"...","assets/screen-1.svg":"SVG محلي 1200x700 وأضف ملفات حسب الحاجة"}}`;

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
