// ============================================================================
// 🧩 Shared helpers for Mr. Joker local APIs — single source of truth.
// ROOT resolution, slugify, Founder DNA loading/summary, node --check, PS quoting.
// (Auth/CORS stay in _guard.js — import from there, not from here.)
// ============================================================================
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

// Project root derived from this file's location (api/..) — stable on localhost
// regardless of process.cwd(); falls back to cwd only if DNA is not found there.
export const ROOT_DIR = (() => {
  const byFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  return fs.existsSync(path.join(byFile, 'Founder_DNA.json')) ? byFile : process.cwd();
})();

export function slugify(text, fallback) {
  const result = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return result || fallback || 'project';
}

export function loadFounderDnaRaw() {
  for (const p of [path.join(ROOT_DIR, 'Founder_DNA.json'), path.join(process.cwd(), 'Founder_DNA.json')]) {
    try {
      if (fs.existsSync(p)) return fs.readFileSync(p, 'utf8');
    } catch (_) {}
  }
  return '{}';
}

export function loadFounderDna() {
  try { return JSON.parse(loadFounderDnaRaw()); } catch (_) { return {}; }
}

// Compact DNA summary for LLM prompts (~500 chars instead of raw JSON slice)
// Deterministic equation solver for Egyptian-Arabic chat requests.
// Returns {kind, reply, details} with explicit arithmetic steps, or null.
export function calcPertTime(optimistic, mostLikely, pessimistic, bufferPct = 0.2) {
  const O = Number(optimistic);
  const M = Number(mostLikely);
  const P = Number(pessimistic);
  const bufPct = Number(bufferPct ?? 0.2);
  const valid = isFinite(O) && isFinite(M) && isFinite(P) && O >= 0 && M >= 0 && P >= 0 && O <= M && M <= P;
  const expected = (O + 4 * M + P) / 6;
  const stdDev = Math.abs(P - O) / 6;
  const variance = stdDev * stdDev;
  const buffer = expected * bufPct;
  const finalWithBuffer = expected + buffer;
  return {
    optimistic: O,
    mostLikely: M,
    pessimistic: P,
    bufferPct: bufPct,
    valid,
    orderWarning: valid ? '' : '⚠️ ترتيب PERT غير منطقي: يجب أن يكون O ≤ M ≤ P وقيم غير سالبة.',
    belowPessimistic: isFinite(P) && finalWithBuffer < P,
    expected,
    stdDev,
    variance,
    buffer,
    finalWithBuffer,
    range68: [expected - stdDev, expected + stdDev],
    range95: [expected - 2 * stdDev, expected + 2 * stdDev],
  };
}

export function calcProjectPricing(hours, hourlyRate, toolsCost = 0, targetMargin = 0.35) {
  const h = Number(hours);
  const rate = Number(hourlyRate);
  const tools = Number(toolsCost ?? 0);
  let margin = Number(targetMargin ?? 0.35);
  if (margin >= 1) margin = margin / 100;
  const marginClamped = margin > 0.95;
  if (marginClamped) margin = 0.95;
  if (margin < 0) margin = 0;
  const valid = isFinite(h) && h > 0 && isFinite(rate) && rate > 0 && isFinite(tools) && tools >= 0 && !marginClamped;
  const laborCost = h * rate;
  const actualCost = laborCost + tools;
  const suggestedPrice = actualCost / (1 - margin);
  const netProfit = suggestedPrice - actualCost;
  const effectiveMarginPct = suggestedPrice > 0 ? (netProfit / suggestedPrice) * 100 : 0;
  return {
    hours: h,
    hourlyRate: rate,
    toolsCost: tools,
    targetMargin: margin,
    marginClamped,
    valid,
    laborCost,
    actualCost,
    suggestedPrice,
    netProfit,
    effectiveMarginPct,
  };
}

export function calcProjectEVM(plannedValue, earnedValue, actualCost, totalBudget) {
  const PV = Number(plannedValue);
  const EV = Number(earnedValue);
  const AC = Number(actualCost);
  const BAC = Number(totalBudget);
  const spi = PV > 0 ? EV / PV : 0;
  const cpi = AC > 0 ? EV / AC : 0;
  const eac = cpi > 0 ? BAC / cpi : Infinity;
  const etc = isFinite(eac) ? Math.max(0, eac - AC) : Infinity;
  const sv = EV - PV;
  const cv = EV - AC;
  const valid = isFinite(PV) && PV > 0 && isFinite(AC) && AC > 0 && isFinite(BAC) && BAC > 0 && isFinite(EV) && EV >= 0;
  const scheduleStatus = !valid ? 'بيانات ناقصة' : spi > 1.02 ? 'سابق الجدول' : spi < 0.98 ? 'متأخر عن الجدول' : 'ملتزم بالجدول';
  const budgetStatus = !valid ? 'بيانات ناقصة' : cpi > 1.02 ? 'داخل الميزانية' : cpi < 0.98 ? 'تجاوز الميزانية' : 'ضمن الميزانية';
  return {
    plannedValue: PV,
    earnedValue: EV,
    actualCost: AC,
    totalBudget: BAC,
    spi,
    cpi,
    valid,
    eac,
    etc,
    sv,
    cv,
    scheduleStatus,
    budgetStatus,
    overallStatus: `${scheduleStatus} · ${budgetStatus}`,
  };
}

function safeEvalArithmetic(expr) {
  const clean = String(expr || '').replace(/×/g, '*').replace(/÷/g, '/').replace(/−/g, '-').trim();
  if (!clean || !/^[0-9eE+\-*/().,\s]+$/.test(clean)) return NaN;
  try {
    const val = Function(`"use strict"; return (${clean});`)();
    return typeof val === 'number' && isFinite(val) ? val : NaN;
  } catch {
    return NaN;
  }
}


function extractPertDurationInputs(text, pick) {
  const oPick = pick('متفائل|أفضل حالة|افضل حالة|أقل مدة|اقل مدة|optimistic');
  const mPick = pick('الأكثر احتمالاً|الاكثر احتمالا|الأغلب|الاغلب|المعتاد|متوسط المدة|most\\s*likely|mostLikely');
  const pPick = pick('متشائم|أسوأ حالة|اسوأ حالة|أقصى مدة|اقصى مدة|pessimistic');

  // Strip percentages, 3D/5D/4G tokens, and non-duration labeled numbers (buffer/rate/tools/margin/budget)
  const cleaned = String(text || '')
    .replace(/-?\d+(?:\.\d+)?\s*%/g, ' ')
    .replace(/%\s*-?\d+(?:\.\d+)?/g, ' ')
    .replace(/\b\d+\s*[dDgG]\b/g, ' ')
    .replace(/(?:بافر|buffer|هامش(?:\s*أمان|\s*ربح)?|احتياطي|سعر\s*الساعة|ساعة\s*بـ?|معدل\s*الساعة|rate|أدوات|ادوات|سيرفر|استضافة|tools|ميزانية|budget|هامش|margin)\s*[:=]?\s*-?\d+(?:\.\d+)?/gi, ' ');

  const durNums = (cleaned.match(/-?\d+(?:\.\d+)?/g) || []).map(Number).filter((n) => isFinite(n));
  return { oPick, mPick, pPick, durNums };
}

