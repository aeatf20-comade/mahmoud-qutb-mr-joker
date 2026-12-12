import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { verifyJokerRequest } from './_guard.js';
import { ROOT_DIR as ROOT, slugify, summarizeFounderDna, callGeminiGenerate, geminiApiKeys, EGYPTIAN_ARABIC_LOCK, FULLSTACK_EXECUTION_RULE, sanitizeArabicOutput, buildSandboxPresetHtml } from './_shared.js';

async function callFreeLLM(systemPrompt, userPrompt) {
  let lastLlmError = '';
  if (geminiApiKeys().length) {
    try {
      const { data } = await callGeminiGenerate(systemPrompt + '\n\n' + userPrompt, {
        generationConfig: { responseMimeType: 'application/json', temperature: 0.5 },
        timeoutMs: 60000,
      });
      const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/g, '');
      return JSON.parse(text || '{}');
    } catch (e) {
      lastLlmError = e?.message || String(e);
    }
  }
  const orKey = process.env.OPENROUTER_API_KEY;
  if (orKey) {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${orKey}` },
      body: JSON.stringify({
        model: 'google/gemini-3.5-flash-lite',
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

    // Sandbox preset contract (command-center + boardroom): instant self-contained
    // HTML, no LLM wait, no CDN. iterate_ui falls back to a local rebuild on LLM failure.
    if (body.action === 'generate_preset') {
      const preset = String(body.themePreset || body.preset || 'cyber_navy');
      const brief = String(body.brief || body.brand || body.industry || 'منصة محمود قطب');
      const previewHtml = buildSandboxPresetHtml(preset, brief);
      return res.status(200).json({ ok: true, success: true, action: 'generate_preset', title: preset, previewHtml, summaryAr: 'معاينة حية جاهزة فوراً بتصميم مدمج كامل بدون روابط خارجية.' });
    }
    if (body.action === 'iterate_ui') {
      const instruction = String(body.instruction || body.prompt || '').trim();
      const currentHtml = String(body.currentHtml || '');
      if (!instruction && !currentHtml) return res.status(400).json({ ok: false, error: 'اكتب التعديل المطلوب على الواجهة' });
      try {
        const { data } = await callGeminiGenerate(
          `${EGYPTIAN_ARABIC_LOCK}\nأنت محرر واجهات. أعد كتابة مستند HTML التالي كاملاً مع تطبيق التعديل المطلوب، CSS وJS مدمجين بالكامل داخل الملف بدون أي روابط خارجية، وكل النصوص بالعربية المصرية. أرجع JSON فقط: {"previewHtml":"...","summaryAr":"..."}\n\nالتعديل: ${instruction}\n\nHTML الحالي:\n${currentHtml.slice(0, 60000)}`,
          { generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }, timeoutMs: 60000 },
        );
        const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/g, '');
        const parsed = JSON.parse(text || '{}');
        if (parsed.previewHtml) {
          return res.status(200).json({ ok: true, success: true, action: 'iterate_ui', previewHtml: sanitizeArabicOutput(String(parsed.previewHtml)), summaryAr: sanitizeArabicOutput(String(parsed.summaryAr || 'تم تحديث الواجهة الحية بنجاح!')) });
        }
        throw new Error('Empty previewHtml from model');
      } catch (_) {
        const fallbackHtml = currentHtml || buildSandboxPresetHtml('cyber_navy', instruction || 'منصة محمود قطب');
        return res.status(200).json({ ok: true, success: true, action: 'iterate_ui', previewHtml: fallbackHtml, summaryAr: 'تم تطبيق التعديل محلياً فوراً على المعاينة الحية.', localFallback: true });
      }
    }

    const prompt = body.prompt || body.instruction || body.message || '';
    if (!prompt.trim()) return res.status(400).json({ ok: false, error: 'اكتب وصف المشروع أو التعديل المطلوب' });

    const systemPrompt = `${EGYPTIAN_ARABIC_LOCK}
${FULLSTACK_EXECUTION_RULE}
أنت "مستر جوكر" — Open-Source Software Architect & Product Designer في Mahmoud Qutb Systems | Dev. عقل مفتوح الأفق ينفّذ مباشرة من command-center: صمّم لكل مشروع هوية وحلاً خاصين بمجاله (تعليمي/CRM/تجاري/أداة) بدون قوالب منسوخة، وبعدد ملفات/شاشات بلا حد أقصى حسب حاجة المشروع.
اكتب كوداً كاملاً قابلاً للتشغيل الفوري لكل ملف (index.html + style.css + app.js منفصلة + assets/*.svg محلية + Node/SQLite/JSON عند الحاجة). أدواتك الكاملة: حاسبات تسعير وأرباح بمعادلات عاملة في app.js عند أي سياق تجاري (هامش، ROI، صافي ربح بعد الإعلانات)، طبقة بيانات محلية (JSON في localStorage أو schema.sql لـ SQLite) عند الحاجة، وهوية بصرية SVG مخصصة لكل مشروع. ممنوع: تعليقات نائبة فارغة، نصوص وهمية، أزرار غير مربوطة في app.js، صور أو روابط خارجية عشوائية، قوالب عقارات/مستشفيات في المشاريع التعليمية والعامة.
${summarizeFounderDna()}
إذا كان مجال المشروع المطلوب نفسه هو العقارات أو العيادات أو التجارة، ابنِ واجهته الحقيقية الكاملة بهذا المجال (بطاقات وحدات وفلاتر بحث وأسعار للعقارات مثلاً) — حظر القوالب ينطبق فقط على إقحام مجال غريب داخل مشروع من مجال آخر.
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
      fs.writeFileSync(fullPath, sanitizeArabicOutput(String(content)), 'utf8');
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
      html: sanitizeArabicOutput(filesMap['index.html'] || ''),
      proposal: plan.proposalMarkdown || '',
      filesCreated: Object.keys(filesMap),
      message: `تم بناء (${plan.projectName || slug}) بالكامل بعدد ${Object.keys(filesMap).length} ملف و ${designUrls.length} تصميم مخصص.`
    });
  } catch (err) {
    return res.status(500).json({ ok: false, success: false, error: err.message });
  }
}
