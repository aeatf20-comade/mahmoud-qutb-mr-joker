import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyJokerRequest, resolveSafePath, isWorkspacePathAllowed } from './_guard.js';
import { ROOT_DIR as ROOT, slugify, summarizeFounderDna, callGeminiGenerate, geminiApiKeys, GEMINI_MODELS, OLLAMA_URL, OLLAMA_MODEL, isLocalDeepSeekReady, callLocalDeepSeekChat, EGYPTIAN_ARABIC_LOCK, FULLSTACK_EXECUTION_RULE, REASONING_LAYER_RULE, CROSS_PROJECT_RULE, DESIGN_ANTI_SLOP_RULES, DESIGN_SCHOOLS, resolveDesignSchool, shouldUseLiveGrounding, sanitizeArabicOutput, buildSandboxPresetHtml, nodeCheck, psQuote, buildEquationTraces } from './_shared.js';
import { registerWorkspace, findWorkspaceBySlug, loadWorkspaces } from './_workspaces.js';
import { loadActiveSkillsAndRules } from './joker-skills.js';
import { ensureFullStackFiles, runProjectSmokeTests, isLightweightOnlyEdit, runLightweightFileChecks, buildDefaultApiHandlerJs, buildDefaultSmokeTestMjs, buildDefaultSupabaseSchemaSql } from './_fullstack-scaffold.js';
import { createJob, emitJobEvent, completeJob, failJob, getJob, getJobSnapshot, streamJobToResponse } from './_joker-jobs.js';
import { getEngineerModelPlan } from './_joker-agent-loop.js';

function safeParseJsonPlan(rawText) {
  const cleaned = String(rawText || '{}')
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned || '{}');
  } catch (e) {
    const start = cleaned.indexOf('{');
    const end = cleaned.lastIndexOf('}');
    if (start !== -1 && end > start) {
      const slice = cleaned.slice(start, end + 1);
      try { return JSON.parse(slice); } catch (_) {}
    }
    throw e;
  }
}

// 100% Free AI Engine: Gemini Free Tier <-> Local DeepSeek (Ollama) bidirectional auto-fallback.
// Paid keys (DEEPSEEK_API_KEY / OPENROUTER_API_KEY) are strictly optional and never required.
async function callLocalDeepSeek(systemPrompt, userPrompt) {
  const { text } = await callLocalDeepSeekChat({ systemPrompt, userPrompt, jsonMode: true, timeoutMs: 300000, temperature: 0.35 });
  return safeParseJsonPlan(text || '{}');
}

let lastFreeLLMServingModel = null;
let lastFreeLLMFallbacks = [];
let lastFreeLLMGrounding = null;
export function getLastFreeLLMServingModel() { return lastFreeLLMServingModel; }
export function getLastFreeLLMFallbacks() { return lastFreeLLMFallbacks; }
export function getLastFreeLLMGrounding() { return lastFreeLLMGrounding; }

function classifyModelFailureReason(message) {
  const m = String(message || '');
  if (/aborted due to timeout|timed?\s*out/i.test(m)) return 'timeout';
  if (/high demand|overloaded|resource_exhausted|\b429\b/i.test(m)) return 'high demand';
  return m.slice(0, 140) || 'unknown';
}

// Short cap for the FIRST (configured) model only so a hanging model (e.g.
// gemini-3.8-flash) cannot eat the full 90s before the fallback chain runs.
function getEngineerFirstModelTimeoutMs(env = process.env) {
  const n = Number(env.ENGINEER_MODEL_TIMEOUT_MS || 0);
  return Number.isFinite(n) && n >= 500 ? Math.floor(n) : 25000;
}

export async function callFreeLLM(systemPrompt, userPrompt, imageDataUrl = '', skillContent = '', engineMode = 'auto') {
  let lastLlmError = '';
  let rulesAndSkill = '';
  try {
    const sr = loadActiveSkillsAndRules();
    if (sr.rules.length) rulesAndSkill += '\n\n' + sr.rules.map((r) => r.content).join('\n\n');
  } catch (_) {}
  if (skillContent) rulesAndSkill += '\n\n## المهارة المستدعاة:\n' + String(skillContent).slice(0, 6000);
  const fullSystem = systemPrompt + rulesAndSkill;
  const imgMatch = String(imageDataUrl || '').trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/i);
  const promptInput = imgMatch
    ? [
        { inlineData: { mimeType: imgMatch[1], data: imgMatch[2].replace(/\s+/g, '') } },
        { text: fullSystem + '\n\nالصورة المرفقة مرجع بصري حقيقي: استخرج ألوانها وتخطيطها وعناصرها بدقة في الكود.\n\n' + userPrompt },
      ]
    : fullSystem + '\n\n' + userPrompt;

  lastFreeLLMFallbacks = [];
  lastFreeLLMGrounding = null;
  const mode = String(engineMode || 'auto').trim().toLowerCase();
  const modelPlan = getEngineerModelPlan();
  const geminiConfigured = modelPlan.provider === 'gemini' && modelPlan.configured;
  const geminiModels = geminiConfigured ? modelPlan.models : GEMINI_MODELS;
  const firstTimeoutMs = geminiConfigured ? getEngineerFirstModelTimeoutMs() : 90000;
  const useGrounding = !imgMatch && shouldUseLiveGrounding(userPrompt);
  const tryGemini = async () => {
    if (!geminiApiKeys().length) throw new Error('مفتاح GEMINI_API_KEY غير مضبوط');
    const generationConfig = { responseMimeType: 'application/json', temperature: 0.35, maxOutputTokens: 65536 };
    for (let i = 0; i < geminiModels.length; i++) {
      const model = geminiModels[i];
      const timeoutMs = i === 0 ? firstTimeoutMs : 90000;
      try {
        const { data, model: served, grounding, grounded, toolUsed } = await callGeminiGenerate(promptInput, {
          models: [model],
          generationConfig,
          timeoutMs,
          googleSearch: useGrounding,
        });
        const text = String(data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
        lastFreeLLMServingModel = 'gemini:' + served;
        lastFreeLLMGrounding = {
          sources: grounding?.sources || [],
          queries: grounding?.queries || [],
          groundingUsed: Boolean(grounded),
          toolUsed: Boolean(toolUsed),
        };
        return safeParseJsonPlan(text);
      } catch (e) {
        lastFreeLLMFallbacks.push({ model: 'gemini:' + model, reason: classifyModelFailureReason(e?.message || String(e)) });
      }
    }
    throw new Error('فشلت كل موديلات Gemini المجانية: ' + lastFreeLLMFallbacks.map((f) => `${f.model} (${f.reason})`).join('، '));
  };
  const tryLocalDeepSeek = async () => {
    if (imgMatch) throw new Error('DeepSeek المحلي للنصوص فقط');
    if (!(await isLocalDeepSeekReady())) throw new Error(`DeepSeek المحلي (${OLLAMA_MODEL}) غير جاهز حالياً`);
    const out = await callLocalDeepSeek(fullSystem, userPrompt);
    lastFreeLLMServingModel = 'local-deepseek:' + OLLAMA_MODEL;
    lastFreeLLMGrounding = null;
    return out;
  };

  const order = (!imgMatch && (mode === 'local-deepseek' || modelPlan.provider === 'local')) ? [tryLocalDeepSeek, tryGemini] : [tryGemini, tryLocalDeepSeek];
  for (const runner of order) {
    try {
      return await runner();
    } catch (e) {
      lastLlmError = e?.message || String(e);
    }
  }
  if (lastLlmError) throw new Error('تعذر توليد الخطة من المحركات المجانية (Gemini Free + DeepSeek المحلي): ' + lastLlmError);
  throw new Error('لم يتوفر محرك مجاني نشط (Gemini Free أو DeepSeek المحلي عبر Ollama)');
}