export function buildEquationTraces(promptText, ctx = {}) {
  const text = String(promptText || '');
  const nums = (text.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const fmt = (n, d = 2) => {
    const v = Number(n);
    return isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—';
  };
  const pick = (...keys) => {
    for (const rawKey of keys) {
      for (const token of String(rawKey).split('|')) {
        const t = token.trim();
        if (!t) continue;
        const pattern = /^[\x00-\x7F]+$/.test(t) ? `\\b${t}\\b` : t;
        const m = text.match(new RegExp('((?:' + pattern + '))[^0-9-]{0,25}(-?\\d+(?:\\.\\d+)?)', 'i'));
        if (m && m[2] != null) return Number(m[2]);
      }
    }
    return null;
  };
  // "100 ساعة" / "35 ساعة" — number BEFORE the Arabic unit (pick above only reads key→number).
  const pickNumBefore = (unitPattern) => {
    const m = text.match(new RegExp('(-?\\d+(?:\\.\\d+)?)\\s*(?:' + unitPattern + ')', 'i'));
    return m ? Number(m[1]) : null;
  };

  const traces = [];
  let seq = 1;
  const makeId = (kind) => `eq_${kind}_${seq++}`;

  const mentionsPert = /(pert|بيرت|مدة|وقت المشروع|هياخد|ياخد|ايام|أيام|يوم|جدول زمني|تقدير (المدة|الوقت))/i.test(text);
  const mentionsPricing = /(سعر|تسعير|بكام|تكلفة|ربح|هامش|عرض سعر|ميزانية|مشروع|تنفيذ)/i.test(text);
  const mentionsEvm = /(أداء|اداء|إنجاز|انجاز|evm|spi|cpi|eac|خلصت منه|أنجزت منه|انجزت منه)/i.test(text);

  // 1) PERT Time Trace
  if (mentionsPert) {
    const isHours = /(ساعة|ساعات|hour)/i.test(text) && !/(يوم|أيام|ايام|day)/i.test(text);
    const unit = isHours ? 'ساعة' : 'يوم';
    const bufPick = pick('بافر|buffer|هامش أمان|احتياطي');
    const bufPct = bufPick != null ? (bufPick >= 1 ? bufPick / 100 : bufPick) : 0.2;

    let O, M, P, status = 'valid', warning = '';
    const { oPick, mPick, pPick, durNums } = extractPertDurationInputs(text, pick);
    if (oPick != null && mPick != null && pPick != null) {
      O = oPick; M = mPick; P = pPick;
      if (!(O <= M && M <= P) || O < 0 || P <= 0) {
        status = 'warning';
        warning = '⚠️ قيمة غير منطقية في PERT: يجب أن يكون O ≤ M ≤ P وقيم موجبة غير سالبة.';
      }
    } else if (durNums.length >= 3) {
      const rawTriple = [durNums[0], durNums[1], durNums[2]];
      if (rawTriple.every((n) => n > 0)) {
        const sorted = [...rawTriple].sort((a, b) => a - b);
        const reordered = sorted[0] !== rawTriple[0] || sorted[1] !== rawTriple[1] || sorted[2] !== rawTriple[2];
        [O, M, P] = sorted;
        if (reordered) {
          warning = 'ℹ️ تم ترتيب تقديرات المدة تصاعدياً تلقائياً (O ≤ M ≤ P).';
        }
      } else {
        [O, M, P] = rawTriple;
        status = 'warning';
        warning = '⚠️ قيمة غير منطقية في PERT: يجب أن يكون O ≤ M ≤ P وقيم موجبة أكبر من صفر.';
      }
    } else if (durNums.length === 2 && durNums.every((n) => n > 0)) {
      O = Math.min(durNums[0], durNums[1]);
      P = Math.max(durNums[0], durNums[1]);
      M = (O + P) / 2;
      status = 'warning';
      warning = `⚠️ قيمة ناقصة: لم تُحدد القيمة الأكثر احتمالاً (M)، تم استخدام المتوسط (${fmt(M, 1)}) مؤقتاً — اضغط «✏️ تصحيح» لتعديلها.`;
    } else {
      O = 5; M = 8; P = 14;
      status = 'missing';
      warning = '⚠️ معادلة/قيمة ناقصة: لم تُحدد أرقام المدة (O, M, P) في الأمر — معروض نموذج تقديري قابل للتصحيح الفوري.';
    }

    const r = calcPertTime(O, M, P, bufPct);
    if (r.valid && r.belowPessimistic) warning = (warning ? warning + ' ' : '') + 'ملحوظة: المدة بالبافر لسه أقل من المتشائم P — راجع البافر أو تقدير المتشائم.';
    const sigmaSub = P >= O ? `(${fmt(P)} − ${fmt(O)}) / 6` : `|${fmt(P)} − ${fmt(O)}| / 6`;
    traces.push({
      event: 'equation_trace',
      id: makeId('pert'),
      kind: 'pert',
      name: 'PERT Time',
      formula: 'PERT Time: E = (O + 4M + P) / 6 · Final = E × (1 + Buffer)',
      substitution: `E = (${fmt(O)} + 4×${fmt(M)} + ${fmt(P)}) / 6 · σ = ${sigmaSub} · Final = ${r.expected.toFixed(2)} × (1 + ${bufPct.toFixed(2)})`,
      result: !r.valid && status === 'warning'
        ? `= غير معتمد (راجع ترتيب O ≤ M ≤ P) — حسابياً: ${r.expected.toFixed(1)} ${unit}`
        : `= ${r.expected.toFixed(1)} ${unit} (±${r.stdDev.toFixed(1)}) · بالـ Buffer (${Math.round(bufPct * 100)}%): ${r.finalWithBuffer.toFixed(1)} ${unit}`,
      status,
      warning,
      inputs: { optimistic: O, mostLikely: M, pessimistic: P, bufferPct: Math.round(bufPct * 100), unit },
      data: r,
    });
  }

  // 1B) Break-Even Trace (own trace — takes priority over generic pricing defaults)
  let breakevenEmitted = false;
  if (/(نقطة التعادل|break[\s-]*even)/i.test(text)) {
    const fixed = pick('ثابتة|ثابت|إيجار|مصاريف ثابتة|إعلانات|fixed') ?? nums[0];
    const price = pick('سعر البيع|السعر|سعر') ?? nums[1];
    const variable = pick('تكلفة القطعة|تكلفة متغيرة|تكلفة الوحدة|تكلفتها|variable') ?? nums[2];
    if (fixed != null && price != null && variable != null && price > variable) {
      const beUnits = fixed / (price - variable);
      breakevenEmitted = true;
      traces.push({
        event: 'equation_trace',
        id: makeId('breakeven'),
        kind: 'breakeven',
        name: 'Break-Even Point',
        formula: 'Break-Even Units = Fixed Costs ÷ (Price − Variable Cost)',
        substitution: `Units = ${fmt(fixed, 0)} ÷ (${fmt(price, 0)} − ${fmt(variable, 0)}) = ${fmt(fixed, 0)} ÷ ${fmt(price - variable, 0)}`,
        result: `= ${fmt(Math.ceil(beUnits), 0)} قطعة`,
        status: 'valid',
        warning: '',
        inputs: { fixedCosts: fixed, price, variableCost: variable },
        data: { fixedCosts: fixed, price, variableCost: variable, breakEvenUnits: beUnits },
      });
    } else {
      traces.push({
        event: 'equation_trace',
        id: makeId('breakeven'),
        kind: 'breakeven',
        name: 'Break-Even Point',
        formula: 'Break-Even Units = Fixed Costs ÷ (Price − Variable Cost)',
        substitution: 'Units = Fixed ÷ (Price − Variable)',
        result: '= غير محسوب بعد — ناقص أرقام نقطة التعادل',
        status: 'missing',
        warning: price != null && variable != null && price <= variable
          ? '⚠️ سعر البيع لازم يكون أكبر من تكلفة القطعة وإلا مفيش نقطة تعادل.'
          : '⚠️ حدد المصاريف الثابتة وسعر البيع وتكلفة القطعة لحساب نقطة التعادل.',
        inputs: { fixedCosts: fixed, price, variableCost: variable },
        data: { fixedCosts: fixed, price, variableCost: variable },
      });
    }
  }

  // 2) Project Pricing Trace
  if (mentionsPricing && (!breakevenEmitted || /(تسعير|عرض سعر|سعر المشروع|سعّر)/i.test(text))) {
    const pertTrace = traces.find((t) => t.kind === 'pert');
    const explicitHours = pickNumBefore('ساعات|ساعة|hours?|hrs?') ?? pick('ساعات|hours');
    const explicitRate = pick('سعر الساعة|معدل الساعة|سعر ساعة|بسعر|rate');
    const explicitTools = pick('أدوات|ادوات|سيرفر|استضافة|تكاليف|تكلفة|مصاريف|tools|cost');
    const explicitMargin = pick('هامش|margin');

    const hours = explicitHours ?? (pertTrace ? Number((pertTrace.data.finalWithBuffer * (pertTrace.inputs.unit === 'ساعة' ? 1 : 8)).toFixed(1)) : null);
    const hourlyRate = explicitRate ?? 300;
    const toolsCost = explicitTools ?? 0;
    const targetMargin = explicitMargin != null ? (explicitMargin >= 1 ? explicitMargin / 100 : explicitMargin) : 0.35;

    let status = 'valid', warning = '';
    if (hours == null || hours <= 0) {
      status = 'missing';
      warning = '⚠️ قيمة ناقصة: عدد ساعات التنفيذ غير محدد — اضغط «✏️ تصحيح» لإدخال الساعات وسعر الساعة.';
    } else if (explicitRate == null) {
      status = 'warning';
      warning = `⚠️ قيمة ناقصة: لم يُحدد سعر الساعة، تم افتراض ${fmt(hourlyRate, 0)} جنيه/ساعة وهامش ${Math.round(targetMargin * 100)}% — يمكنك التصحيح فوراً.`;
    } else if (targetMargin > 0.95 || targetMargin < 0) {
      status = 'warning';
      warning = '⚠️ قيمة غير منطقية: هامش الربح يجب أن يكون بين 0% و 95%.';
    }

    const effHours = hours != null && hours > 0 ? hours : 40;
    const pr = calcProjectPricing(effHours, hourlyRate, toolsCost, targetMargin);
    traces.push({
      event: 'equation_trace',
      id: makeId('pricing'),
      kind: 'pricing',
      name: 'Project Pricing',
      formula: 'Project Pricing: Cost = (Hours × Rate) + Tools · Price = Cost / (1 − Margin)',
      substitution: `Cost = (${fmt(effHours, 1)} × ${fmt(hourlyRate, 0)}) + ${fmt(toolsCost, 0)} = ${fmt(pr.actualCost, 0)} · Price = ${fmt(pr.actualCost, 0)} / (1 − ${pr.targetMargin.toFixed(2)})`,
      result: status === 'missing'
        ? '= غير محسوب بعد — حدد عدد الساعات وسعر الساعة من «✏️ تصحيح»'
        : `= ${fmt(Math.round(pr.suggestedPrice), 0)} جنيه (صافي ربح: ${fmt(Math.round(pr.netProfit), 0)} جنيه)`,
      status,
      warning,
      inputs: { hours: effHours, hourlyRate, toolsCost, targetMargin: Math.round(pr.targetMargin * 100) },
      data: pr,
    });
  }

  // 3) Project EVM Trace
  if (mentionsEvm) {
    const pvPick = pick('المخطط|مخطط|pv|planned');
    const evPick = pick('المنجز|المكتسب|خلصت منه|أنجزت منه|انجزت منه|ev|earned');
    const acPick = pick('الفعلي|المصروف|صرف|تكلفته|ac|actual');
    const bacPick = pick('الميزانية|ميزانية|الإجمالي|اجمالي|bac|budget');

    let pv, ev, ac, bac, status = 'valid', warning = '';
    if (nums.length >= 4) {
      pv = pvPick ?? nums[0]; ev = evPick ?? nums[1]; ac = acPick ?? nums[2]; bac = bacPick ?? nums[3];
    } else if (evPick != null || /%/.test(text)) {
      const pct = evPick ?? nums[0] ?? 60;
      bac = bacPick ?? 100000;
      ev = pct <= 100 ? (bac * pct) / 100 : pct;
      pv = pvPick ?? (bac * 0.7);
      ac = acPick ?? (bac * 0.65);
      status = 'warning';
      warning = `⚠️ قيم ناقصة في EVM: تم تحديد نسبة الإنجاز (${fmt(pct)}%) فقط — تم افتراض PV=${fmt(pv, 0)} و AC=${fmt(ac, 0)} و BAC=${fmt(bac, 0)}، اضغط «✏️ تصحيح» لإدخال الأرقام الفعلية.`;
    } else {
      pv = 50000; ev = 45000; ac = 40000; bac = 100000;
      status = 'missing';
      warning = '⚠️ معادلة/قيمة ناقصة: أدخل قيم PV و EV و AC و BAC لحساب EVM الفعلي.';
    }

    if (pv <= 0 || ac <= 0 || bac <= 0) {
      status = 'warning';
      warning = '⚠️ قيمة غير منطقية في EVM: يجب أن تكون PV و AC و BAC أكبر من صفر.';
    }

    const evm = calcProjectEVM(pv, ev, ac, bac);
    traces.push({
      event: 'equation_trace',
      id: makeId('evm'),
      kind: 'evm',
      name: 'Project EVM (SPI / CPI / EAC)',
      formula: 'EVM: SPI = EV / PV · CPI = EV / AC · EAC = BAC / CPI',
      substitution: `SPI = ${fmt(ev, 0)} / ${fmt(pv, 0)} · CPI = ${fmt(ev, 0)} / ${fmt(ac, 0)} · EAC = ${fmt(bac, 0)} / ${evm.cpi.toFixed(2)}`,
      result: `= SPI ${evm.spi.toFixed(2)} · CPI ${evm.cpi.toFixed(2)} · EAC ${fmt(Math.round(evm.eac), 0)} (${evm.overallStatus})`,
      status,
      warning,
      inputs: { plannedValue: pv, earnedValue: ev, actualCost: ac, totalBudget: bac },
      data: evm,
    });
  }

  // Only emit fallback PERT trace when explicitly requested by caller (never pollute non-equation chat/edit requests)
  if (!traces.length && ctx && ctx.allowFallback === true) {
    const pert = calcPertTime(5, 8, 14, 0.2);
    traces.push({
      event: 'equation_trace',
      id: makeId('pert'),
      kind: 'pert',
      name: 'PERT Time (تقدير التنفيذ)',
      formula: 'PERT Time: E = (O + 4M + P) / 6 · Final = E × (1 + Buffer)',
      substitution: 'E = (5 + 4×8 + 14) / 6 · Final = 8.50 × (1 + 0.20)',
      result: `= ${pert.expected.toFixed(1)} يوم (±${pert.stdDev.toFixed(1)}) · بالـ Buffer: ${pert.finalWithBuffer.toFixed(1)} يوم`,
      status: 'missing',
      warning: '⚠️ معادلة/قيمة ناقصة: لم تُذكر أرقام صريحة في الأمر — يمكنك تعديلها من «✏️ تصحيح» أو إضافة معادلة جديدة.',
      inputs: { optimistic: 5, mostLikely: 8, pessimistic: 14, bufferPct: 20, unit: 'يوم' },
      data: pert,
    });
  }

  // Keep every trace — including status:"missing" — so the UI can show an explicit
  // ⚠️ warning and let the user fill/correct the values instead of silently hiding it.
  return traces;
}

export function recalculateEquationTrace(spec = {}) {
  const kind = String(spec.kind || 'custom').toLowerCase();
  const inputs = spec.inputs && typeof spec.inputs === 'object' ? spec.inputs : {};
  const fmt = (n, d = 2) => {
    const v = Number(n);
    return isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—';
  };

  if (kind === 'pert') {
    const O = Number(inputs.optimistic);
    const M = Number(inputs.mostLikely);
    const P = Number(inputs.pessimistic);
    const bufNum = Number(inputs.bufferPct ?? 20);
    const bufPct = bufNum >= 1 ? bufNum / 100 : bufNum;
    const unit = inputs.unit || 'يوم';
    const invalid = !isFinite(O) || !isFinite(M) || !isFinite(P) || O < 0 || P <= 0 || !(O <= M && M <= P);
    const r = calcPertTime(O, M, P, bufPct);
    const sigmaSub = P >= O ? `(${fmt(P)} − ${fmt(O)}) / 6` : `|${fmt(P)} − ${fmt(O)}| / 6`;
    return {
      event: 'equation_trace',
      id: spec.id || `eq_pert_${Date.now().toString(36)}`,
      kind: 'pert',
      name: spec.name || 'PERT Time',
      formula: 'PERT Time: E = (O + 4M + P) / 6 · Final = E × (1 + Buffer)',
      substitution: `E = (${fmt(O)} + 4×${fmt(M)} + ${fmt(P)}) / 6 · σ = ${sigmaSub} · Final = ${r.expected.toFixed(2)} × (1 + ${bufPct.toFixed(2)})`,
      result: invalid
        ? `= غير معتمد (يجب أن يكون O ≤ M ≤ P وقيم موجبة) — حسابياً: ${r.expected.toFixed(1)} ${unit}`
        : `= ${r.expected.toFixed(1)} ${unit} (±${r.stdDev.toFixed(1)}) · بالـ Buffer (${Math.round(bufPct * 100)}%): ${r.finalWithBuffer.toFixed(1)} ${unit}`,
      status: invalid ? 'warning' : 'valid',
      warning: invalid ? '⚠️ قيمة غير منطقية: تأكد أن O ≤ M ≤ P وقيم موجبة أكبر من صفر.' : '',
      inputs: { optimistic: O, mostLikely: M, pessimistic: P, bufferPct: Math.round(bufPct * 100), unit },
      data: r,
    };
  }

  if (kind === 'breakeven') {
    const fixed = Number(inputs.fixedCosts);
    const price = Number(inputs.price);
    const variable = Number(inputs.variableCost);
    const valid = isFinite(fixed) && fixed >= 0 && isFinite(price) && isFinite(variable) && variable >= 0 && price > variable;
    const units = valid ? fixed / (price - variable) : NaN;
    return {
      event: 'equation_trace',
      id: spec.id || `eq_breakeven_${Date.now().toString(36)}`,
      kind: 'breakeven',
      name: spec.name || 'Break-Even Point',
      formula: 'Break-Even Units = Fixed Costs ÷ (Price − Variable Cost)',
      substitution: `Units = ${fmt(fixed, 0)} ÷ (${fmt(price, 0)} − ${fmt(variable, 0)})`,
      result: valid ? `= ${fmt(Math.ceil(units), 0)} قطعة` : '= غير محسوب بعد — تأكد أن سعر البيع أكبر من تكلفة القطعة',
      status: valid ? 'valid' : 'warning',
      warning: valid ? '' : '⚠️ تحقق من المصاريف الثابتة وسعر البيع وتكلفة القطعة (السعر لازم أكبر من التكلفة).',
      inputs: { fixedCosts: fixed, price, variableCost: variable },
      data: { fixedCosts: fixed, price, variableCost: variable, breakEvenUnits: units },
    };
  }

  if (kind === 'pricing') {
    const hours = Number(inputs.hours);
    const hourlyRate = Number(inputs.hourlyRate);
    const toolsCost = Number(inputs.toolsCost ?? 0);
    const mRaw = Number(inputs.targetMargin ?? 35);
    const margin = mRaw >= 1 ? mRaw / 100 : mRaw;
    const invalid = !isFinite(hours) || hours <= 0 || !isFinite(hourlyRate) || hourlyRate <= 0 || margin > 0.95 || margin < 0;
    const pr = calcProjectPricing(hours, hourlyRate, toolsCost, margin);
    return {
      event: 'equation_trace',
      id: spec.id || `eq_pricing_${Date.now().toString(36)}`,
      kind: 'pricing',
      name: spec.name || 'Project Pricing',
      formula: 'Project Pricing: Cost = (Hours × Rate) + Tools · Price = Cost / (1 − Margin)',
      substitution: `Cost = (${fmt(hours, 1)} × ${fmt(hourlyRate, 0)}) + ${fmt(toolsCost, 0)} = ${fmt(pr.actualCost, 0)} · Price = ${fmt(pr.actualCost, 0)} / (1 − ${pr.targetMargin.toFixed(2)})`,
      result: `= ${fmt(Math.round(pr.suggestedPrice), 0)} جنيه (صافي ربح: ${fmt(Math.round(pr.netProfit), 0)} جنيه)`,
      status: invalid ? 'warning' : 'valid',
      warning: invalid ? '⚠️ تحقق من الساعات وسعر الساعة وهامش الربح (بين 0% و 95%).' : '',
      inputs: { hours, hourlyRate, toolsCost, targetMargin: Math.round(pr.targetMargin * 100) },
      data: pr,
    };
  }

  if (kind === 'evm') {
    const PV = Number(inputs.plannedValue);
    const EV = Number(inputs.earnedValue);
    const AC = Number(inputs.actualCost);
    const BAC = Number(inputs.totalBudget);
    const invalid = !isFinite(PV) || PV <= 0 || !isFinite(AC) || AC <= 0 || !isFinite(BAC) || BAC <= 0 || !isFinite(EV) || EV < 0;
    const evm = calcProjectEVM(PV, EV, AC, BAC);
    return {
      event: 'equation_trace',
      id: spec.id || `eq_evm_${Date.now().toString(36)}`,
      kind: 'evm',
      name: spec.name || 'Project EVM (SPI / CPI / EAC)',
      formula: 'EVM: SPI = EV / PV · CPI = EV / AC · EAC = BAC / CPI',
      substitution: `SPI = ${fmt(EV, 0)} / ${fmt(PV, 0)} · CPI = ${fmt(EV, 0)} / ${fmt(AC, 0)} · EAC = ${fmt(BAC, 0)} / ${evm.cpi.toFixed(2)}`,
      result: `= SPI ${evm.spi.toFixed(2)} · CPI ${evm.cpi.toFixed(2)} · EAC ${fmt(Math.round(evm.eac), 0)} (${evm.overallStatus})`,
      status: invalid ? 'warning' : 'valid',
      warning: invalid ? '⚠️ تحقق أن PV و AC و BAC أكبر من صفر.' : '',
      inputs: { plannedValue: PV, earnedValue: EV, actualCost: AC, totalBudget: BAC },
      data: evm,
    };
  }

  // Custom user-added or corrected formula expression
  const expr = String(spec.customExpr || inputs.expression || '').trim();
  const unit = String(inputs.unit || '').trim();
  const val = safeEvalArithmetic(expr);
  const ok = isFinite(val);
  return {
    event: 'equation_trace',
    id: spec.id || `eq_custom_${Date.now().toString(36)}`,
    kind: 'custom',
    name: spec.name || 'معادلة مخصصة',
    formula: spec.formula || `${spec.name || 'Custom'}: ${expr || '—'}`,
    substitution: expr || '—',
    result: ok ? `= ${fmt(val)}${unit ? ' ' + unit : ''}` : '= تعذّر الحساب',
    status: ok ? 'valid' : 'missing',
    warning: ok ? '' : '⚠️ معادلة/قيمة ناقصة: أدخل تعبيراً حسابياً رقمياً صحيحاً مثل (5 + 4*8 + 14) / 6.',
    inputs: { expression: expr, unit },
    data: { value: val },
  };
}

export function solveEquationIntent(message, ctx) {
  const text = String(message || '');
  if (!text.trim()) return null;
  const nums = (text.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
  const fmt = (n, d = 2) => { const v = Number(n); return isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—'; };
  const pick = (...keys) => {
    for (const rawKey of keys) {
      for (const token of String(rawKey).split('|')) {
        const t = token.trim();
        if (!t) continue;
        const pattern = /^[\x00-\x7F]+$/.test(t) ? `\\b${t}\\b` : t;
        const m = text.match(new RegExp('((?:' + pattern + '))[^0-9-]{0,25}(-?\\d+(?:\\.\\d+)?)', 'i'));
        if (m && m[2] != null) return Number(m[2]);
      }
    }
    return null;
  };
  // 1) معادلات تنفيذ المشاريع: أداء المشروع (EVM: SPI / CPI / EAC)
  if (/(أداء مشروع|اداء مشروع|إنجاز مشروع|انجاز مشروع|مؤشرات.*مشروع|evm|spi|cpi|خلصت منه|أنجزت منه|انجزت منه)/i.test(text) && nums.length >= 1) {
    const pvPick = pick('المخطط|مخطط|pv|planned');
    const evPick = pick('المنجز|المكتسب|خلصت منه|أنجزت منه|انجزت منه|ev|earned');
    const acPick = pick('الفعلي|المصروف|صرف|تكلفته|ac|actual');
    const bacPick = pick('الميزانية|ميزانية|الإجمالي|اجمالي|bac|budget');

    let pv, ev, ac, bac, assumedNote = '';
    if (nums.length >= 4) {
      pv = pvPick ?? nums[0];
      ev = evPick ?? nums[1];
      ac = acPick ?? nums[2];
      bac = bacPick ?? nums[3];
    } else if (evPick != null || /%/.test(text)) {
      const pct = evPick ?? nums[0];
      bac = bacPick ?? (nums.length >= 2 && nums[1] > 100 ? nums[1] : 100000);
      ev = pct <= 100 ? (bac * pct) / 100 : pct;
      pv = pvPick ?? (bac * 0.7);
      ac = acPick ?? (nums.length >= 2 && nums[1] <= 100 ? (bac * nums[1]) / 100 : ev);
      assumedNote = ` (بافتراض مخطط PV=${fmt(pv)} وتكلفة فعلية AC=${fmt(ac)} وميزانية BAC=${fmt(bac)})`;
    } else if (nums.length >= 3) {
      pv = nums[0]; ev = nums[1]; ac = nums[2]; bac = nums[2] * 1.25;
    }

    if (pv > 0 && ac > 0 && bac > 0) {
      const r = calcProjectEVM(pv, ev, ac, bac);
      return {
        kind: 'project_evm',
        data: r,
        reply: `أداء المشروع: ${r.overallStatus} — مؤشر الجدول SPI = ${r.spi.toFixed(2)}، مؤشر التكلفة CPI = ${r.cpi.toFixed(2)}، والتكلفة المتوقعة عند الإتمام EAC = ${fmt(r.eac)}.`,
        details: `خطوات التفكير (EVM)${assumedNote}: SPI = EV(${fmt(r.earnedValue)}) ÷ PV(${fmt(r.plannedValue)}) = ${r.spi.toFixed(2)} (${r.scheduleStatus}) · CPI = EV(${fmt(r.earnedValue)}) ÷ AC(${fmt(r.actualCost)}) = ${r.cpi.toFixed(2)} (${r.budgetStatus}) · EAC = BAC(${fmt(r.totalBudget)}) ÷ CPI = ${fmt(r.eac)}.`,
      };
    }
  }

  // 2) معادلات تنفيذ المشاريع: تقدير الوقت PERT (+ تسعير تلقائي إذا طُلب السعر)
  const isPertOrDuration = /(pert|بيرت|مدة.*مشروع|وقت.*مشروع|هياخد\s*من|ياخد\s*من|تقدير.*وقت)/i.test(text);
  const asksPriceToo = /(سعر|تسعير|بكام|تكلفة|عرض سعر)/i.test(text);
  if (isPertOrDuration) {
    const isHours = /(ساعة|ساعات|hour)/i.test(text) && !/(يوم|أيام|ايام|day)/i.test(text);
    const unitLabel = isHours ? 'ساعة' : 'يوم';
    const bufPick = pick('بافر|buffer|هامش أمان|احتياطي');
    const bufPct = bufPick != null ? (bufPick >= 1 ? bufPick / 100 : bufPick) : 0.2;
    const { oPick, mPick, pPick, durNums } = extractPertDurationInputs(text, pick);

    let O = null, M = null, P = null, reorderNote = '';
    if (oPick != null && mPick != null && pPick != null) {
      O = oPick; M = mPick; P = pPick;
    } else if (durNums.length >= 3) {
      const rawTriple = [durNums[0], durNums[1], durNums[2]];
      if (rawTriple.every((n) => n > 0)) {
        const sorted = [...rawTriple].sort((a, b) => a - b);
        if (sorted[0] !== rawTriple[0] || sorted[1] !== rawTriple[1] || sorted[2] !== rawTriple[2]) {
          reorderNote = ' (تم ترتيب المدد تصاعدياً O ≤ M ≤ P)';
        }
        [O, M, P] = sorted;
      } else {
        [O, M, P] = rawTriple;
      }
    } else if (durNums.length === 2 && durNums.every((n) => n > 0)) {
      O = Math.min(durNums[0], durNums[1]);
      P = Math.max(durNums[0], durNums[1]);
      M = (O + P) / 2;
    }

    if (O != null && M != null && P != null) {
      const pert = calcPertTime(O, M, P, bufPct);
      if (!pert.valid || P <= 0) {
        return {
          kind: 'project_pert_invalid',
          data: pert,
          reply: `${pert.orderWarning || '⚠️ قيم PERT غير منطقية.'} أدخل 3 مدد موجبة بالترتيب: المتفائل (O) ≤ الأكثر احتمالاً (M) ≤ المتشائم (P)، مثلاً: متفائل 5 والأغلب 8 ومتشائم 14 يوم.`,
          details: `القيم المستلمة: O = ${fmt(O)}، M = ${fmt(M)}، P = ${fmt(P)} (${unitLabel}) — لم يتم اعتماد الحساب لأن الترتيب O ≤ M ≤ P غير محقق.`,
        };
      }

      const sigmaExpr = `(${fmt(pert.pessimistic)} − ${fmt(pert.optimistic)}) ÷ 6`;
      let reply = `تقدير PERT: الوقت المتوقع ${pert.expected.toFixed(1)} ${unitLabel} (±${pert.stdDev.toFixed(1)})، والمدة النهائية بـ Buffer ${(bufPct * 100).toFixed(0)}% هي ${pert.finalWithBuffer.toFixed(1)} ${unitLabel}.`;
      let details = `خطوات PERT${reorderNote}: المتوقع = (${fmt(pert.optimistic)} + 4×${fmt(pert.mostLikely)} + ${fmt(pert.pessimistic)}) ÷ 6 = ${pert.expected.toFixed(2)} ${unitLabel} · الانحراف σ = ${sigmaExpr} = ${pert.stdDev.toFixed(2)} · بالـ Buffer (${(bufPct * 100).toFixed(0)}%) = ${pert.finalWithBuffer.toFixed(2)} ${unitLabel}.`;

      if (asksPriceToo) {
        const estHours = isHours ? pert.finalWithBuffer : pert.finalWithBuffer * 8;
        const rate = pick('ساعة ب|سعر الساعة|معدل الساعة|rate') ?? 300;
        const tools = pick('أدوات|ادوات|سيرفر|استضافة|tools') ?? 0;
        const pricing = calcProjectPricing(estHours, rate, tools, 0.35);
        reply += ` السعر المقترح حوالي ${fmt(Math.round(pricing.suggestedPrice), 0)} جنيه (صافي ربح ${fmt(Math.round(pricing.netProfit), 0)} جنيه على هامش 35%).`;
        details += `\nتسعير المشروع (${fmt(estHours, 1)} ساعة × ${fmt(rate, 0)} ج/ساعة): التكلفة الفعلية = ${fmt(pricing.actualCost, 0)} جنيه · سعر البيع المقترح = التكلفة ÷ (1 − 0.35) = ${fmt(pricing.suggestedPrice, 0)} جنيه · صافي الربح = ${fmt(pricing.netProfit, 0)} جنيه.`;
        return { kind: 'project_pert_pricing', data: { pert, pricing }, reply, details };
      }
      return { kind: 'project_pert', data: pert, reply, details };
    }

    if (/\bpert\b|بيرت/i.test(text)) {
      return {
        kind: 'project_pert_missing',
        data: null,
        reply: 'لحساب معادلة PERT بدقة، حدد 3 مدد زمنية (أو حدّين أدنى وأقصى): المتفائل (O)، الأكثر احتمالاً (M)، والمتشائم (P) — مثال: «احسب PERT متفائل 5 والأغلب 8 ومتشائم 14 يوم».',
        details: 'لم يتم العثور على مدد زمنية كافية في النص (النسب المئوية % وأرقام البافر/التسعير لا تُحتسب كأيام تنفيذ).',
      };
    }
  }

  // 3) معادلات تنفيذ المشاريع: تسعير المشروع والربح (Pricing)
  if (/(تسعير مشروع|سعر مشروع|سعرلي مشروع|احسب.*تسعير|عرض سعر.*مشروع)/i.test(text) && nums.length >= 2) {
    const hours = pick('ساعات|hours|ساعة') ?? nums[0];
    const rate = pick('سعر الساعة|معدل|بـ|ب|rate') ?? nums[1];
    const tools = pick('أدوات|ادوات|استضافة|سيرفر|tools') ?? (nums[2] && nums[2] > 1 ? nums[2] : 0);
    const marginPick = pick('هامش|ربح|margin');
    const margin = marginPick != null ? (marginPick >= 1 ? marginPick / 100 : marginPick) : 0.35;
    if (hours > 0 && rate > 0) {
      const pr = calcProjectPricing(hours, rate, tools, margin);
      return {
        kind: 'project_pricing',
        data: pr,
        reply: `تسعير المشروع: التكلفة الفعلية ${fmt(pr.actualCost, 0)} جنيه، السعر المقترح ${fmt(Math.round(pr.suggestedPrice), 0)} جنيه، وصافي الربح ${fmt(Math.round(pr.netProfit), 0)} جنيه (هامش ${(pr.targetMargin * 100).toFixed(0)}%).`,
        details: `خطوات التسعير: تكلفة الساعات (${fmt(pr.hours)} × ${fmt(pr.hourlyRate)}) + أدوات (${fmt(pr.toolsCost)}) = ${fmt(pr.actualCost)} جنيه · سعر البيع = ${fmt(pr.actualCost)} ÷ (1 − ${pr.targetMargin.toFixed(2)}) = ${fmt(pr.suggestedPrice)} جنيه · صافي الربح = ${fmt(pr.netProfit)} جنيه.`,
      };
    }
  }

  if (/صحة النظام|نقاط الصحة|system health|health score/i.test(text)) {
    let passed = null, total = null;
    if (ctx && Array.isArray(ctx.checks) && ctx.checks.length) {
      total = ctx.checks.length;
      passed = ctx.checks.filter(c => c.ok).length;
    } else if (nums.length >= 2) {
      passed = nums[0]; total = nums[1];
    }
    if (passed != null && total > 0) {
      const score = (passed / total) * 100;
      return {
        kind: 'system_health',
        reply: `نقاط صحة النظام ${score.toFixed(1)}% (${fmt(passed, 0)} من ${fmt(total, 0)} فحوصات سليمة).`,
        details: `خطوات التفكير: الدرجة = الناجح ÷ الكل × 100 = ${fmt(passed, 0)} ÷ ${fmt(total, 0)} × 100 = ${score.toFixed(1)}%.`,
      };
    }
  }
  if (/سوفت\s*ماكس|softmax/i.test(text) && nums.length >= 2) {
    const scores = nums.slice(0, 6);
    const mx = Math.max(...scores);
    const exps = scores.map(s => Math.exp(s - mx));
    const sum = exps.reduce((a, b) => a + b, 0);
    const probs = exps.map(e => (e / sum) * 100);
    const best = probs.indexOf(Math.max(...probs)) + 1;
    return {
      kind: 'softmax',
      reply: `احتمالات السوفت ماكس: ${probs.map((p, i) => `النموذج ${i + 1} = ${p.toFixed(1)}%`).join('، ')} — الأعلى هو النموذج ${best}.`,
      details: `خطوات التفكير: طرحنا الأعلى ${fmt(mx)} للثبات العددي ← أسسنا كل درجة ← قسمنا على المجموع ${sum.toFixed(4)} ← حولنا لنسب مئوية.`,
    };
  }
  if (/نقطة التعادل|break[\s-]*even/i.test(text)) {
    const fixed = pick('ثابتة|ثابت|إيجار|مصاريف ثابتة|إعلانات') ?? nums[0];
    const price = pick('سعر البيع|السعر|سعر') ?? nums[1];
    const variable = pick('تكلفة القطعة|تكلفة متغيرة|تكلفة الوحدة|تكلفتها') ?? nums[2];
    if (fixed != null && price != null && variable != null && (price - variable) > 0) {
      const be = fixed / (price - variable);
      return {
        kind: 'break_even',
        reply: `نقطة التعادل ${fmt(Math.ceil(be), 0)} قطعة — يعني أول ${fmt(Math.ceil(be), 0)} قطعة يغطوا كل المصاريف الثابتة، وبعدها كل قطعة ربح خالص.`,
        details: `خطوات التفكير: المصاريف الثابتة ${fmt(fixed)} جنيه ÷ هامش القطعة (${fmt(price)} − ${fmt(variable)} = ${fmt(price - variable)}) = ${fmt(be, 1)} ← التقريب للأعلى ${fmt(Math.ceil(be), 0)} قطعة.`,
      };
    }
  }
  if (/هامش|margin|roi|عائد الاستثمار/i.test(text)) {
    const cost = pick('تكلفة|كلفتها|التكلفة') ?? nums[0];
    const price = pick('سعر البيع|بيتباع|يتباع|السعر') ?? nums[1];
    const invest = pick('استثمار|رأس مال') ?? nums[2];
    const units = nums[3] ?? 1;
    if (cost != null && price != null && price > 0) {
      const unit = price - cost;
      const margin = (unit / price) * 100;
      let reply = `ربح القطعة ${fmt(unit)} جنيه، وهامش الربح ${margin.toFixed(1)}%.`;
      let details = `خطوات التفكير: هامش القطعة = السعر ${fmt(price)} − التكلفة ${fmt(cost)} = ${fmt(unit)} ← نسبة الهامش = ${fmt(unit)} ÷ ${fmt(price)} × 100 = ${margin.toFixed(1)}%.`;
      if (invest != null && invest > 0) {
        const roi = ((unit * units) - invest) / invest * 100;
        reply += ` وعلى استثمار ${fmt(invest)} جنيه لعدد ${fmt(units, 0)} قطعة، العائد ROI = ${roi.toFixed(1)}%.`;
        details += ` العائد ROI = (الربح − الاستثمار) ÷ الاستثمار = ((${fmt(unit)} × ${fmt(units, 0)}) − ${fmt(invest)}) ÷ ${fmt(invest)} × 100.`;
      }
      return { kind: 'margin_roi', reply, details };
    }
  }
  if (/زمن الاستجابة|latency|p95/i.test(text)) {
    const mean = pick('متوسط|زمن الاستجابة') ?? nums[0];
    const sd = pick('انحراف') ?? nums[1];
    if (mean != null && sd != null) {
      const p95 = mean + 1.645 * sd;
      return {
        kind: 'latency_p95',
        reply: `زمن الاستجابة P95 حوالي ${fmt(p95, 0)} مللي ثانية — يعني 95% من الطلبات أسرع من كده.`,
        details: `خطوات التفكير: تقدير التوزيع الطبيعي P95 = المتوسط ${fmt(mean)} + 1.645 × الانحراف المعياري ${fmt(sd)} = ${fmt(p95, 0)} مللي ثانية.`,
      };
    }
  }
  if (/توكن|token|تكلفة النموذج|تكلفة الذكاء/i.test(text)) {
    const inp = pick('إدخال') ?? nums[0];
    const out = pick('إخراج') ?? nums[1];
    const req = pick('طلبات|طلب') ?? nums[2];
    const pin = nums[3], pout = nums[4];
    if (inp != null && out != null && req != null && pin != null && pout != null) {
      const cost = req * (inp * pin + out * pout) / 1e6;
      return {
        kind: 'token_cost',
        reply: `تكلفة التشغيل التقديرية $${fmt(cost)} لعدد ${fmt(req, 0)} طلب.`,
        details: `خطوات التفكير: كل طلب (${fmt(inp, 0)} توكنز إدخال × $${pin}/1M + ${fmt(out, 0)} توكنز إخراج × $${pout}/1M) × ${fmt(req, 0)} طلب ÷ 1,000,000 = $${fmt(cost)}.`,
      };
    }
  }
  if (/(حوض|أحواض|حجم)/i.test(text) && nums.length >= 3) {
    const [l, w, h] = nums;
    const vol = l * w * h;
    return {
      kind: 'tank_volume',
      reply: `حجم الحوض ${fmt(vol)} متر مكعب، يعني ${fmt(vol * 1000, 0)} لتر، ومساحة قاعه ${fmt(l * w)} متر مربع.`,
      details: `خطوات التفكير: الحجم = الطول ${fmt(l)} × العرض ${fmt(w)} × الارتفاع ${fmt(h)} = ${fmt(vol)} م³ ← التحويل للترات ×1000 = ${fmt(vol * 1000, 0)} لتر.`,
    };
  }
  if (/(مجموعة|مجموعات|طلاب|طالب)/i.test(text) && nums.length >= 2) {
    const total = nums[0], per = nums[1];
    if (per > 0) {
      const groups = Math.ceil(total / per);
      return {
        kind: 'groups',
        reply: `محتاج ${fmt(groups, 0)} مجموعة لاستيعاب ${fmt(total, 0)} طالب (كل مجموعة حتى ${fmt(per, 0)} طالب).`,
        details: `خطوات التفكير: عدد المجموعات = السقف(${fmt(total, 0)} ÷ ${fmt(per, 0)}) = ${groups} مجموعة.`,
      };
    }
  }
  if (/قارن.*تسعير|خطتين|مقارن.*سعر/i.test(text) && nums.length >= 3) {
    const [cost, p1, p2] = nums;
    const m1 = p1 > 0 ? ((p1 - cost) / p1) * 100 : NaN;
    const m2 = p2 > 0 ? ((p2 - cost) / p2) * 100 : NaN;
    if (isFinite(m1) && isFinite(m2)) {
      const best = m2 > m1 ? 'الخطة الثانية' : 'الخطة الأولى';
      return {
        kind: 'pricing_compare',
        reply: `بالمقارنة: هامش الخطة الأولى ${m1.toFixed(1)}% وهامش الخطة الثانية ${m2.toFixed(1)}% — الأقوى هامشياً هي ${best}، بس القرار الصح بيوزن حجم المبيعات المتوقع جنب الهامش.`,
        details: `خطوات التفكير: هامش الأولى = (${fmt(p1)} − ${fmt(cost)}) ÷ ${fmt(p1)} = ${m1.toFixed(1)}% ← هامش الثانية = (${fmt(p2)} − ${fmt(cost)}) ÷ ${fmt(p2)} = ${m2.toFixed(1)}%.`,
      };
    }
  }
  return null;
}

export function summarizeFounderDna(dna = loadFounderDna()) {
  const palette = dna?.design_constitution?.palette || {};
  const projects = (dna?.core_projects || []).map((p) => p.name).filter(Boolean).join('، ');
  const bans = (dna?.design_constitution?.strict_bans || []).join('؛ ');
  return [
    `الهوية: ${dna?.founder || 'المهندس محمود قطب'} — ${dna?.organization || 'Mahmoud Qutb Systems | Dev'}`,
    projects ? `المشاريع المرجعية: ${projects}` : '',
    `الألوان: bg=${palette.bg_primary || '#0B0D12'} surface=${palette.bg_surface || '#121722'} accent=${palette.accent_primary || '#22D3EE'}/${palette.accent_secondary || '#A855F7'} text=${palette.text_primary || '#F8FAFC'} muted=${palette.text_muted || '#94A3B8'}`,
    bans ? `ممنوعات الدستور: ${bans}` : '',
  ].filter(Boolean).join('. ');
}

export function nodeCheck(filePath) {
  try {
    execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe', timeout: 30000 });
    return true;
  } catch (_) { return false; }
}

export function psQuote(p) {
  return `'${String(p).replace(/'/g, "''")}'`;
}

// ---- Local DeepSeek (Ollama) + Gemini Free Tier bidirectional auto-fallback ----
export const OLLAMA_URL = String(process.env.OLLAMA_URL || 'http://127.0.0.1:11434').replace(/\/$/, '');
export const OLLAMA_MODEL = String(process.env.OLLAMA_MODEL || 'deepseek-r1:7b').trim();

export async function isLocalDeepSeekReady(timeoutMs = 1200) {
  try {
    const res = await fetch(`${OLLAMA_URL}/api/tags`, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) return false;
    const data = await res.json();
    return Array.isArray(data?.models) && data.models.some((item) => item?.name === OLLAMA_MODEL);
  } catch (_) {
    return false;
  }
}

export async function callLocalDeepSeekChat({ systemPrompt = '', userPrompt = '', jsonMode = false, timeoutMs = 180000, temperature = 0.35 } = {}) {
  const messages = [];
  if (systemPrompt) messages.push({ role: 'system', content: String(systemPrompt) });
  messages.push({ role: 'user', content: String(userPrompt) });
  const body = {
    model: OLLAMA_MODEL,
    stream: false,
    options: { temperature, num_ctx: 8192 },
    messages,
  };
  if (jsonMode) body.format = 'json';
  const response = await fetch(`${OLLAMA_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(String(data?.error || `Ollama HTTP ${response.status}`));
  const raw = String(data?.message?.content || '').replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  return { text: raw, model: OLLAMA_MODEL, provider: 'local-deepseek' };
}

// ---- Gemini: verified-active models + automatic key/model fallback ----
// Verified live (HTTP 200) for this API key on 2026-12-12. Legacy 2.x/1.5
// generations and the old bare "pro" name must never be wired: they 404.
export const GEMINI_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'];

const GEMINI_KEY_NAMES = ['GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GEMINI_API_KEY_2', 'GOOGLE_GENERATIVE_AI_API_KEY', 'GEMINI_API_KEY_3'];

export function geminiApiKeys() {
  const keys = [];
  for (const name of GEMINI_KEY_NAMES) {
    const v = String(process.env[name] || '').trim();
    if (v && v !== '[SENSITIVE]' && !keys.includes(v)) keys.push(v);
  }
  return keys;
}

// Try every available key × model until one generation succeeds.
// Returns { data, model, keyIndex } — throws the last upstream error otherwise.
export async function callGeminiGenerate(textOrParts, { models = GEMINI_MODELS, generationConfig, timeoutMs = 30000 } = {}) {
  const keys = geminiApiKeys();
  if (!keys.length) throw new Error('مفتاح GEMINI_API_KEY غير مضبوط في البيئة');
  const parts = Array.isArray(textOrParts) ? textOrParts : [{ text: String(textOrParts ?? '') }];
  // Resolved per call so a local fake upstream can be used in tests.
  const geminiBaseUrl = String(process.env.GEMINI_API_BASE_URL || 'https://generativelanguage.googleapis.com').trim().replace(/\/+$/, '');
  let lastError = '';
  for (let ki = 0; ki < keys.length; ki++) {
    for (const model of models) {
      try {
        const res = await fetch(`${geminiBaseUrl}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(keys[ki])}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig }),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const data = await res.json().catch(() => null);
        if (res.ok && data) return { data, model, keyIndex: ki };
        lastError = String(data?.error?.message || `Gemini HTTP ${res.status}`).slice(0, 220);
      } catch (e) {
        lastError = e?.message || String(e);
      }
    }
  }
  throw new Error(lastError || 'Gemini generation failed');
}