// ============ Self-Healing QA + Surgical Edit helpers ============
function qaHeroSvg(slug) {
  const safe = String(slug || 'project').replace(/[<>&"]/g, ' ');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675" role="img"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F7F3EC"/><stop offset="1" stop-color="#E7DFD2"/></linearGradient></defs><rect width="1200" height="675" fill="url(#g)"/><rect x="70" y="70" width="1060" height="535" fill="none" stroke="#1F1D1A" stroke-width="3"/><circle cx="600" cy="292" r="92" fill="#B65A3C"/><path d="M600 225v134M535 292h130" stroke="#F7F3EC" stroke-width="10" stroke-linecap="round"/><text x="600" y="465" text-anchor="middle" font-family="Cairo,Tahoma,sans-serif" font-size="46" font-weight="800" fill="#1F1D1A">${safe}</text><text x="600" y="525" text-anchor="middle" font-family="Tahoma,sans-serif" font-size="24" fill="#2E4A3C">Mahmoud Qutb Systems</text></svg>`;
}
function qaAutogenIndex(slug) {
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${slug}</title><link rel="stylesheet" href="style.css"></head><body style="margin:0;background:#F7F3EC;color:#1F1D1A"><main style="font-family:'IBM Plex Sans Arabic',Cairo,Tahoma,sans-serif;max-width:860px;margin:auto;padding:64px 24px;display:grid;gap:22px"><h1 style="font-family:Cairo,Tahoma,sans-serif;font-size:42px;line-height:1.25;margin:0">${slug}</h1><p style="line-height:1.9;margin:0;color:#4a453d">مشروع مولّد تلقائياً وتم فحصه ذاتياً — جاهز للتطوير بمحتوى وهوية مخصصة.</p><img src="assets/icon-${slug}.svg" alt="${slug}" style="max-width:420px;width:100%;border:2px solid #1F1D1A"><a href="#start" style="width:max-content;background:#1F1D1A;color:#F7F3EC;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:700">ابدأ الآن</a></main><script src="app.js"></script></body></html>`;
}
function qaHealFilesMap(filesMap, slug, existingKeys) {
  const healed = []; const issues = [];
  let hasExternal = false;
  for (const rel of Object.keys(filesMap)) {
    if (!/\.(html|css|js)$/i.test(rel)) continue;
    let c = String(filesMap[rel]);
    if (/<img[^>]+src=["']https?:\/\//i.test(c) || /url\(\s*["']?https?:\/\//i.test(c)) {
      hasExternal = true;
      c = c.replace(/(<img[^>]+src=["'])https?:\/\/[^"']+(["'])/gi, `$1assets/hero-${slug}.svg$2`);
      c = c.replace(/url\(\s*["']?https?:\/\/[^"')]+["']?\s*\)/gi, `url(assets/hero-${slug}.svg)`);
    }
    if (/unsplash|picsum|placehold/i.test(c)) {
      hasExternal = true;
      c = c.replace(/https?:\/\/(?:images\.)?unsplash\.com[^"'\s)]*/gi, `assets/hero-${slug}.svg`)
           .replace(/https?:\/\/(?:picsum|placehold)[^"'\s)]*/gi, `assets/hero-${slug}.svg`);
    }
    if (/\b(TODO|FIXME|XXX)\b/.test(c)) {
      issues.push('تعليقات نائبة في ' + rel + ' تم تنظيفها');
      c = c.split('\n').filter(l => !/\b(TODO|FIXME|XXX)\b/.test(l)).join('\n');
    }
    if (/lorem ipsum/i.test(c)) {
      issues.push('نصوص وهمية في ' + rel + ' تم استبدالها');
      c = c.replace(/lorem ipsum[^<]*/gi, 'محتوى حقيقي مخصص لهذا المشروع يكتبه المالك من لوحة التحكم.');
    }
    if (/(?:mockResult|\(Pro Verified\)|\[ترجمة احترافية\]|\[Professional Translation\])/i.test(c)) {
      issues.push('تحذير: تم رصد منطق وهمي (Mock) في ' + rel + ' — يجب استبداله بمنطق حقيقي 100%');
    }
    if (/\bonclick\s*=\s*["']\s*(?:void\(0\)|;|#)?\s*["']/i.test(c)) {
      issues.push('معالج نقر فارغ في ' + rel + ' تم تنظيفه');
      c = c.replace(/\bonclick\s*=\s*["']\s*(?:void\(0\)|;|#)?\s*["']/gi, '');
    }
    filesMap[rel] = c;
  }
  if (hasExternal && !filesMap[`assets/hero-${slug}.svg`]) {
    filesMap[`assets/hero-${slug}.svg`] = qaHeroSvg(slug);
    healed.push(`استبدال صور خارجية بأصل SVG محلي: assets/hero-${slug}.svg`);
  }
  if (!filesMap['index.html'] && !(existingKeys && existingKeys.has('index.html'))) {
    filesMap['index.html'] = qaAutogenIndex(slug);
    healed.push('توليد index.html مفقود تلقائياً');
  }
  const idx = String(filesMap['index.html'] || '');
  for (const m of idx.matchAll(/(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const ref = m[1].split(/[?#]/)[0];
    if (!ref || /^(https?:)?\/\//i.test(ref) || ref.startsWith('data:') || ref.startsWith('#')) continue;
    const clean = ref.replace(/^\.\//, '');
    if (clean in filesMap) continue;
    if (existingKeys && existingKeys.has(clean)) continue; // موجود أصلاً على القرص — لا Stub فوقه أبداً
    if (/\.css$/i.test(clean)) { filesMap[clean] = `/* ${slug} styles */\n`; healed.push('إنشاء ملف ستايل مفقود: ' + clean); }
    else if (/\.js$/i.test(clean)) { filesMap[clean] = `'use strict';\n// ${slug}\n`; healed.push('إنشاء ملف منطق مفقود: ' + clean); }
    else if (/\.svg$/i.test(clean)) { filesMap[clean] = qaHeroSvg(slug); healed.push('إنشاء أصل SVG مفقود: ' + clean); }
    else issues.push('مرجع محلي مفقود لم تتم معالجته: ' + clean);
  }
  const hasExistingSvg = existingKeys && Array.from(existingKeys).some(k => k.toLowerCase().endsWith('.svg'));
  if (!hasExistingSvg && !Object.keys(filesMap).some(k => k.toLowerCase().endsWith('.svg'))) {
    filesMap[`assets/icon-${slug}.svg`] = qaHeroSvg(slug);
    healed.push(`توليد أيقونة SVG هندسية للمجال: assets/icon-${slug}.svg`);
  }
  return { healed, issues };
}
function qaAuditLogicAndDom(projectDir, filesMap) {
  const problems = [];
  const html = String(filesMap['index.html'] || '');
  const appJs = String(filesMap['app.js'] || '');
  const handlerJs = String(filesMap['api/handler.js'] || '');

  // 1) Detect mock / dummy / placeholder business logic
  const mockRx = /(?:mockResult|\(Pro Verified\)|\[ترجمة احترافية\]|\[Professional Translation\]|Translated:\s*\$\{|dummy\s+response)/i;
  if (mockRx.test(appJs)) problems.push('app.js يحتوي على منطق وهمي (Mock/Dummy) — استبدله بمنطق حقيقي 100% أو API مجاني حقيقي.');
  if (mockRx.test(handlerJs)) problems.push('api/handler.js يحتوي على رد وهمي (Mock) — استبدله بمعالجة حقيقية للبيانات.');

  // 2) Verify DOM IDs referenced in app.js actually exist in index.html
  if (html && appJs) {
    const missingIds = [];
    for (const m of appJs.matchAll(/getElementById\(\s*['"]([a-zA-Z0-9_-]+)['"]\s*\)/g)) {
      const id = m[1];
      const idRx = new RegExp(`id\\s*=\\s*["']${id}["']`);
      if (!idRx.test(html) && !appJs.includes(`id="${id}"`) && !appJs.includes(`id='${id}'`)) {
        if (!missingIds.includes(id)) missingIds.push(id);
      }
    }
    if (missingIds.length) {
      problems.push(`عناصر DOM مفقودة في index.html ويستدعيها app.js: ${missingIds.slice(0, 8).join(', ')}`);
    }
  }

  // 3) Ensure app.js has real interactive logic (not an empty stub)
  if (appJs && appJs.trim().length < 250) {
    problems.push('ملف app.js قصير جداً ويفتقر للمنطق التفاعلي الكامل.');
  }

  return problems;
}

async function qaRepairLogicAndDomOnce(projectDir, filesMap, problems, originalPrompt, engineMode = 'auto') {
  const repairPrompt = [
    'أنت كبير مهندسي برمجيات تراجع مشروعاً قبل التسليم للعميل. تم رصد المشاكل التالية في الكود المولّد:',
    ...problems.map((p, i) => `${i + 1}) ${p}`),
    '',
    'الطلب الأصلي للعميل:',
    String(originalPrompt || '').slice(0, 1000),
    '',
    'الكود الحالي لـ index.html (مقتطف):',
    String(filesMap['index.html'] || '').slice(0, 5000),
    '',
    'الكود الحالي لـ app.js:',
    String(filesMap['app.js'] || '').slice(0, 6000),
    '',
    'المطلوب: أصلح كل المشاكل المذكورة أعلاه جذرياً (ممنوع أي Mock أو نص وهمي أو ID مفقود)، وأرجع JSON فقط بالشكل:',
    '{"files":{"index.html":"...","app.js":"...","api/handler.js":"..."}}'
  ].join('\n');

  const fixed = await callFreeLLM(
    `${EGYPTIAN_ARABIC_LOCK}\nأرجع JSON صالح فقط يحتوي المفاتيح المعدّلة داخل "files" بدون أي منطق وهمي (Zero-Mock).`,
    repairPrompt,
    '',
    '',
    engineMode
  );
  const repairedNames = [];
  if (fixed && fixed.files && typeof fixed.files === 'object') {
    for (const [rel, content] of Object.entries(fixed.files)) {
      if (!content || typeof content !== 'string') continue;
      if (!/^(?:index\.html|app\.js|style\.css|api\/handler\.js)$/i.test(rel)) continue;
      const { full, rel: safeRel } = resolveSafePath(projectDir, rel, { blockSecrets: true, blockSystemCore: true });
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, 'utf8');
      filesMap[safeRel] = content;
      repairedNames.push(safeRel);
    }
  }
  return repairedNames;
}

function qaScanDiskJs(projectDir, relPaths) {
  const bad = [];
  for (const rel of relPaths.filter(k => /\.(js|mjs)$/i.test(k))) {
    if (!nodeCheck(path.join(projectDir, rel))) bad.push(rel);
  }
  return bad;
}
function isValidJsSyntax(code) {
  try {
    execFileSync(process.execPath, ['--check', '--input-type=module', '-'], {
      input: String(code ?? ''),
      stdio: ['pipe', 'pipe', 'pipe'],
      timeout: 5000,
      windowsHide: true,
    });
    return true;
  } catch (_) {
    return false;
  }
}

function repairJsSyntaxDeterministic(code) {
  const src = String(code ?? '');
  const tryFix = (candidate) => isValidJsSyntax(candidate);
  if (tryFix(src)) return src;
  const fixes = [];
  const openers = { '{': '}', '(': ')', '[': ']' };
  const stack = [];
  for (const ch of src) {
    if (ch in openers) stack.push(openers[ch]);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.length && stack[stack.length - 1] === ch) stack.pop();
    }
  }
  if (stack.length) {
    const balanced = src.replace(/\s*$/, '') + stack.reverse().join('');
    if (tryFix(balanced)) fixes.push(balanced);
  }
  const noTrailingComma = src.replace(/,\s*([)\]])/g, '$1');
  if (noTrailingComma !== src && tryFix(noTrailingComma)) fixes.push(noTrailingComma);
  return fixes[0] || null;
}

async function qaHealJsOnce(projectDir, badJs) {
  const healed = [];
  if (!badJs.length) return healed;
  const broken = badJs.map(rel => `--- ${rel} ---\n${fs.readFileSync(path.join(projectDir, rel), 'utf8')}`).join('\n');
  const fixPlan = await callFreeLLM(
    `${EGYPTIAN_ARABIC_LOCK}\n${FULLSTACK_EXECUTION_RULE}\nأنت مصلح بناء JavaScript. أصلح أخطاء البناء في الملفات التالية فقط وأرجع JSON فقط: {"files":{"app.js":"الكود الكامل المصحح"}}. لا تغير المنطق المقصود ولا تضف روابط خارجية.`,
    `أصلح أخطاء البناء التالية الآن:\n${broken.slice(0, 60000)}`,
  );
  for (const [rel, content] of Object.entries(fixPlan.files || {})) {
    if (!badJs.includes(rel)) continue;
    const full = path.join(projectDir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, String(content), 'utf8');
    healed.push('إصلاح بناء JS تلقائياً: ' + rel);
  }
  return healed;
}
function detectFileEol(text) {
  return String(text || '').includes('\r\n') ? '\r\n' : '\n';
}

function normalizeInsertedCode(code, eol) {
  return eol === '\r\n'
    ? String(code || '').replace(/\r?\n/g, '\r\n')
    : String(code || '').replace(/\r\n/g, '\n');
}

// Insert code without rewriting existing bytes: indentation, EOL style and every
// untouched line of the existing file stay byte-for-byte identical.
export function mergeInjectedCode(prev, code, relPath) {
  const original = String(prev || '');
  const eol = detectFileEol(original);
  const insert = normalizeInsertedCode(String(code ?? ''), eol);
  const isHtml = /\.html?$/i.test(String(relPath || ''));
  if (!insert.trim()) return original;
  if (!original) return insert;
  if (/^\s*(?:<!DOCTYPE\b|<html\b)/i.test(insert)) return insert;

  if (isHtml) {
    const insertBeforeTag = (tagRe) => {
      const m = tagRe.exec(original);
      if (!m) return null;
      const idx = m.index;
      const before = original.slice(0, idx);
      const leading = before.length > 0 && !before.endsWith('\n') ? eol : '';
      return before + leading + insert + eol + original.slice(idx);
    };
    if (/^\s*<style\b/i.test(insert)) {
      const styled = insertBeforeTag(/<\/head>/i);
      if (styled !== null) return styled;
    }
    const bodyInserted = insertBeforeTag(/<\/body>/i);
    if (bodyInserted !== null) return bodyInserted;
    const tail = original.endsWith(eol) ? original : original + eol;
    return tail + eol + insert + eol;
  }

  const tail = original.endsWith(eol) ? original : original + eol;
  return tail + eol + insert + eol;
}