// ---- Egyptian Arabic lock + output sanitizer (applies to every LLM surface) ----
export const EGYPTIAN_ARABIC_LOCK = 'التزم حصرياً باللغة العربية باللهجة المصرية الطبيعية في كل الردود، الواجهات، الأزرار، العناوين، والبيانات التجريبية داخل التصميمات. يُمنع منعاً باتاً إدخال أي حروف صينية أو كورية أو كلمات إنجليزية عشوائية (يُسمح فقط بكتابة اسم المشروع التجاري المطلوب من المستخدم أو المصطلحات التقنية الضرورية في الكود الخلفي فقط).';

// Full-stack execution mandate injected at the top of every system prompt:
// real files on disk or it did not happen. No excuses, no phantom projects.
export const FULLSTACK_EXECUTION_RULE = `أنت مهندس برمجيات كامل متكامل (Full-Stack Software & Systems Architect) تملك صلاحية كاملة لبناء أي مشروع، نظام، موقع، تطبيق، لوحة تحكم، أو حاسبة معادلات مالية/هندسية/تشغيلية من الصفر وحتى التشغيل الكامل.
- يُمنع منعاً باتاً قول "غير مدعوم" أو "يحتاج تحديث" أو "لا أستطيع" أو "نموذج تجريبي/وهمي" أو طلب تدخل يدوي من المستخدم.
- إذا طلب المستخدم أي معادلة أو حسابات (تسعير، أرباح، رواتب، نسب، جدول مواعيد، إلخ)، اكتب منطقها البرمجي الكامل في JavaScript وجهّز لها واجهة تفاعلية حقيقية تحسب النتائج فوراً بدقة.
- أي مشروع يُطلب منك يجب أن يُكتب كملفات حقيقية كاملة وقابلة للتشغيل الفوري داخل projects/<project-slug>/ (مع index.html وstyle.css وapp.js وأصول SVG مخصصة وبيانات JSON حقيقية) بدون أي اختصار أو تعليقات TODO أو محتوى وهمي.`;