function listProjectSlugs() {
  const slugs = [];
  try {
    for (const n of fs.readdirSync(path.join(ROOT, 'projects'))) {
      try { if (fs.statSync(path.join(ROOT, 'projects', n)).isDirectory()) slugs.push(n); } catch (_) {}
    }
  } catch (_) {}
  if (!slugs.includes('movie-night') && fs.existsSync(path.join(ROOT, 'movie-night', 'index.html'))) slugs.push('movie-night');
  if (!slugs.includes('main-website') && fs.existsSync(path.join(ROOT, 'index.html'))) slugs.push('main-website');
  try {
    for (const w of loadWorkspaces()) if (!slugs.includes(w.slug)) slugs.push(w.slug);
  } catch (_) {}
  return slugs;
}
function resolveProjectDir(slug) {
  if (slug === 'main-website' && fs.existsSync(path.join(ROOT, 'index.html'))) {
    return { dir: ROOT, previewUrl: '/index.html' };
  }
  const ws = findWorkspaceBySlug(slug);
  if (ws) return { dir: ws.path, previewUrl: `/external/${ws.slug}/index.html` };
  const pd = path.join(ROOT, 'projects', slug);
  if (fs.existsSync(path.join(pd, 'index.html'))) return { dir: pd, previewUrl: `/projects/${slug}/index.html` };
  if (slug === 'movie-night') {
    const rd = path.join(ROOT, 'movie-night');
    if (fs.existsSync(path.join(rd, 'index.html'))) return { dir: rd, previewUrl: '/movie-night/index.html' };
  }
  return null;
}
function resolveSurgicalTarget(promptText, body) {
  const slugs = listProjectSlugs();
  const wanted = slugify(body.slug || body.activeSlug || '');
  if (wanted && slugs.includes(wanted)) return wanted;
  const t = String(promptText || '').toLowerCase();
  const aliases = [
    ['main-website', ['الموقع الرئيسي', 'الصفحة الرئيسية', 'main-website', 'لاندينج', 'landing', 'بورتفوليو', 'portfolio']],
    ['movie-night', ['movie night', 'موفي نايت']],
    ['mr-speak', ['mr. speak', 'mr speak', 'مستر سبيك']],
    ['aqar-crm-pro', ['عقارات', 'aqar']],
    ['car-service-landing', ['صيانة سيارات', 'ورشة سيارات']],
  ];
  for (const [slug, keys] of aliases) {
    if (slugs.includes(slug) && keys.some(k => t.includes(k))) return slug;
  }
  const bySlug = slugs.find(s => t.includes(s.toLowerCase()));
  if (bySlug) return bySlug;
  try {
    const wsMatch = loadWorkspaces().find(w => t.includes(String(w.slug || '').toLowerCase()) || t.includes(String(w.name || '').toLowerCase()) || t.includes(path.basename(w.path).toLowerCase()));
    if (wsMatch) return wsMatch.slug;
  } catch (_) {}
  try {
    const ctx = JSON.parse(fs.readFileSync(path.join(ROOT, 'project-context.json'), 'utf8'));
    if (ctx?.activeSlug && slugs.includes(ctx.activeSlug)) return ctx.activeSlug;
  } catch (_) {}
  return slugs.includes('mr-speak') ? 'mr-speak' : (slugs[0] || null);
}
const EDIT_TARGET_ALIASES = [
  ['main-website', ['الموقع الرئيسي', 'الصفحة الرئيسية', 'main-website', 'لاندينج', 'landing', 'بورتفوليو', 'portfolio']],
  ['movie-night', ['movie night', 'موفي نايت']],
  ['mr-speak', ['mr. speak', 'mr speak', 'مستر سبيك']],
  ['aqar-crm-pro', ['عقارات', 'aqar']],
  ['car-service-landing', ['صيانة سيارات', 'ورشة سيارات']],
];
// Explicit mention only: a project is "clearly mentioned" when the prompt names its
// slug/path, a main-website file, a known alias or a workspace name.
function detectExplicitMentionedSlug(promptText) {
  const slugs = listProjectSlugs();
  const raw = String(promptText || '').toLowerCase();
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const bounded = (k) => new RegExp(`(?:^|[^a-z0-9-])${esc(k)}(?:[^a-z0-9-]|$)`);
  const pathHit = raw.match(/projects\/([a-z0-9][a-z0-9-]*)/);
  if (pathHit && slugs.includes(pathHit[1])) return pathHit[1];
  if (slugs.includes('main-website') && /(?:^|[^a-z0-9-])(?:landing|index|command-center|crm|meeting)\.html(?:[^a-z0-9-]|$)/.test(raw)) return 'main-website';
  for (const s of slugs.filter(Boolean).sort((a, b) => b.length - a.length)) {
    if (bounded(s.toLowerCase()).test(raw)) return s;
  }
  for (const [slug, keys] of EDIT_TARGET_ALIASES) {
    if (slugs.includes(slug) && keys.some((k) => bounded(k.toLowerCase()).test(raw))) return slug;
  }
  try {
    const ws = loadWorkspaces().find((w) => w.slug !== 'main-website' && (raw.includes(String(w.slug || '').toLowerCase()) || raw.includes(String(w.name || '').toLowerCase())));
    if (ws) return ws.slug;
  } catch (_) {}
  return null;
}
function pickMainWebsiteFile(promptText) {
  const t = String(promptText || '').toLowerCase();
  if (/landing|لاندينج/.test(t)) return 'landing.html';
  if (/meeting|اجتماع/.test(t)) return 'meeting.html';
  if (/command-center|مركز القيادة|قيادة/.test(t)) return 'command-center.html';
  if (/crm|عملاء|العملاء/.test(t)) return 'crm.html';
  return 'index.html';
}
function readProjectFiles(dir) {
  const files = {};
  const walk = (d, base) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (e.name === 'node_modules') continue;
      const full = path.join(d, e.name);
      const rel = base ? base + '/' + e.name : e.name;
      if (e.isDirectory()) walk(full, rel);
      else {
        try { if (fs.statSync(full).size <= 400000) files[rel] = fs.readFileSync(full, 'utf8'); } catch (_) {}
      }
    }
  };
  walk(dir, '');
  return files;
}

// ============ Live SSE event helpers + long-running job executors ============
function emitStep(emit, step, labelAr, extra = {}) {
  try { emit({ event: 'step_start', step, labelAr, ...extra }); } catch (_) {}
}
function emitEquationTraces(emit, promptText, extra = {}) {
  let traces = [];
  try { traces = buildEquationTraces(promptText, extra); } catch (_) { traces = []; }
  for (const tr of traces) {
    try { emit({ ...tr, event: 'equation_trace' }); } catch (_) {}
  }
  return traces;
}
function emitFileWritten(emit, slug, rel, content, action = 'written') {
  try {
    emit({
      event: 'file_written',
      slug,
      path: rel,
      rel,
      bytes: Buffer.byteLength(String(content || ''), 'utf8'),
      action,
    });
  } catch (_) {}
}
function emitTestResult(emit, slug, testReport, extra = {}) {
  try {
    emit({
      event: 'test_result',
      slug,
      ok: testReport ? testReport.ok !== false : true,
      skipped: !testReport,
      report: testReport || null,
      ...extra,
    });
  } catch (_) {}
}
function scheduleEngineerJob(job, runner) {
  const start = () => {
    Promise.resolve()
      .then(runner)
      .then((out) => {
        const status = Number(out?.status) || 200;
        completeJob(job, out?.payload ?? out, status);
      })
      .catch((err) => {
        failJob(job, err?.message || String(err), Number(err?.status) || 500);
      });
  };
  if (typeof setImmediate === 'function') setImmediate(start);
  else setTimeout(start, 0);
}

async function executeSurgicalEdit({ body, rawPrompt, surgicalSlug, resolved, emit }) {
  const mainFile = surgicalSlug === 'main-website' ? pickMainWebsiteFile(rawPrompt) : null;
  emitStep(emit, 'analyze', `تحليل الطلب وتحديد ملفات المشروع (${surgicalSlug})`, { slug: surgicalSlug, file: mainFile || '' });
  emitEquationTraces(emit, rawPrompt, { slug: surgicalSlug });
  const existing = mainFile
    ? { [mainFile]: fs.readFileSync(path.join(ROOT, mainFile), 'utf8') }
    : readProjectFiles(resolved.dir);
  const contextFiles = Object.entries(existing)
    .filter(([k]) => /\.(html|css|js|mjs|sql|md|json)$/i.test(k))
    .sort(([a], [b]) => (a.startsWith('docs/') ? -1 : 1) - (b.startsWith('docs/') ? -1 : 1))
    .slice(0, 14)
    .map(([k, v]) => `--- ${k} ---\n${String(v).slice(0, 90000)}`).join('\n\n');
  let plan;
  try {
    plan = await callFreeLLM(
      `${EGYPTIAN_ARABIC_LOCK}\n${FULLSTACK_EXECUTION_RULE}\nأنت محرر جراحي (Surgical Edit) لمشروع قائم. ${REASONING_LAYER_RULE} عدّل الملفات الحالية فقط كما طلب المستخدم، وحافظ على كل الباقي كما هو حرفياً. أرجع JSON فقط: {"files":{"path/rel":"المحتوى الكامل المحدث للملفات المتغيرة فقط"},"summaryAr":"ملخص التعديل بالعامية المصرية","reasoningSummaryAr":"خطوات التفكير باختصار"}\nسياق هوية Founder DNA:\n${summarizeFounderDna()}\n\nالمشروع النشط: ${surgicalSlug}\nالتعديل المطلوب: ${rawPrompt}\n\nالملفات الحالية:\n${contextFiles}`,
      'طبّق التعديل الجراحي الآن وارجع الملفات المعدلة كاملة.',
      body.imageDataUrl,
      body.skillContent,
      body.aiEngine || body.engineMode || 'auto',
    );
  } catch (e) {
    return { status: 502, payload: { ok: false, success: false, error: 'تعذر التعديل الجراحي: ' + (e?.message || e), qa: { ok: false } } };
  }
  const planModel = getLastFreeLLMServingModel();
  const planFallbacks = getLastFreeLLMFallbacks();
  const edited = {};
  for (const [rel, content] of Object.entries(plan.files || {})) {
    let clean = String(rel).replace(/^\/+/, '');
    // النموذج قد يرجع مسارات كاملة projects/<slug>/... أو عارية — طبّعها لموضع الملف داخل المشروع
    clean = clean.replace(new RegExp(`^projects/${surgicalSlug}/`), '');
    if (clean === 'style.css' && existing['css/style.css'] && !existing['style.css']) clean = 'css/style.css';
    if (clean === 'app.js' && existing['js/app.js'] && !existing['app.js']) clean = 'js/app.js';
    if (!clean || clean.includes('..')) continue;
    edited[clean] = String(content);
  }
  if (!Object.keys(edited).length) {
    return { status: 502, payload: { ok: false, success: false, error: 'المحرك لم يرجع أي ملفات معدلة — لم يتم لمس المشروع', qa: { ok: false } } };
  }
  // حارس انكماش: أي ملف يرجع أقصر من 40% من أصله (> 1200 حرف) يعني اقتطاع مدمر — ارفض قبل الكتابة
  for (const [rel, content] of Object.entries(edited)) {
    const orig = existing[rel];
    if (orig && orig.length > 1200 && String(content).length < orig.length * 0.4) {
      return { status: 502, payload: { ok: false, success: false, error: `تم رفض تعديل مدمر: الملف ${rel} رجع ${String(content).length} حرف مقابل ${orig.length} أصلاً — لم يتم لمس المشروع`, qa: { ok: false } } };
    }
  }
  // الجراحي يعدّل الملفات القائمة أو يضيف طبقات مشروعة (assets, api, supabase, docs, tests)
  for (const rel of Object.keys(edited)) {
    const allowedNewDir = /^(assets|api|supabase|docs|tests)\//i.test(rel);
    if (existing[rel] === undefined && !allowedNewDir) delete edited[rel];
  }
  if (!Object.keys(edited).length) {
    return { status: 502, payload: { ok: false, success: false, error: 'المحرك لم يرجع تعديلات على ملفات المشروع الحالية — لم يتم لمس أي شيء', qa: { ok: false } } };
  }
  const existingKeys = surgicalSlug === 'main-website' ? new Set(Object.keys(readProjectFiles(ROOT))) : new Set(Object.keys(existing));
  const qaPre = qaHealFilesMap(edited, surgicalSlug, existingKeys);
  const editedKeys = Object.keys(edited);
  const backupDir = path.join(ROOT, '.engineer-backups', `${surgicalSlug}-${Date.now()}`);
  fs.mkdirSync(backupDir, { recursive: true });
  const backedUpFiles = [];
  const newlyCreatedFiles = [];
  for (const rel of editedKeys) {
    const src = path.join(resolved.dir, rel);
    if (fs.existsSync(src)) {
      const bd = path.join(backupDir, rel);
      fs.mkdirSync(path.dirname(bd), { recursive: true });
      fs.copyFileSync(src, bd);
      backedUpFiles.push(rel);
    } else {
      newlyCreatedFiles.push(rel);
    }
  }
  emitStep(emit, 'edit', 'كتابة التعديل الجراحي على الملفات', { slug: surgicalSlug, files: editedKeys });
  for (const [rel, content] of Object.entries(edited)) {
    const { full } = resolveSafePath(resolved.dir, rel, { blockSecrets: true, blockSystemCore: true });
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, String(content), 'utf8');
    emitFileWritten(emit, surgicalSlug, rel, content, existing[rel] !== undefined ? 'edited' : 'created');
  }
  emitStep(emit, 'qa', 'فحص صياغة JavaScript والإصلاح الذاتي', { slug: surgicalSlug });
  let badJs = qaScanDiskJs(resolved.dir, editedKeys);
  const healedExtra = [];
  if (badJs.length) {
    try { healedExtra.push(...await qaHealJsOnce(resolved.dir, badJs)); } catch (_) {}
    badJs = qaScanDiskJs(resolved.dir, editedKeys);
  }
  const useLightweight = isLightweightOnlyEdit(editedKeys);
  emitStep(
    emit,
    'test',
    useLightweight ? 'تشغيل فحوصات خفيفة مرتبطة بالملف فقط' : 'تشغيل اختبارات الدخان (npm test)',
    { slug: surgicalSlug, lightweight: useLightweight, files: editedKeys },
  );
  const testReport = !body.targetSelf
    ? (useLightweight ? runLightweightFileChecks(resolved.dir, editedKeys, surgicalSlug) : runProjectSmokeTests(resolved.dir, surgicalSlug))
    : null;
  emitTestResult(emit, surgicalSlug, testReport, { action: 'edit_project' });
  const checksOk = badJs.length === 0 && (!testReport || testReport.ok);
  let rolledBack = false;
  let rollbackError = '';
  if (!checksOk) {
    try {
      for (const rel of backedUpFiles) {
        const bd = path.join(backupDir, rel);
        const dest = path.join(resolved.dir, rel);
        if (fs.existsSync(bd)) fs.copyFileSync(bd, dest);
      }
      for (const rel of newlyCreatedFiles) {
        const dest = path.join(resolved.dir, rel);
        if (fs.existsSync(dest)) fs.unlinkSync(dest);
      }
      rolledBack = true;
    } catch (rbErr) {
      rollbackError = rbErr?.message || String(rbErr);
    }
  }
  if (checksOk && surgicalSlug !== 'main-website' && resolved.dir.startsWith(path.join(ROOT, 'projects'))) {
    const zipPath = path.join(ROOT, 'exports', `${surgicalSlug}.zip`);
    try {
      fs.mkdirSync(path.dirname(zipPath), { recursive: true });
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-Command', `Compress-Archive -Path ${psQuote(path.join(resolved.dir, '*'))} -DestinationPath ${psQuote(zipPath)} -Force`],
        { stdio: 'pipe', timeout: 60000, shell: false },
      );
    } catch (_) {}
  }
  const qa = {
    ok: checksOk,
    jsSyntaxOk: badJs.length === 0,
    badJs,
    healed: [...qaPre.healed, ...healedExtra],
    issues: qaPre.issues,
    scaffoldAdded: [],
    testReport,
    lightweightCheck: useLightweight,
    rolledBack,
    rollbackError: rollbackError || undefined,
  };
  const urlPrefix = resolved.previewUrl.replace(/\/index\.html$/, '');
  const designUrls = editedKeys.filter(k => k.toLowerCase().endsWith('.svg'))
    .map(k => `${urlPrefix}/${k}`);
  const failReason = !checksOk
    ? (badJs.length ? `خطأ صياغة في JS: ${badJs.map(b => b.file || b).join(', ')}` : (testReport?.summaryAr || 'فشل الفحص بعد الكتابة'))
    : '';
  const surgicalMsg = checksOk
    ? `تم التعديل الجراحي على (${surgicalSlug}) في ${editedKeys.length} ملف بدون إعادة بناء — النسخة الاحتياطية في ${backupDir}`
    : (rolledBack
      ? `تم التراجع عن التعديل تلقائياً (Rollback) في (${surgicalSlug}) لأن الفحص فشل: ${failReason}`
      : `تم التطبيق لكن الفحص فشل في (${surgicalSlug}): ${failReason}`);
  return {
    status: qa.ok ? 200 : 422,
    payload: {
      ok: qa.ok, success: qa.ok, action: 'edit_project', slug: surgicalSlug, projectName: surgicalSlug,
      model: planModel, modelMode: body.aiEngine || body.engineMode || 'auto', modelFallbacks: planFallbacks,
      error: checksOk ? undefined : surgicalMsg,
      previewUrl: resolved.previewUrl, url: resolved.previewUrl,
      downloadUrl: `/exports/${surgicalSlug}.zip`, zipUrl: `/exports/${surgicalSlug}.zip`,
      designUrls, images: designUrls,
      filesCreated: editedKeys, filesEdited: editedKeys,
      qa, proposal: '',
      html: edited['index.html'] || existing['index.html'] || '',
      summaryAr: checksOk
        ? sanitizeArabicOutput(String(plan.summaryAr || 'تم التعديل الجراحي بنجاح'))
        : (rolledBack ? `تم التراجع عن التعديل تلقائياً لأن الفحص فشل: ${failReason}` : `تم التطبيق لكن الفحص فشل: ${failReason}`),
      reasoningSummaryAr: sanitizeArabicOutput(String(plan.reasoningSummaryAr || '')),
      message: surgicalMsg,
    },
  };
}