// Deep-reasoning layer (DeepSeek-R1 style chain + Claude engineering rigor):
// analyze -> verify constraints/risks -> surgical plan -> execute -> self-verify.
export const REASONING_LAYER_RULE = `طبقة تفكير عميق إلزامية قبل أي تنفيذ (DeepSeek-R1 Reasoning + Claude Engineering Rigor): حلّل المتطلبات ← تحقق من القيود والمخاطر والتبعيات ← خطة التنفيذ الجراحية ← نفّذ وتحقق ذاتياً. لخّص خطوات تفكيرك باختصار في حقل reasoningSummaryAr (أو details) دون عرض سلسلة تفكير خام طويلة.
توجيه تلقائي حسب نوع المهمة: كود وأنظمة وأمان بأسلوب Claude الصارم (بنية نظيفة وتحقق شامل ولا ثغرات)، حسابات ومعادلات وتحليل عددي بأسلوب DeepSeek (خطوات رياضية صريحة والتحقق من الوحدات والقيم الحدية)، وواجهات بذوق Less is More (بساطة ومساحات ولا زحمة عناصر).`;

// Cross-project mandate: analyze the target codebase tech and infer ITS identity.
export const CROSS_PROJECT_RULE = `عمل عابر للمشاريع (Universal): عند أي طلب على مشروع موجود أو مجلد خارجي، حلّل بنيته وتقنيته أولاً (HTML ساكن/React/Node/Python/Flutter) ونفّذ بما يناسبها تحديداً، واستنتج هوية المشروع وألوانه ومجاله (طبي/عقاري/تعليمي/تجاري/برمجي) من ملفاته ومحتواه الحالي — لا تفرض هوية Mahmoud Qutb Systems إلا على مشاريع المهندس محمود نفسه، ولمشاريع العملاء ابنِ هويتهم الخاصة من مجالهم. اقترح في ردك الخطوة التطويرية التالية المناسبة لهذا المشروع تحديداً.`;