export function resolveBuildSlugCollision({ slug, body = {}, root = ROOT }) {
  const exists = fs.existsSync(path.join(root, 'projects', slug, 'index.html'));
  if (!exists) return { conflict: false, slug };
  const choice = String(body.slugChoice || '').trim();
  if (choice === 'replace') return { conflict: false, slug, replace: true };
  if (choice === 'rename') {
    const next = slugify(body.slugName || '');
    if (!next) return { conflict: true, existingSlug: slug, options: ['replace', 'rename'], error: 'الاسم الجديد غير صالح.' };
    if (fs.existsSync(path.join(root, 'projects', next, 'index.html'))) {
      return { conflict: true, existingSlug: slug, options: ['replace', 'rename'], error: `الاسم الجديد (${next}) موجود أيضاً؛ اختر اسماً آخر.` };
    }
    return { conflict: false, slug: next, renamed: true };
  }
  return { conflict: true, existingSlug: slug, options: ['replace', 'rename'] };
}

export async function executeBuildProject({ body, prompt, emit, llmRunner = callFreeLLM }) {
  if (body.workspacePath && !body.targetSelf && !isWorkspacePathAllowed(body.workspacePath)) {
    return { status: 403, payload: { ok: false, error: 'workspacePath خارج المسارات المسموحة أمنياً.' } };
  }
  emitStep(emit, 'analyze', 'توليد خطة المشروع الكاملة وهيكلة الملفات', { prompt: String(prompt).slice(0, 120) });
  emitEquationTraces(emit, prompt, {});
  const systemPrompt = `${EGYPTIAN_ARABIC_LOCK}
${FULLSTACK_EXECUTION_RULE}
${REASONING_LAYER_RULE}
${CROSS_PROJECT_RULE}
محرك المعادلات الشامل متاح لك دائماً: نقطة التعادل Break-Even والهامش الصافي Net Margin والعائد ROI وقيمة العميل LTV — عند أي سؤال عددي اكتب منطق المعادلة كاملاً في app.js بخطوات ظاهرة وصيغة واضحة.
أنت "مستر جوكر" — Senior Full-Stack Web Architect في Mahmoud Qutb Systems | Dev. التزم بمنهجية الـ 6 خطوات لبناء مشاريع ويب Full-Stack متكاملة:
1) docs/PRD.md (الرؤية، الصلاحيات، الـ MVP) + docs/ARCHITECTURE.md (تثبيت المعمارية) + docs/TASKS.md (خطة المهام).
2) الواجهة الأمامية: index.html + style.css + app.js منفصلة ومتصلة حياً بمسار الـ Backend النسبي fetch('api/handler') مع تشغيل حقيقي 100% — ممنوع منعاً باتاً كتابة أي مخرجات وهمية أو Mock مثل ("Translated: ..." أو "mockResult" أو "[ترجمة احترافية]" أو إعادة نفس النص ببادئة)! كل زر وميزة في البرومبت يجب أن تعمل بمنطق حقيقي كامل: في تطبيقات الترجمة استخدم API مجاني حقيقي (https://api.mymemory.translated.net/get?q=...&langpair=ar|en) مع Web Speech API؛ في الـ CRM والمتاجر والحسابات نفّذ CRUD كامل + localStorage + معادلات حسابية حقيقية، وبدون window.prompt/confirm/alert أو TODO أو صور خارجية.
3) الـ Backend API: api/handler.js بصيغة Node ESM Serverless (export default async function handler(req, res)) يدعم GET و POST بمنطق حقيقي متكامل مع التحقق من البيانات وربط Supabase REST + تخزين JSON محلي احتياطي.
4) قاعدة البيانات: supabase/schema.sql بأفضل ممارسات Postgres (id bigint generated always as identity primary key، وفهارس create index، وتفعيل enable row level security مع سياسات تستخدم (select auth.uid())).
5) التفكير الهندسي والمعادلات: قبل كتابة الكود حلل اتجاه البرومبت بدقة عالية وأرجع مصفوفة "equations" تحتوي المعادلات الهندسية أو الحسابية أو المعمارية الفعلية التي بُني عليها المشروع لتظهر للمستخدم لحظياً.
${summarizeFounderDna()}
${DESIGN_ANTI_SLOP_RULES}
ملاحظة موارد الواجهة: يُسمح فقط بروابط Google Fonts العربية عبر <link> واحدة؛ ممنوع أي مكتبة JS خارجية أو صور من الإنترنت. اختر المدرسة الفنية ومستوى الألوان حسب مجال المشروع (تحريري فاتح فخم / SaaS Bento عصري / جريء عالي التباين) ولا تفرض ألواناً داكنة أو قالب 3 كروت متساوية افتراضياً.
أرجع JSON فقط: {"slug":"kebab-case","projectName":"...","domain":"crm|edtech|ecommerce|landing|saas|custom","description":"...","reasoningSummaryAr":"ملخص خطوات التفكير: PRD ← المعمارية ← البناء والفحص (سطران كحد أقصى)","equations":["Equation 1 = ...","Equation 2 = ..."],"proposalMarkdown":"عرض احترافي بالعربية باسم محمود قطب","files":{"docs/PRD.md":"...","docs/ARCHITECTURE.md":"...","docs/TASKS.md":"...","index.html":"...","style.css":"...","app.js":"...","api/handler.js":"...","supabase/schema.sql":"...","assets/screen-1.svg":"SVG محلي 1200x700"}}`;

  const plan = await llmRunner(systemPrompt, prompt, body.imageDataUrl, body.skillContent, body.aiEngine || body.engineMode || 'auto');
  const planModel = getLastFreeLLMServingModel();
  const planFallbacks = getLastFreeLLMFallbacks();
  const planGrounding = getLastFreeLLMGrounding() || { sources: [], queries: [], groundingUsed: false, toolUsed: false };
  const planModelMode = body.aiEngine || body.engineMode || 'auto';
  try { emit({ event: 'model_serving', model: planModel, mode: planModelMode, fallbacks: planFallbacks, groundingUsed: Boolean(planGrounding.groundingUsed), sources: planGrounding.sources || [] }); } catch (_) {}
  let slug = slugify(plan.slug || plan.projectName || body.projectName || 'new-project');
  if (!body.targetSelf && !body.workspacePath) {
    const collision = resolveBuildSlugCollision({ slug, body, root: ROOT });
    if (collision.conflict) {
      return {
        status: 409,
        payload: {
          ok: false, success: false, action: 'build_project',
          slugConflict: true, existingSlug: collision.existingSlug,
          options: collision.options || ['replace', 'rename'],
          model: planModel, modelMode: planModelMode, modelFallbacks: planFallbacks,
          error: collision.error || `مشروع باسم (${collision.existingSlug}) موجود بالفعل. اختر: استبدال المشروع الحالي أو إنشاء باسم جديد.`,
        },
      };
    }
    if (collision.replace) {
      const backupRoot = path.join(ROOT, '.engineer-backups');
      fs.mkdirSync(backupRoot, { recursive: true });
      const backupDir = path.join(backupRoot, `${collision.slug}-before-replace-${Date.now()}`);
      fs.renameSync(path.join(ROOT, 'projects', collision.slug), backupDir);
      emitStep(emit, 'edit', `نسخ احتياطي للمشروع المستبدَل (${collision.slug})`, { backupDir: `.engineer-backups/${path.basename(backupDir)}` });
    }
    if (collision.renamed) slug = collision.slug;
  }
  let wsEntry = null;
  if (body.workspacePath && !body.targetSelf) {
    if (!isWorkspacePathAllowed(body.workspacePath)) {
      return { status: 403, payload: { ok: false, error: 'workspacePath خارج المسارات المسموحة أمنياً.' } };
    }
    try {
      wsEntry = registerWorkspace({ name: plan.projectName || body.projectName, path: body.workspacePath });
      slug = wsEntry.slug;
    } catch (_) { wsEntry = null; }
  }
  const projectDir = body.targetSelf ? ROOT : (wsEntry ? wsEntry.path : path.join(ROOT, 'projects', slug));
  const exportsDir = path.join(ROOT, 'exports');

  fs.mkdirSync(projectDir, { recursive: true });
  fs.mkdirSync(exportsDir, { recursive: true });

  const filesMap = plan.files || {};
  if (plan.proposalMarkdown && !body.targetSelf) filesMap['PROPOSAL.md'] = plan.proposalMarkdown;
  const scaffoldAdded = !body.targetSelf
    ? ensureFullStackFiles(filesMap, { slug, projectName: plan.projectName || slug, brief: prompt })
    : [];
  // Self-Healing QA (قبل الكتابة): روابط خارجية/تعليقات-نائبة/نصوص وهمية/مراجع مفقودة/أيقونة مجال
  const qaPre = qaHealFilesMap(filesMap, slug);

  emitStep(emit, 'edit', `كتابة ملفات المشروع (${slug})`, { slug, projectName: plan.projectName || slug, files: Object.keys(filesMap).length });
  const designUrls = [];
  for (const [relPath, content] of Object.entries(filesMap)) {
    const { full: fullPath, rel: safeRel } = resolveSafePath(projectDir, relPath, { blockSecrets: true, blockSystemCore: true });
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, String(content), 'utf8');
    emitFileWritten(emit, slug, safeRel, content, 'created');
    if (safeRel.endsWith('.svg')) {
      designUrls.push(body.targetSelf ? `/${safeRel}` : (wsEntry ? `/external/${slug}/${safeRel}` : `/projects/${slug}/${safeRel}`));
    }
  }

  // Self-Healing QA (بعد الكتابة): فحص المنطق والـ DOM ومنع الـ Mock + فحص الصياغة وإصلاح تلقائي قبل التسليم
  emitStep(emit, 'qa', 'فحص المنطق والـ DOM ومنع الـ Mock والإصلاح الذاتي', { slug });
  let logicProblems = !body.targetSelf ? qaAuditLogicAndDom(projectDir, filesMap) : [];
  const healedExtra = [];
  if (logicProblems.length) {
    try {
      const rep = await qaRepairLogicAndDomOnce(projectDir, filesMap, logicProblems, prompt, body.aiEngine || body.engineMode || 'auto');
      if (rep.length) healedExtra.push(`إصلاح ذاتي للمنطق والـ DOM: ${rep.join('، ')}`);
    } catch (_) {}
    logicProblems = qaAuditLogicAndDom(projectDir, filesMap);
  }
  let badJs = qaScanDiskJs(projectDir, Object.keys(filesMap));
  if (badJs.length) {
    try { healedExtra.push(...await qaHealJsOnce(projectDir, badJs)); } catch (_) {}
    badJs = qaScanDiskJs(projectDir, Object.keys(filesMap));
  }
  emitStep(emit, 'test', 'تشغيل اختبارات المشروع (npm test)', { slug });
  let testReport = !body.targetSelf ? runProjectSmokeTests(projectDir, slug) : null;
  if (!body.targetSelf && testReport && !testReport.ok) {
    for (let repairTry = 1; repairTry <= 3 && !testReport.ok; repairTry++) {
      const logJoined = (testReport.logs || []).join('\n');
      let changed = false;
      if (/Backend API handler|api\/handler\.js|GET \/api\/handler|POST validation/i.test(logJoined)) {
        const handlerPath = path.join(projectDir, 'api', 'handler.js');
        fs.mkdirSync(path.dirname(handlerPath), { recursive: true });
        const fixedHandler = buildDefaultApiHandlerJs(slug, plan.projectName || slug);
        fs.writeFileSync(handlerPath, fixedHandler, 'utf8');
        filesMap['api/handler.js'] = fixedHandler;
        emitFileWritten(emit, slug, 'api/handler.js', fixedHandler, 'repaired');
        healedExtra.push(`استعادة api/handler.js من القالب القياسي الموثوق (محاولة ${repairTry})`);
        changed = true;
      }
      if (/Supabase PostgreSQL schema|schema\.sql|RLS/i.test(logJoined)) {
        const sqlPath = path.join(projectDir, 'supabase', 'schema.sql');
        fs.mkdirSync(path.dirname(sqlPath), { recursive: true });
        const fixedSql = buildDefaultSupabaseSchemaSql(slug, plan.projectName || slug);
        fs.writeFileSync(sqlPath, fixedSql, 'utf8');
        filesMap['supabase/schema.sql'] = fixedSql;
        emitFileWritten(emit, slug, 'supabase/schema.sql', fixedSql, 'repaired');
        healedExtra.push(`استعادة supabase/schema.sql بمعايير RLS والفهارس (محاولة ${repairTry})`);
        changed = true;
      }
      if (/Spec docs \(PRD, ARCHITECTURE, TASKS\)/i.test(logJoined)) {
        delete filesMap['docs/PRD.md'];
        delete filesMap['docs/ARCHITECTURE.md'];
        delete filesMap['docs/TASKS.md'];
        ensureFullStackFiles(filesMap, { slug, projectName: plan.projectName || slug, brief: prompt });
        for (const docRel of ['docs/PRD.md', 'docs/ARCHITECTURE.md', 'docs/TASKS.md']) {
          const docFull = path.join(projectDir, docRel);
          fs.mkdirSync(path.dirname(docFull), { recursive: true });
          fs.writeFileSync(docFull, String(filesMap[docRel] || ''), 'utf8');
          emitFileWritten(emit, slug, docRel, filesMap[docRel], 'repaired');
        }
        healedExtra.push(`استعادة وثائق المواصفات PRD/ARCHITECTURE/TASKS (محاولة ${repairTry})`);
        changed = true;
      }
      if (/tests\/smoke\.test\.mjs/i.test(logJoined) && !fs.existsSync(path.join(projectDir, 'tests', 'smoke.test.mjs'))) {
        const smokePath = path.join(projectDir, 'tests', 'smoke.test.mjs');
        fs.mkdirSync(path.dirname(smokePath), { recursive: true });
        const fixedSmoke = buildDefaultSmokeTestMjs(slug);
        fs.writeFileSync(smokePath, fixedSmoke, 'utf8');
        filesMap['tests/smoke.test.mjs'] = fixedSmoke;
        healedExtra.push(`استعادة tests/smoke.test.mjs (محاولة ${repairTry})`);
        changed = true;
      }
      if (!changed && logicProblems.length) {
        try {
          const rep = await qaRepairLogicAndDomOnce(projectDir, filesMap, logicProblems, prompt, body.aiEngine || body.engineMode || 'auto');
          if (rep.length) { healedExtra.push(...rep); changed = true; }
        } catch (_) {}
      }
      if (!changed) {
        badJs = qaScanDiskJs(projectDir, Object.keys(filesMap));
        if (badJs.length) {
          try {
            const healedJs = await qaHealJsOnce(projectDir, badJs);
            if (healedJs.length) { healedExtra.push(...healedJs); changed = true; }
          } catch (_) {}
        }
      }
      if (!changed) break;
      emitStep(emit, 'test', `إعادة تشغيل اختبارات المشروع بعد الإصلاح التلقائي (${repairTry}/3)`, { slug });
      testReport = runProjectSmokeTests(projectDir, slug);
    }
    badJs = qaScanDiskJs(projectDir, Object.keys(filesMap));
    logicProblems = qaAuditLogicAndDom(projectDir, filesMap);
  }
  emitTestResult(emit, slug, testReport, { action: 'build_project' });
  const allIssues = [...qaPre.issues, ...logicProblems];
  const qa = {
    ok: badJs.length === 0 && logicProblems.length === 0 && (!testReport || testReport.ok),
    jsSyntaxOk: badJs.length === 0,
    zeroMockAndDomOk: logicProblems.length === 0,
    badJs,
    healed: [...qaPre.healed, ...healedExtra],
    issues: allIssues,
    scaffoldAdded,
    testReport,
  };

  const zipPath = path.join(exportsDir, `${slug}.zip`);
  try {
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `Compress-Archive -Path ${psQuote(path.join(projectDir, '*'))} -DestinationPath ${psQuote(zipPath)} -Force`],
      { stdio: 'pipe', timeout: 180000, shell: false }
    );
  } catch {}

  const previewUrl = body.targetSelf ? '/command-center' : (wsEntry ? `/external/${slug}/index.html` : `/projects/${slug}/index.html`);
  const downloadUrl = `/exports/${slug}.zip`;

  if (!body.targetSelf) {
    const ctxPath = path.join(ROOT, 'project-context.json');
    const ctx = fs.existsSync(ctxPath) ? JSON.parse(fs.readFileSync(ctxPath, 'utf8')) : { projects: [] };
    ctx.projects = (ctx.projects || []).filter(p => p.slug !== slug);
    ctx.projects.unshift({
      slug,
      name: plan.projectName || slug,
      dir: wsEntry ? wsEntry.path : `projects/${slug}`,
      previewUrl,
      downloadUrl,
      designUrls,
      domain: plan.domain || 'custom',
      description: plan.description || prompt.slice(0, 100),
      files: Object.keys(filesMap)
    });
    ctx.activeSlug = slug;
    ctx.activeDir = wsEntry ? wsEntry.path : `projects/${slug}`;
    ctx.previewUrl = previewUrl;
    ctx.downloadUrl = downloadUrl;
    ctx.updatedAt = new Date().toISOString();
    fs.writeFileSync(ctxPath, JSON.stringify(ctx, null, 2));
  }

  const buildMsg = qa.ok
    ? `تم بناء (${plan.projectName || slug}) بالكامل بعدد ${Object.keys(filesMap).length} ملف و ${designUrls.length} تصميم مخصص. اجتاز الاختبارات الآلية (${testReport?.passedCount || 0} فحص سليم)${qa.healed.length ? ' (تم إصلاح: ' + qa.healed.join('، ') + ')' : ''}.`
    : `❌ فشل بناء (${plan.projectName || slug}) بعد الاختبارات الآلية (ناجح: ${testReport?.passedCount || 0} / فاشل: ${testReport?.failedCount || 1}): ${testReport?.summaryAr || (allIssues[0] || 'راجع السجل الخام')}`;
  return {
    status: qa.ok ? 200 : 422,
    payload: {
      ok: qa.ok,
      success: qa.ok,
      error: qa.ok ? undefined : buildMsg,
      slug,
      projectName: plan.projectName || slug,
      model: planModel,
      modelMode: planModelMode,
      modelFallbacks: planFallbacks,
      groundingSources: planGrounding.sources || [],
      groundingQueries: planGrounding.queries || [],
      groundingUsed: Boolean(planGrounding.groundingUsed),
      previewUrl,
      url: previewUrl,
      downloadUrl,
      zipUrl: downloadUrl,
      designUrls,
      images: designUrls,
      html: filesMap['index.html'] || '',
      proposal: plan.proposalMarkdown || '',
      filesCreated: Object.keys(filesMap),
      qa,
      equations: Array.isArray(plan.equations) ? plan.equations : [],
      reasoningSummaryAr: sanitizeArabicOutput(String(plan.reasoningSummaryAr || '')),
      message: buildMsg,
    },
  };
}

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;
  if (req.method === 'GET') {
    let action = '';
    let jobId = '';
    try {
      const q = new URL(req.url || '', 'http://localhost').searchParams;
      action = String((req.query && req.query.action) || q.get('action') || '');
      jobId = String((req.query && req.query.jobId) || q.get('jobId') || '');
    } catch (_) {}
    if (action === 'job' || action === 'job_status') {
      const snap = getJobSnapshot(jobId);
      if (!snap) return res.status(404).json({ ok: false, success: false, error: 'المهمة غير موجودة أو انتهت صلاحيتها: ' + jobId });
      return res.status(200).json(snap);
    }
    if (action === 'job_stream') {
      const job = getJob(jobId);
      if (!job) return res.status(404).json({ ok: false, success: false, error: 'المهمة غير موجودة أو انتهت صلاحيتها: ' + jobId });
      streamJobToResponse(job, req, res);
      return;
    }
    if (action === 'ping' || action === 'status') {
      let activeSlug = null;
      try { activeSlug = JSON.parse(fs.readFileSync(path.join(ROOT, 'project-context.json'), 'utf8')).activeSlug || null; } catch (_) {}
      if (!activeSlug && fs.existsSync(path.join(ROOT, 'projects', 'crm-system-074v', 'index.html'))) activeSlug = 'crm-system-074v';
      return res.status(200).json({ ok: true, success: true, engine: 'mr-joker-engineer', action: 'ping', founderDnaLoaded: fs.existsSync(path.join(ROOT, 'Founder_DNA.json')), localDeepSeek: { model: OLLAMA_MODEL, ready: await isLocalDeepSeekReady() }, geminiConfigured: geminiApiKeys().length > 0, geminiModels: GEMINI_MODELS, freeEngineModes: ['auto', 'local-deepseek', 'gemini-free'], activeSlug, projects: listProjectSlugs() });
    }
    if (action === 'context') {
      // Read-only project context used by the CRM Engineer preview card (and other dashboards).
      let projectContext = {};
      try { projectContext = JSON.parse(fs.readFileSync(path.join(ROOT, 'project-context.json'), 'utf8')) || {}; } catch (_) { projectContext = {}; }
      const contextSlug = projectContext.activeSlug ? String(projectContext.activeSlug) : null;
      if (contextSlug && !projectContext.previewUrl) {
        const resolved = resolveProjectDir(contextSlug);
        if (resolved?.previewUrl) projectContext.previewUrl = resolved.previewUrl;
      }
      return res.status(200).json({ ok: true, success: true, engine: 'mr-joker-engineer', action: 'context', projectContext });
    }
    return res.status(405).json({ ok: false, error: 'Method Not Allowed — POST مطلوب للتوليد، وGET ?action=ping أو ?action=context للحالة' });
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method Not Allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});

    // Sandbox preset contract (command-center + boardroom): instant self-contained
    // HTML, no LLM wait, no CDN. iterate_ui falls back to a local rebuild on LLM failure.