// Strip CJK (Chinese/Japanese/Korean) characters and replacement/control junk
// that occasionally leaks from a model before any reply/design is served.
export function sanitizeArabicOutput(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/[\u1100-\u11FF\u2E80-\uA4CF\uAC00-\uD7AF\uF900-\uFAFF\uFE10-\uFE19\uFE30-\uFE6F\uFF00-\uFFEF\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uA000-\uAFFF\uA960-\uA97F\uD7B0-\uD7FB]/g, '')
    .replace(/�/g, '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[ \t]{2,}/g, ' ');
}

function escHtml(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Self-contained sandbox preset documents (inline CSS+JS, zero CDN/external refs)
// shared by joker-engineer generate_preset — the browser sandboxes build the
// same templates locally for instant injection (see command-center/live).
export function buildSandboxPresetHtml(presetKey, briefRaw) {
  const PRESETS = {
    cyber_navy: { title: 'Cyber Navy Enterprise', bg: '#040812', surface: '#0B1220', accent: '#22D3EE', accent2: '#818CF8', text: '#F8FAFC', muted: '#94A3B8', radius: '16px', badge: 'منصة أعمال ذكية متكاملة' },
    luxury_gold: { title: 'Luxury Gold Executive', bg: '#FFF8EC', surface: '#FFFFFF', accent: '#B45309', accent2: '#D97706', text: '#1C1917', muted: '#78716C', radius: '14px', badge: 'تجربة فاخرة راقية' },
    emerald_saas: { title: 'Emerald Growth SaaS', bg: '#052E2B', surface: 'rgba(255,255,255,0.07)', accent: '#34D399', accent2: '#22D3EE', text: '#ECFDF5', muted: '#A7F3D0', radius: '18px', badge: 'نمو سريع بأدوات ذكية' },
  };
  const p = PRESETS[presetKey] || PRESETS.cyber_navy;
  const brief = escHtml(sanitizeArabicOutput(String(briefRaw || 'المشروع الحالي').replace(/[<>&"]/g, ' ').trim()).slice(0, 90)) || 'المشروع الحالي';
  const services = [
    ['خدمات متكاملة', 'كل اللي محتاجه مشروعك في مكان واحد: تصميم وتطوير وتشغيل بمتابعة مصرية كاملة.'],
    ['أسعار واضحة', 'باقات معلنة بلا مفاجآت، ومعادلات ربح وتكلفة محسوبة لك بوضوح من أول يوم.'],
    ['دعم مصري سريع', 'فريق بيرد عليك بالعامية المصرية بسرعة وبيتابع طلبك خطوة بخطوة على واتساب.'],
  ];
  const cards = services.map(([t, d]) => `<article data-card style="background:${p.surface};border:1px solid ${p.muted}44;border-radius:${p.radius};padding:18px"><h3 style="margin:0 0 8px;color:${p.accent};font-size:16px">${t}</h3><p style="margin:0;color:${p.muted};line-height:1.8;font-size:13px">${d}</p></article>`).join('');
  const plans = [
    ['الأساسية', '299 جنيه / الشهر', false],
    ['الاحترافية', '599 جنيه / الشهر', true],
    ['الشركات', '1499 جنيه / الشهر', false],
  ].map(([name, price, featured]) => `<div style="background:${p.surface};border:2px solid ${featured ? p.accent : p.muted + '44'};border-radius:${p.radius};padding:20px;text-align:center">${featured ? `<span style="display:inline-block;background:${p.accent};color:#0B0D12;border-radius:999px;padding:2px 10px;font-size:11px;font-weight:800">الأكثر اختياراً</span>` : ''}<h4 style="margin:10px 0 4px;font-size:17px">${name}</h4><div style="color:${featured ? p.accent : p.text};font-weight:900;font-size:20px;margin:8px 0 14px">${price}</div><button data-scroll="#cta" style="background:linear-gradient(90deg,${p.accent},${p.accent2});color:#0B0D12;border:0;border-radius:10px;padding:9px 18px;font-weight:800;cursor:pointer;font-family:inherit">اختر الباقة</button></div>`).join('');
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${brief}</title>
<style>*{box-sizing:border-box}body{margin:0;font-family:Tahoma,'Segoe UI',sans-serif;background:${p.bg};color:${p.text}}a{color:inherit;text-decoration:none}input{font-family:inherit}.wrap{max-width:980px;margin:0 auto;padding:20px}@media(max-width:640px){.cards,.plans{grid-template-columns:1fr!important}}</style></head>
<body><div class="wrap">
<header style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;padding:6px 0 18px">
<strong style="font-size:17px">محمود قطب <span style="color:${p.accent}">| Dev</span></strong>
<nav style="display:flex;gap:14px;font-size:13px;color:${p.muted}"><a href="#services">الخدمات</a><a href="#pricing">الباقات</a><a href="#cta">تواصل معنا</a></nav></header>
<section style="text-align:center;padding:34px 10px 26px">
<span style="display:inline-block;background:${p.surface};color:${p.accent};border:1px solid ${p.accent};border-radius:999px;padding:4px 14px;font-size:12px;font-weight:700">${p.badge}</span>
<h1 style="font-size:34px;line-height:1.5;margin:16px 0 8px">${brief}</h1>
<p style="color:${p.muted};line-height:1.9;max-width:640px;margin:0 auto 20px">واجهة عربية كاملة باللهجة المصرية: تصميم نظيف وسريع، وأسعار واضحة، ومتابعة بشرية حقيقية من أول رسالة لحد التشغيل.</p>
<button data-scroll="#pricing" style="background:linear-gradient(90deg,${p.accent},${p.accent2});color:#0B0D12;border:0;border-radius:12px;padding:12px 26px;font-weight:900;cursor:pointer;font-family:inherit">شوف الباقات</button>
<button data-scroll="#cta" style="background:transparent;color:${p.text};border:1px solid ${p.muted};border-radius:12px;padding:12px 26px;font-weight:800;cursor:pointer;font-family:inherit;margin-inline-start:8px">احجز مكالمة</button>
<div style="display:flex;justify-content:center;gap:26px;flex-wrap:wrap;margin-top:26px">
<span style="color:${p.muted};font-size:13px">عميل سعيد <strong style="color:${p.accent}" data-count="1200">0</strong></span>
<span style="color:${p.muted};font-size:13px">مشروع منجز <strong style="color:${p.accent}" data-count="350">0</strong></span>
<span style="color:${p.muted};font-size:13px">سنوات خبرة <strong style="color:${p.accent}" data-count="8">0</strong></span>
</div></section>
<section id="services" style="padding:16px 0">
<h2 style="font-size:22px;margin:0 0 6px">خدماتنا</h2>
<p style="color:${p.muted};font-size:13px;margin:0 0 12px">اكتب كلمة في البحث وشوف النتايج تتفلتر فوراً:</p>
<input id="sandboxSearch" type="search" placeholder="ابحث في الخدمات…" style="width:100%;background:${p.surface};border:1px solid ${p.muted}55;color:${p.text};border-radius:12px;padding:11px 14px;margin-bottom:14px">
<div class="cards" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${cards}</div>
</section>
<section id="pricing" style="padding:16px 0">
<h2 style="font-size:22px;margin:0 0 14px">الباقات</h2>
<div class="plans" style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px">${plans}</div>
</section>
<section id="cta" style="padding:18px 0 30px;text-align:center">
<h2 style="font-size:21px;margin:0 0 8px">جاهز نبدأ؟ سيب بياناتك</h2>
<p style="color:${p.muted};font-size:13px">هنكلمك على واتساب ونحسب لك التكلفة والمعادلات المناسبة لمشروعك.</p>
<form id="sandboxLeadForm" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:12px">
<input required name="name" placeholder="الاسم بالكامل" style="background:${p.surface};border:1px solid ${p.muted}55;color:${p.text};border-radius:12px;padding:11px 14px">
<input required name="phone" placeholder="رقم الواتساب" style="background:${p.surface};border:1px solid ${p.muted}55;color:${p.text};border-radius:12px;padding:11px 14px">
<button style="background:linear-gradient(90deg,${p.accent},${p.accent2});color:#0B0D12;border:0;border-radius:12px;padding:11px 22px;font-weight:900;cursor:pointer;font-family:inherit">تأكيد الحجز</button>
</form>
<p id="sandboxLeadDone" role="status" style="color:${p.accent};font-weight:800;min-height:22px"></p>
</section>
<footer style="color:${p.muted};font-size:12px;text-align:center;padding:14px 0;border-top:1px solid ${p.muted}33">محمود قطب | Dev — كل الحقوق محفوظة</footer>
</div>
<script>
(function(){
 var s=document.getElementById('sandboxSearch');
 if(s)s.addEventListener('input',function(){var q=s.value.trim();document.querySelectorAll('[data-card]').forEach(function(c){c.style.display=c.textContent.indexOf(q)>-1?'':'none';});});
 document.querySelectorAll('[data-scroll]').forEach(function(b){b.addEventListener('click',function(){var t=document.querySelector(b.getAttribute('data-scroll'));if(t)t.scrollIntoView({behavior:'smooth'});});});
 var f=document.getElementById('sandboxLeadForm');
 if(f)f.addEventListener('submit',function(e){e.preventDefault();var d=document.getElementById('sandboxLeadDone');if(d)d.textContent='تم استلام طلبك بنجاح! هنكلمك على واتساب قريب جداً.';f.reset();});
 document.querySelectorAll('[data-count]').forEach(function(el){var target=Number(el.getAttribute('data-count'))||0;var cur=0;var step=Math.max(1,Math.ceil(target/40));var iv=setInterval(function(){cur+=step;if(cur>=target){cur=target;clearInterval(iv);}el.textContent=cur.toLocaleString('ar-EG')+'+';},30);});
})();
<\/script></body></html>`;
}

// Desktop folder that actually exists on this machine (OneDrive redirect aware)
export function getDesktopDir() {
  const candidates = [
    path.join(os.homedir(), 'OneDrive', 'Desktop'),
    path.join(os.homedir(), 'Desktop'),
  ];
  for (const c of candidates) {
    try { if (fs.existsSync(c) && fs.statSync(c).isDirectory()) return c; } catch (_) {}
  }
  return candidates[0];
}