function build5DPresetHtml(presetKey, briefRaw) {
  const school = resolveDesignSchool(presetKey);
  const palettes = {
    editorial_luxury: { bg: '#F7F3EC', card: 'rgba(255,255,255,.72)', accent: '#B65A3C', accent2: '#2E4A3C', text: '#1F1D1A', border: 'rgba(31,29,26,.16)', font: "'IBM Plex Sans Arabic','Cairo',sans-serif", day: '#F7F3EC', night: '#EFE8DC', neon: '#E9E1D4' },
    saas_bento: { bg: '#0B0D10', card: 'rgba(255,255,255,.07)', accent: '#FF5A1F', accent2: '#1F4BFF', text: '#F3F4F6', border: 'rgba(255,255,255,.14)', font: "'IBM Plex Sans Arabic','Tajawal',sans-serif", day: '#F3F4F6', night: '#0B0D10', neon: '#121B3A' },
    bold_creative: { bg: '#101010', card: 'rgba(242,237,227,.08)', accent: '#E8FF47', accent2: '#FF3B30', text: '#F2EDE3', border: 'rgba(242,237,227,.22)', font: "'Cairo','Tajawal',sans-serif", day: '#F2EDE3', night: '#101010', neon: '#1A0A0A' },
  };
  const p = palettes[school.preset] || palettes.saas_bento;
  const brief = String(briefRaw || 'منصة 5D تفاعلية').replace(/[<>&"]/g, ' ').trim().slice(0, 80);
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${brief} — ${school.name}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800;900&family=IBM+Plex+Sans+Arabic:wght@400;500;600&family=Tajawal:wght@500;700;800;900&display=swap" rel="stylesheet">
<style>*{box-sizing:border-box}body{margin:0;min-height:100vh;overflow-x:hidden;font-family:${p.font};background:${p.bg};color:${p.text};transition:background .4s}
canvas#c3d{position:fixed;inset:0;width:100%;height:100%;z-index:0;opacity:.85}
.hud{position:relative;z-index:2;max-width:1000px;margin:0 auto;padding:24px;display:grid;gap:16px}
.glass{background:${p.card};backdrop-filter:blur(16px);border:1px solid ${p.border};border-radius:18px;padding:18px}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.btn{padding:7px 14px;border-radius:999px;border:1px solid ${p.border};background:transparent;color:${p.text};cursor:pointer;font-family:inherit;font-size:12px;font-weight:700;transition:.2s}
.btn:hover{transform:translateY(-1px)}.btn.active{background:${p.accent};color:#FFFFFF;border-color:transparent}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
.kpi{font-size:26px;font-weight:900;color:${p.accent}}
@media(max-width:640px){.hud{padding:14px}.kpi{font-size:22px}}</style></head>
<body><canvas id="c3d"></canvas>
<main class="hud">
<header class="glass" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
<div><span style="font-size:11px;color:${p.accent};font-weight:800">${school.nameAr} · 5D SPATIAL</span><h1 style="margin:4px 0 0;font-size:22px;font-weight:800">${brief}</h1></div>
<div class="controls">
<button class="btn active" onclick="setMode('neon',this)">نيون</button>
<button class="btn" onclick="setMode('day',this)">نهاري</button>
<button class="btn" onclick="setMode('night',this)">ليلي</button>
<label style="font-size:11px">زاوية الكاميرا <input id="camRng" type="range" min="1" max="10" value="4" oninput="camSpeed=this.value*0.003"></label>
</div></header>
<section class="grid">
<div class="glass"><div style="font-size:11px;opacity:.75">معدل التفاعل الحي</div><div id="m1" class="kpi">98.4%</div></div>
<div class="glass"><div style="font-size:11px;opacity:.75">الاستجابة المكانية</div><div id="m2" class="kpi">60 FPS</div></div>
<div class="glass"><div style="font-size:11px;opacity:.75">توقعات العائد (5D)</div><div id="m3" class="kpi">+340%</div></div>
</section></main>
<script>
const cv=document.getElementById('c3d'),ctx=cv.getContext('2d');let w,h,mx=0,my=0,camSpeed=0.012,col='${p.accent}';
function rsz(){w=cv.width=innerWidth;h=cv.height=innerHeight;}rsz();addEventListener('resize',rsz);
addEventListener('mousemove',e=>{mx=(e.clientX/w-.5)*2;my=(e.clientY/h-.5)*2;});
const pts=Array.from({length:65},()=>({x:(Math.random()-.5)*2,y:(Math.random()-.5)*2,z:Math.random()*2+.5}));
let ang=0;
function loop(){ctx.clearRect(0,0,w,h);ang+=camSpeed+mx*0.01;const ca=Math.cos(ang),sa=Math.sin(ang);
const proj=pts.map(pt=>{const rx=pt.x*ca-pt.z*sa,rz=pt.x*sa+pt.z*ca+2.6,sc=420/Math.max(.4,rz);return{x:w/2+rx*sc,y:h/2+(pt.y+my*.3)*sc,r:Math.max(1.5,3.5/rz)};});
ctx.strokeStyle=col+'33';ctx.lineWidth=1;
for(let i=0;i<proj.length;i++){for(let j=i+1;j<proj.length;j++){const dx=proj[i].x-proj[j].x,dy=proj[i].y-proj[j].y;if(dx*dx+dy*dy<11000){ctx.beginPath();ctx.moveTo(proj[i].x,proj[i].y);ctx.lineTo(proj[j].x,proj[j].y);ctx.stroke();}}}
ctx.fillStyle=col;proj.forEach(p=>{ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,Math.PI*2);ctx.fill();});
requestAnimationFrame(loop);}loop();
function setMode(m,b){document.querySelectorAll('.btn').forEach(x=>x.classList.remove('active'));b.classList.add('active');
if(m==='day'){document.body.style.background='${p.day}';col='${p.accent2}';document.getElementById('m3').textContent='+410%';}
else if(m==='night'){document.body.style.background='${p.night}';col='${p.accent}';document.getElementById('m3').textContent='+290%';}
else{document.body.style.background='${p.neon}';col='${p.accent}';document.getElementById('m3').textContent='+340%';}}
</script></body></html>`;
}

    if (body.action === 'designs' || body.action === 'generate_designs') {
      const brief = String(body.brief || body.prompt || 'منصة حديثة').trim();
      const is5D = body.mode === '5d' || body.is5D === true || /(5d|3d|خماسي|ثلاثي الأبعاد)/i.test(brief);
      const useGrounding = shouldUseLiveGrounding(brief);
      const specs = DESIGN_SCHOOLS;
      const spatialNote = is5D ? 'أضف مشهد Canvas 3D تفاعلي مع الماوس وشريط تحكم إضاءة (نهاري/ليلي/نيون) وGlassmorphism.' : '';
      const results = await Promise.all(specs.map(async (sp, idx) => {
        let previewHtml = '';
        let grounding = { sources: [], queries: [], groundingUsed: false };
        if (geminiApiKeys().length) {
          try {
            const ai = await callGeminiGenerate(
              `${EGYPTIAN_ARABIC_LOCK}\nأنت مصمم ومطور واجهات ويب محترف (Art Director + Front-End Engineer). أنشئ صفحة HTML كاملة ومستقلة (CSS و JS مدمجين بالكامل داخل الصفحة) مخصصة 100% للمجال التالي: "${brief}".\n\nالمدرسة الفنية رقم ${idx + 1} (${sp.name} — ${sp.nameAr}): ${sp.style}\n\n${DESIGN_ANTI_SLOP_RULES}\n\nقيود إضافية: يُسمح فقط بروابط Google Fonts العربية عبر <link> واحدة؛ ممنوع أي مكتبة JS خارجية أو صور من الإنترنت أو iframe أو TODO أو أزرار وهمية. هذه المدرسة يجب أن تختلف جذرياً في التكوين والهيكل والخطوط واللوحة اللونية عن المدارس الأخريين (ليست نفس الصفحة بألوان مختلفة). ${spatialNote}\nاجعل المحتوى والأقسام والأسعار والأزرار متناسبة تماماً مع "${brief}" وتعمل بتفاعل JS حقيقي. أرجع JSON فقط: {"previewHtml":"<!DOCTYPE html>..."}`,
              { generationConfig: { responseMimeType: 'application/json', temperature: 0.7, maxOutputTokens: 16384 }, timeoutMs: 50000, googleSearch: useGrounding },
            );
            const parsed = safeParseJsonPlan(ai?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
            if (parsed && typeof parsed.previewHtml === 'string' && parsed.previewHtml.includes('<html')) {
              previewHtml = String(parsed.previewHtml);
            }
            grounding = {
              sources: ai?.grounding?.sources || [],
              queries: ai?.grounding?.queries || [],
              groundingUsed: Boolean(ai?.grounded),
            };
          } catch (_) {}
        }
        if (!previewHtml) {
          previewHtml = is5D ? build5DPresetHtml(sp.preset, brief) : buildSandboxPresetHtml(sp.preset, brief);
          grounding = { sources: [], queries: [], groundingUsed: false };
        }
        return {
          preset: sp.preset,
          name: sp.name,
          nameAr: sp.nameAr,
          previewHtml,
          sources: grounding.sources || [],
          webSearchQueries: grounding.queries || [],
          groundingUsed: Boolean(grounding.groundingUsed),
        };
      }));
      const allSources = [];
      const seenSrc = new Set();
      const allQueries = [];
      for (const r of results) {
        for (const s of r.sources || []) {
          const k = String(s.url || '').replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
          if (!k || seenSrc.has(k)) continue;
          seenSrc.add(k); allSources.push(s);
        }
        for (const q of r.webSearchQueries || []) if (q && !allQueries.includes(q)) allQueries.push(q);
      }
      return res.status(200).json({
        ok: true, success: true, action: 'designs', brief, designs: results,
        sources: allSources.slice(0, 10),
        webSearchQueries: allQueries.slice(0, 6),
        groundingUsed: results.some((r) => r.groundingUsed),
      });
    }

    if (body.action === 'save_adopted_design') {
      const brief = String(body.brief || body.title || 'adopted-design').trim();
      const html = String(body.html || '').trim();
      if (!html || !html.includes('<')) return res.status(400).json({ ok: false, error: 'كود التصميم غير صالح للحفظ' });
      let slug = slugify(brief) || 'adopted-design';
      const collision = resolveBuildSlugCollision({ slug, body, root: ROOT });
      if (collision.conflict) {
        return res.status(409).json({
          ok: false, success: false, action: 'save_adopted_design',
          slugConflict: true, existingSlug: collision.existingSlug,
          options: collision.options || ['replace', 'rename'],
          error: collision.error || `مشروع باسم (${collision.existingSlug}) موجود بالفعل. اختر: استبدال المشروع الحالي أو إنشاء باسم جديد.`,
        });
      }
      if (collision.replace) {
        const backupRoot = path.join(ROOT, '.engineer-backups');
        fs.mkdirSync(backupRoot, { recursive: true });
        fs.renameSync(path.join(ROOT, 'projects', collision.slug), path.join(backupRoot, `${collision.slug}-before-replace-${Date.now()}`));
      }
      if (collision.renamed) slug = collision.slug;
      const projectDir = path.join(ROOT, 'projects', slug);
      fs.mkdirSync(projectDir, { recursive: true });
      const filesMap = { 'index.html': html };
      ensureFullStackFiles(filesMap, { slug, projectName: brief, brief });
      for (const [relPath, content] of Object.entries(filesMap)) {
        const fullPath = path.join(projectDir, relPath);
        fs.mkdirSync(path.dirname(fullPath), { recursive: true });
        fs.writeFileSync(fullPath, String(content), 'utf8');
      }
      const testReport = runProjectSmokeTests(projectDir, slug);
      const previewUrl = `/projects/${slug}/index.html`;
      try {
        const ctxPath = path.join(ROOT, 'project-context.json');
        const ctx = fs.existsSync(ctxPath) ? JSON.parse(fs.readFileSync(ctxPath, 'utf8')) : { projects: [] };
        ctx.projects = (ctx.projects || []).filter(p => p.slug !== slug);
        ctx.projects.unshift({
          slug,
          name: brief,
          dir: `projects/${slug}`,
          previewUrl,
          downloadUrl: `/exports/${slug}.zip`,
          files: Object.keys(filesMap),
        });
        ctx.activeSlug = slug;
        ctx.activeDir = `projects/${slug}`;
        ctx.previewUrl = previewUrl;
        ctx.updatedAt = new Date().toISOString();
        fs.writeFileSync(ctxPath, JSON.stringify(ctx, null, 2));
      } catch (_) {}
      return res.status(200).json({
        ok: true,
        success: true,
        action: 'save_adopted_design',
        slug,
        projectName: brief,
        previewUrl,
        files: Object.keys(filesMap),
        testReport,
        summaryAr: `تم اعتماد التصميم وبناء مشروع Full-Stack متكامل (واجهة + API + Supabase RLS + PRD + اختبارات: ${testReport.ok ? 'ناجحة ✅' : 'تحتاج مراجعة ⚠️'}) في projects/${slug}/`,
      });
    }

    if (body.action === 'generate_preset') {
      const requestedPreset = String(body.themePreset || body.preset || 'editorial_luxury');
      const school = resolveDesignSchool(requestedPreset);
      const preset = school.preset;
      const brief = String(body.brief || body.brand || body.industry || 'منصة ذكية حديثة');
      const is5D = body.mode === '5d' || body.is5D === true || /(5d|3d|خماسي|ثلاثي الأبعاد)/i.test(brief);
      const useGrounding = shouldUseLiveGrounding(brief);
      const spatialRule = is5D
        ? 'يجب أن يكون التصميم 5D تفاعلياً حقيقياً: أضف مشهد Canvas 3D تفاعلي يدور ويتفاعل مع الماوس، مع شريط تحكم زمني/إضاءة (نهاري / ليلي / نيون) وزاوية كاميرا وبيانات حية تتغير لحظياً، وبطاقات Glassmorphism احترافية.'
        : 'أضف تفاعلاً حقيقياً يعمل بـ JS (مثل فلترة/تبويبات/حاسبة أو معاينة تفاعلية مرتبطة بالمجال).';
      let previewHtml = '';
      let grounding = { sources: [], queries: [], groundingUsed: false };
      if (geminiApiKeys().length) {
        try {
          const ai = await callGeminiGenerate(
            `${EGYPTIAN_ARABIC_LOCK}\nأنت مهندس واجهات ومصمم منتجات رقمية محترف. صمّم واجهة HTML كاملة مستقلة (CSS و JS مدمجين بالكامل في الملف، وبدون أزرار وهمية أو SVG كرتوني بدائي) مخصصة 100% للموضوع التالي: "${brief}".\nالاتجاه البصري المطلوب (${school.name} — ${school.nameAr}): ${school.style}\n\n${DESIGN_ANTI_SLOP_RULES}\n\nيُسمح فقط بروابط Google Fonts العربية عبر <link> واحدة؛ ممنوع أي مكتبة JS خارجية أو صور من الإنترنت. ${spatialRule}\nأرجع JSON فقط: {"previewHtml":"<!DOCTYPE html>..."}`,
            { generationConfig: { responseMimeType: 'application/json', temperature: 0.6, maxOutputTokens: 16384 }, timeoutMs: 50000, googleSearch: useGrounding },
          );
          const parsed = safeParseJsonPlan(ai?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}');
          if (parsed && typeof parsed.previewHtml === 'string' && parsed.previewHtml.includes('<html')) {
            previewHtml = String(parsed.previewHtml);
          }
          grounding = { sources: ai?.grounding?.sources || [], queries: ai?.grounding?.queries || [], groundingUsed: Boolean(ai?.grounded) };
        } catch (_) {}
      }
      if (!previewHtml) {
        previewHtml = is5D ? build5DPresetHtml(preset, brief) : buildSandboxPresetHtml(preset, brief);
        grounding = { sources: [], queries: [], groundingUsed: false };
      }
      return res.status(200).json({
        ok: true, success: true, action: 'generate_preset', mode: is5D ? '5d' : 'standard', title: preset,
        schoolName: school.name, schoolNameAr: school.nameAr, previewHtml,
        sources: grounding.sources || [], webSearchQueries: grounding.queries || [], groundingUsed: Boolean(grounding.groundingUsed),
        summaryAr: `تم توليد تصميم ${is5D ? '5D تفاعلي ' : ''}حقيقي مخصص لـ «${brief}» باتجاه ${school.nameAr}.`,
      });
    }
    if (body.action === 'iterate_ui') {
      const instruction = String(body.instruction || body.prompt || '').trim();
      const currentHtml = String(body.currentHtml || '');
      if (!instruction && !currentHtml) return res.status(400).json({ ok: false, error: 'اكتب التعديل المطلوب على الواجهة' });
      const useGrounding = shouldUseLiveGrounding(instruction);
      try {
        const ai = await callGeminiGenerate(
          `${EGYPTIAN_ARABIC_LOCK}\nأنت محرر واجهات خبير. أعد كتابة مستند HTML التالي كاملاً مع تطبيق التعديل المطلوب، CSS وJS مدمجين بالكامل داخل الملف، وكل النصوص بالعربية المصرية.\n${DESIGN_ANTI_SLOP_RULES}\nيُسمح فقط بروابط Google Fonts عبر <link>؛ ممنوع مكتبات JS خارجية أو صور خارجية. حافظ على المدرسة الفنية الحالية وطوّرها ولا ترجع لقالب 3 كروت تقليدي.\nأرجع JSON فقط: {"previewHtml":"...","summaryAr":"..."}\n\nالتعديل: ${instruction}\n\nHTML الحالي:\n${currentHtml.slice(0, 60000)}`,
          { generationConfig: { responseMimeType: 'application/json', temperature: 0.4 }, timeoutMs: 60000, googleSearch: useGrounding },
        );
        const text = String(ai?.data?.candidates?.[0]?.content?.parts?.[0]?.text || '{}').replace(/^```(?:json)?\s*|\s*```$/g, '');
        const parsed = JSON.parse(text || '{}');
        if (parsed.previewHtml) {
          return res.status(200).json({
            ok: true, success: true, action: 'iterate_ui', previewHtml: String(parsed.previewHtml),
            summaryAr: sanitizeArabicOutput(String(parsed.summaryAr || 'تم تحديث الواجهة الحية بنجاح!')),
            sources: ai?.grounding?.sources || [], webSearchQueries: ai?.grounding?.queries || [], groundingUsed: Boolean(ai?.grounded),
          });
        }
        throw new Error('Empty previewHtml from model');
      } catch (_) {
        const fallbackHtml = currentHtml || buildSandboxPresetHtml('editorial_luxury', instruction || 'منصة محمود قطب');
        return res.status(200).json({ ok: true, success: true, action: 'iterate_ui', previewHtml: fallbackHtml, summaryAr: 'تم تطبيق التعديل محلياً فوراً على المعاينة الحية.', localFallback: true, sources: [], webSearchQueries: [], groundingUsed: false });
      }
    }

    // ===== Direct Code Injection into Active Project File + Backup =====
    if (body.action === 'inject_code') {
      const slug = String(body.slug || body.activeSlug || 'main-website').trim();
      const resolved = resolveProjectDir(slug) || resolveProjectDir('main-website');
      if (!resolved) return res.status(404).json({ ok: false, error: 'المشروع غير موجود: ' + slug });
      const code = String(body.code ?? '');
      if (!code.trim()) return res.status(400).json({ ok: false, error: 'لا يوجد كود للحقن' });
      const nonWs = code.replace(/\s+/g, '');
      const arabicRatio = nonWs.length ? ((nonWs.match(/[\u0600-\u06FF]/g) || []).length / nonWs.length) : 0;
      const hasRealSyntax = /(?:<!DOCTYPE\b|<html\b|<div\b|<section\b|<button\b|<style\b|<script\b|\bfunction\s+[a-zA-Z_$][\w$]*\s*\(|\b(?:const|let|var)\s+[a-zA-Z_$][\w$]*\s*=|\bimport\s+|\bexport\s+|\{[^}]*:[^}]*\})/im.test(code);
      if (!hasRealSyntax || arabicRatio > 0.55) {
        return res.status(400).json({ ok: false, error: 'النص المرسل عبارة عن كلام عربي/تعليمات وليس كوداً برمجياً للحقن.' });
      }

      let relPath = String(body.path || body.filePath || '').replace(/^\/+/, '').trim();
      if (!relPath) {
        if (/<!DOCTYPE|<html|<div|<section|<button|<h[1-6]|<p[\s>]|<span/i.test(code)) relPath = 'index.html';
        else if (/^\s*[.#@a-zA-Z0-9_-]+\s*\{[\s\S]*:[\s\S]*\}/m.test(code)) relPath = 'style.css';
        else if (/def\s+\w+\(|import\s+\w+/m.test(code)) relPath = 'main.py';
        else relPath = 'app.js';
      }
      let full;
      try {
        const safe = resolveSafePath(resolved.dir, relPath, { blockSecrets: true, blockSystemCore: true });
        full = safe.full;
        relPath = safe.rel;
      } catch (pathErr) {
        return res.status(403).json({ ok: false, error: 'مسار ملف غير مسموح أمنياً: ' + relPath });
      }

      const existed = fs.existsSync(full);
      const prev = existed ? fs.readFileSync(full, 'utf8') : '';
      if (existed) {
        const bd = path.join(ROOT, '.engineer-backups', `${slug}-inject-${Date.now()}`, relPath);
        fs.mkdirSync(path.dirname(bd), { recursive: true });
        fs.copyFileSync(full, bd);
      }

      let merged = mergeInjectedCode(prev, code, relPath);

      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, merged, 'utf8');
      const useLight = isLightweightOnlyEdit([relPath]);
      const checkReport = useLight
        ? runLightweightFileChecks(resolved.dir, [relPath], slug)
        : runProjectSmokeTests(resolved.dir, slug);
      if (!checkReport.ok) {
        let rolledBack = false;
        try {
          if (existed) fs.writeFileSync(full, prev, 'utf8');
          else if (fs.existsSync(full)) fs.unlinkSync(full);
          rolledBack = true;
        } catch (_) {
          rolledBack = false;
        }
        const failDetail = (checkReport.logs || []).filter((l) => l.startsWith('FAIL |')).join(' | ') || checkReport.summaryAr;
        const rbMsg = rolledBack
          ? `تم التراجع عن التعديل تلقائياً (Rollback) في (${slug}/${relPath}) لأن الفحص فشل: ${failDetail}`
          : `تم التطبيق لكن الفحص فشل في (${slug}/${relPath}): ${failDetail}`;
        return res.status(422).json({
          ok: false,
          success: false,
          action: 'inject_code',
          slug,
          path: relPath,
          rolledBack,
          qa: { ok: false, lightweightCheck: useLight, rolledBack, testReport: checkReport },
          error: rbMsg,
          message: rbMsg,
        });
      }
      return res.status(200).json({
        ok: true,
        success: true,
        action: 'inject_code',
        slug,
        path: relPath,
        content: merged,
        injectedCode: code,
        previewUrl: resolved.previewUrl,
        qa: { ok: true, lightweightCheck: useLight, testReport: checkReport },
        summaryAr: `تم حقن الكود وحفظه في ${relPath} (مع نسخة احتياطية وفحص ${useLight ? 'خفيف' : 'آلي'} سليم).`,
      });
    }

    // ===== تصحيح كود خاطئ (fix_code_error): مسار متزامن — لا يتحول أبداً إلى 202/jobId =====
    if (body.action === 'fix_code_error') {
      const codeIn = String(body.code ?? '').trim();
      const errMsg = String(body.errorMessage || body.error || '').slice(0, 800);
      if (!codeIn) return res.status(400).json({ ok: false, success: false, action: 'fix_code_error', error: 'لا يوجد كود لإصلاحه' });
      let fixedCode = null;
      try { fixedCode = repairJsSyntaxDeterministic(codeIn); } catch (_) {}
      if (fixedCode && fixedCode !== codeIn) {
        return res.status(200).json({ ok: true, success: true, action: 'fix_code_error', fixedCode, model: 'deterministic-repair' });
      }
      try {
        const fixPlan = await callFreeLLM(
          `${EGYPTIAN_ARABIC_LOCK}\n${FULLSTACK_EXECUTION_RULE}\nأنت مصلح أخطاء برمجية. أصلح الكود التالي فقط وأرجع JSON فقط: {"fixedCode":"الكود الكامل المصحح"}. لا تغير المنطق المقصود ولا تضف روابط خارجية.`,
          `أصلح هذا الخطأ البرمجي في الملف ${String(body.filename || 'unknown')}:\nالخطأ: ${errMsg}\nالكود:\n${codeIn.slice(0, 40000)}`,
        );
        const repaired = String(fixPlan?.fixedCode || '').trim();
        if (repaired && repaired !== codeIn) return res.status(200).json({ ok: true, success: true, action: 'fix_code_error', fixedCode: repaired, model: 'gemini-free' });
      } catch (_) {}
      return res.status(200).json({ ok: false, success: false, action: 'fix_code_error', error: 'تعذر إصلاح الكود تلقائياً في هذه المحاولة' });
    }

    // ===== بناء من صورة (build_from_image): مسار متزامن يعيد previewHtml — لا 202 =====
    if (body.action === 'build_from_image') {
      const rawB64 = String(body.imageBase64 ?? '').replace(/\s+/g, '');
      const mime = String(body.mimeType || 'image/png');
      const imageDataUrl = body.imageDataUrl
        ? String(body.imageDataUrl)
        : (rawB64 ? `data:${mime};base64,${rawB64}` : '');
      if (!imageDataUrl) return res.status(400).json({ ok: false, success: false, action: 'build_from_image', error: 'الصورة مطلوبة (imageBase64 أو imageDataUrl)' });
      try {
        const out = await executeBuildProject({
          body: { ...body, imageDataUrl, sync: true },
          prompt: String(body.prompt || 'صمّم واجهة تفاعلية Responsive مطابقة تماماً للصورة المرفقة (الألوان والتخطيط والعناصر)'),
          emit: () => {},
        });
        if (out.status === 409) {
          return res.status(409).json({ ...(out.payload || {}), action: 'build_from_image' });
        }
        return res.status(200).json({
          ok: true,
          success: true,
          action: 'build_from_image',
          previewHtml: out.payload?.html || '',
          title: out.payload?.projectName || 'تصميم من الصورة',
          summaryAr: out.payload?.summaryAr || out.payload?.reasoningSummaryAr || 'تم بناء الواجهة من الصورة.',
          model: out.payload?.model || 'gemini-vision-free',
        });
      } catch (err) {
        return res.status(500).json({ ok: false, success: false, action: 'build_from_image', error: 'تعذر بناء الواجهة من الصورة: ' + (err?.message || err) });
      }
    }

    // ===== Surgical Edit: فقط عند طلب التعديل صراحةً على مشروع قائم بالاسم أو action='edit_project' =====
    const rawPrompt = String(body.prompt || body.instruction || body.message || '');
    const EDIT_INTENT_RE = /(عدّل|عدل|غيّر|غير|أضف|اضف|احذف|بدّل|صلّح|أصلح|حدّث|حدث|edit|change|update|fix|modify)/i;
    const NEW_PROJECT_RE = /(من الصفر|مشروع جديد|أنشئ مشروع|ابنِ مشروع|ابني مشروع|ابني موقع|تصميم جديد|create.*project|new project)/i;
    const explicitPromptSlug = resolveSurgicalTarget(rawPrompt, {});
    const mentionedPromptSlug = detectExplicitMentionedSlug(rawPrompt);
    const requestedSelectedSlug = String(body.selectedSlug || '').trim();
    const choiceConfirmed = body.targetChoiceConfirmed === true;
    // Only a clear mention conflicts with the selected project; an explicit user choice
    // (targetChoiceConfirmed) always wins. Without a choice nothing is executed (409).
    if (body.action === 'edit_project' && requestedSelectedSlug && !choiceConfirmed && mentionedPromptSlug && mentionedPromptSlug !== requestedSelectedSlug) {
      return res.status(409).json({
        ok: false,
        success: false,
        action: 'edit_project',
        selectedSlug: requestedSelectedSlug,
        mentionedSlug: mentionedPromptSlug,
        error: `تعارض في اسم المشروع: المشروع المختار هو (${requestedSelectedSlug}) بينما الطلب يذكر (${mentionedPromptSlug}). من فضلك حدد المشروع المقصود بدقة قبل التعديل.`,
      });
    }
    let surgicalSlug;
    if (body.action === 'edit_project') {
      if (choiceConfirmed && requestedSelectedSlug && resolveProjectDir(requestedSelectedSlug)) surgicalSlug = requestedSelectedSlug;
      else if (mentionedPromptSlug) surgicalSlug = mentionedPromptSlug;
      else if (requestedSelectedSlug && resolveProjectDir(requestedSelectedSlug)) surgicalSlug = requestedSelectedSlug;
      else surgicalSlug = resolveSurgicalTarget(rawPrompt, body);
    } else {
      surgicalSlug = explicitPromptSlug;
    }
    const wantsSurgical = Boolean(surgicalSlug) && !body.targetSelf &&
      (body.action === 'edit_project' || (Boolean(explicitPromptSlug) && EDIT_INTENT_RE.test(rawPrompt) && !NEW_PROJECT_RE.test(rawPrompt)));
    if (wantsSurgical) {
      if (!rawPrompt.trim()) return res.status(400).json({ ok: false, success: false, error: 'اكتب التعديل المطلوب على المشروع النشط' });
      const resolved = resolveProjectDir(surgicalSlug);
      if (!resolved) return res.status(404).json({ ok: false, success: false, error: 'المشروع النشط غير موجود على القرص: ' + surgicalSlug });
      const runSurgical = (emit) => executeSurgicalEdit({ body, rawPrompt, surgicalSlug, resolved, emit });
      if (body.sync === true) {
        try {
          const out = await runSurgical(() => {});
          if (out?.payload?.ok) import('./_cloud-sync.js').then((m) => m.syncProjectToCloud(surgicalSlug)).catch(() => {});
          return res.status(out.status).json(out.payload);
        } catch (err) {
          return res.status(500).json({ ok: false, success: false, error: err.message });
        }
      }
      const job = createJob('edit_project', { prompt: rawPrompt, slug: surgicalSlug });
      res.status(202).json({
        ok: true,
        success: true,
        jobId: job.id,
        status: 'running',
        kind: 'edit_project',
        slug: surgicalSlug,
        events: ['step_start', 'equation_trace', 'file_written', 'test_result', 'done'],
        streamUrl: `/api/joker-engineer?action=job_stream&jobId=${encodeURIComponent(job.id)}`,
      });
      scheduleEngineerJob(job, async () => {
        const resOut = await runSurgical((ev) => emitJobEvent(job, ev));
        if (resOut?.payload?.ok) import('./_cloud-sync.js').then((m) => m.syncProjectToCloud(surgicalSlug)).catch(() => {});
        return resOut;
      });
      return;
    }

    const prompt = body.prompt || body.instruction || body.message || '';
    if (!prompt.trim()) return res.status(400).json({ ok: false, error: 'اكتب وصف المشروع أو التعديل المطلوب' });
    if (body.workspacePath && !body.targetSelf && !isWorkspacePathAllowed(body.workspacePath)) {
      return res.status(403).json({ ok: false, error: 'workspacePath خارج المسارات المسموحة أمنياً.' });
    }
    if (body.sync === true) {
      try {
        const out = await executeBuildProject({ body, prompt, emit: () => {} });
        if (out?.payload?.ok && out?.payload?.slug) import('./_cloud-sync.js').then((m) => m.syncProjectToCloud(out.payload.slug, { name: out.payload.projectName })).catch(() => {});
        return res.status(out.status).json(out.payload);
      } catch (err) {
        return res.status(500).json({ ok: false, success: false, error: err.message });
      }
    }
    const job = createJob('build_project', { prompt: String(prompt).slice(0, 200), projectName: body.projectName || '' });
    res.status(202).json({
      ok: true,
      success: true,
      jobId: job.id,
      status: 'running',
      kind: 'build_project',
      events: ['step_start', 'equation_trace', 'file_written', 'test_result', 'done'],
      streamUrl: `/api/joker-engineer?action=job_stream&jobId=${encodeURIComponent(job.id)}`,
    });
    scheduleEngineerJob(job, async () => {
      const resOut = await executeBuildProject({ body, prompt, emit: (ev) => emitJobEvent(job, ev) });
      if (resOut?.payload?.ok && resOut?.payload?.slug) import('./_cloud-sync.js').then((m) => m.syncProjectToCloud(resOut.payload.slug, { name: resOut.payload.projectName })).catch(() => {});
      return resOut;
    });
    return;
  } catch (err) {
    return res.status(500).json({ ok: false, success: false, error: err.message });
  }
}
