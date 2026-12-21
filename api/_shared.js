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
  const projects = (dna?.core_projects || []).map((p) => p.name).filter(Boolean).join('، ');
  const bans = (dna?.design_constitution?.strict_bans || []).join('؛ ');
  return [
    `الهوية: ${dna?.founder || 'المهندس محمود قطب'} — ${dna?.organization || 'Mahmoud Qutb Systems | Dev'}`,
    projects ? `المشاريع المرجعية: ${projects}` : '',
    'الألوان: لا تفرض لوحة داكنة Navy/Cyan/Purple ثابتة — اختر لوحة ألوان أصلية مدروسة تناسب مجال المشروع والمدرسة الفنية المطلوبة (Editorial فاتح دافئ / SaaS Bento عصري / Bold Creative عالي التباين) مع تباين واضح.',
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

// Automatic Live Web Grounding: ask Gemini's official google_search tool only
// when the request genuinely benefits from fresh web facts (ideas, market
// research, design trends, competitors, recent data). Plain chat stays tool-free.
export function shouldUseLiveGrounding(text) {
  const s = String(text || '').trim();
  if (!s) return false;
  return /(أفكار\s*(مشاريع|اعمال|أعمال|بيزنس|ستارتب)?|فكرة\s*مشروع|فكر[ةه]\s*مشروع|دراسة\s*سوق|بحث\s*سوق|أبحاث\s*سوق|ابحاث\s*سوق|اتجاهات?\s*(التصميم|الويب|السوق|الموضة)?|تريند(ات)?|أحدث\s*(تصميم|اتجاه|تريند|موضة|إصدار|اخبار|أخبار)|احدث\s*(تصميم|اتجاه|تريند|موضة|إصدار|اخبار|أخبار)|موضة\s*(التصميم|الويب)|منافسين|المنافسين|أسعار\s*السوق|اسعار\s*السوق|حجم\s*السوق|أخبار\s*(اليوم|الأسبوع|حديثة)?|احدث\s*اخبار|2025|2026|market\s*research|competitor|design\s*trends?|latest\s*(web|design|ui|ux|news|trends?|info)|web\s*search|google\s*search|project\s*ideas?|industry\s*trends?)/i.test(s);
}

// Pull readable web sources + queries from Gemini groundingMetadata.
export function extractGroundingMetadata(data) {
  const meta = data?.candidates?.[0]?.groundingMetadata || data?.groundingMetadata || null;
  if (!meta || typeof meta !== 'object') return { sources: [], queries: [] };
  const seen = new Set();
  const sources = [];
  const chunks = Array.isArray(meta.groundingChunks) ? meta.groundingChunks : [];
  for (const ch of chunks) {
    const web = ch?.web || ch?.retrievedContext || null;
    if (!web) continue;
    const rawUrl = String(web.uri || web.url || web.link || '').trim();
    let url = rawUrl;
    if (url.startsWith('//')) url = 'https:' + url;
    if (!/^https?:\/\//i.test(url)) continue;
    try {
      const u = new URL(url);
      if (u.hostname === 'vertexaisearch.cloud.google.com' && u.pathname === '/grounding-api-redirect') {
        // Google redirect wrapper — keep it, browser follows it safely.
      }
    } catch (_) { continue; }
    const key = url.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    let title = String(web.title || '').trim();
    if (!title) { try { title = new URL(url).hostname.replace(/^www\./, ''); } catch (_) { title = url; } }
    sources.push({ title: title.slice(0, 140), url });
    if (sources.length >= 8) break;
  }
  const queries = Array.isArray(meta.webSearchQueries)
    ? meta.webSearchQueries.map((q) => String(q || '').trim()).filter(Boolean).slice(0, 6)
    : [];
  return { sources, queries };
}

export function isGroundingUnsupportedError(status, text) {
  const s = String(text || '');
  const code = Number(status || 0);
  if (/google_search|google search|search tool|grounding|unknown name.*tool|invalid.*tool/i.test(s) && /(not supported|unsupported|unknown|invalid|not found|cannot|can't)/i.test(s)) return true;
  if ([400, 404, 422].includes(code) && /(tool|google_search|grounding|unknown name|invalid json payload|functionality not supported)/i.test(s)) return true;
  return false;
}

// Try every available key × model until one generation succeeds.
// Optional `googleSearch:true` enables Gemini's official google_search tool and
// automatically retries without the tool if a model/endpoint rejects it.
// Returns { data, model, keyIndex, grounding, grounded, toolUsed }.
export async function callGeminiGenerate(textOrParts, { models = GEMINI_MODELS, generationConfig, timeoutMs = 30000, googleSearch = false, systemInstruction = '', contents = null } = {}) {
  const keys = geminiApiKeys();
  if (!keys.length) throw new Error('مفتاح GEMINI_API_KEY غير مضبوط في البيئة');
  const parts = Array.isArray(textOrParts) ? textOrParts : [{ text: String(textOrParts ?? '') }];
  // Resolved per call so a local fake upstream can be used in tests.
  const geminiBaseUrl = String(process.env.GEMINI_API_BASE_URL || 'https://generativelanguage.googleapis.com').trim().replace(/\/+$/, '');
  const bodyContents = Array.isArray(contents) && contents.length ? contents : [{ role: 'user', parts }];
  let lastError = '';
  for (let ki = 0; ki < keys.length; ki++) {
    for (const model of models) {
      const attempt = async (withTool) => {
        const payload = { contents: bodyContents, generationConfig };
        if (systemInstruction) payload.systemInstruction = { parts: [{ text: String(systemInstruction) }] };
        if (withTool) payload.tools = [{ google_search: {} }];
        const res = await fetch(`${geminiBaseUrl}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(keys[ki])}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(timeoutMs),
        });
        const rawText = await res.text().catch(() => '');
        let data = null;
        try { data = rawText ? JSON.parse(rawText) : null; } catch (_) {}
        if (res.ok && data) {
          const grounding = extractGroundingMetadata(data);
          return { data, model, keyIndex: ki, grounding, grounded: grounding.sources.length > 0 || grounding.queries.length > 0, toolUsed: Boolean(withTool) };
        }
        const msg = String(data?.error?.message || rawText || `Gemini HTTP ${res.status}`).slice(0, 220);
        const err = new Error(msg);
        err.status = res.status;
        err.raw = rawText.slice(0, 600);
        throw err;
      };
      try {
        if (googleSearch) {
          try {
            return await attempt(true);
          } catch (e) {
            if (!isGroundingUnsupportedError(e?.status, `${e?.message || ''} ${e?.raw || ''}`)) throw e;
            // Model/endpoint doesn't support google_search — clean fallback without tool.
            return await attempt(false);
          }
        }
        return await attempt(false);
      } catch (e) {
        lastError = e?.message || String(e);
      }
    }
  }
  throw new Error(lastError || 'Gemini generation failed');
}

// Strict Anti-Slop design contract injected into every UI generation prompt.
export const DESIGN_ANTI_SLOP_RULES = `قواعد التصميم الإلزامية (Anti-Slop Rules):
- ممنوع تكرار تخطيط واحد أو قالب ثابت (مثل Hero متمركز + 3 كروت متساوية + 3 باقات) لمشاريع مختلفة؛ كل مشروع له هوية وتكوين خاص بمجاله.
- ممنوع فرض لوحة ألوان داكنة Navy/Cyan/Purple تلقائياً؛ اختر لوحة ألوان مدروسة تناسب مجال المشروع والاتجاه الفني المطلوب مع تباين واضح (WCAG AA على الأقل للنصوص).
- استخدم خطوطاً عربية احترافية من Google Fonts فقط (Cairo / Tajawal / IBM Plex Sans Arabic / Almarai) عبر وسم <link> واحد، مع أحجام Typography هرمية واضحة ومسافات مدروسة.
- تخطيطات متجاوبة حقيقية (Grid/Flex/Container Queries/Clamp) تعمل على موبايل 360px وسطح مكتب 1440px بدون تمرير أفقي أو تداخل.
- حالات تفاعل حقيقية تعمل فعلاً بـ JS: Hover/Focus، Tabs أو Accordion أو Modal، حاسبة/فلترة/بيانات حية، تحقق من النماذج ورسائل حالة — بدون أزرار وهمية أو onclick فارغ.
- يُسمح فقط بروابط Google Fonts الخارجية؛ ممنوع أي مكتبة JS خارجية أو صور من الإنترنت أو iframe خارجي. استخدم SVG مخصص نظيف وأشكال CSS بدلاً من الصور الجاهزة.
- كل المحتوى والأرقام والأسعار والأقسام مخصصة 100% للمشروع المطلوب، وبدون Lorem Ipsum أو TODO أو نصوص عامة قابلة للنسخ على أي مشروع.`;

// Three radically different art directions used when generating 3 design models.
export const DESIGN_SCHOOLS = [
  {
    preset: 'editorial_luxury',
    name: 'Editorial / Luxury Minimal',
    nameAr: 'تحريري فخم بمساحات فاتحة',
    style: 'مدرسة Editorial / Luxury Minimal فاتحة وفخمة: مساحات بيضاء واسعة، شبكة تحريرية غير متماثلة (12 عمود بامتدادات مختلفة وأرقام أقسام كبيرة وخطوط فاصلة رفيعة)، خط عربي فخم Cairo للعناوين + IBM Plex Sans Arabic للنصوص، لوحة دافئة راقية حصراً (Ivory #F7F3EC + Charcoal #1F1D1A + Terracotta #B65A3C + Forest Green #2E4A3C)، صور/أشكال SVG خطية، قائمة محتوى تحريرية تفاعلية أو Accordion وقراءة مريحة — بدون أي بطاقات 3 أعمدة متساوية.',
  },
  {
    preset: 'saas_bento',
    name: 'Modern SaaS / Bento Grid',
    nameAr: 'SaaS عصري بشبكة Bento',
    style: 'مدرسة Modern SaaS / Bento Grid بأسلوب Linear وApple وStripe: شبكة Bento غير متساوية (بطاقات بامتدادات 2x2 و1x2 و1x1 بأحجام مختلفة)، خلفية أوف-وايت/رمادي بارد #F3F4F6 أو حبر #0B0D10 مع لمسات برتقالي #FF5A1F وكوبالت #1F4BFF وتدرجات دقيقة جداً، خط IBM Plex Sans Arabic + Tajawal، أرقام وبيانات حية وعدادات متحركة، تبويبات لوحة تحكم/حاسبة تفاعلية، micro-interactions وحركات CSS ناعمة، تباين بصري قوي — بدون تكرار قالب Hero المتمركز أو 3 كروت متساوية.',
  },
  {
    preset: 'bold_creative',
    name: 'Bold Creative / High-Contrast Brand',
    nameAr: 'إبداعي جريء بتباين عالٍ',
    style: 'مدرسة Bold Creative / High-Contrast Brand: تخطيط جريء Split Hero غير تقليدي (عمودان متضادان أو شبكة مائلة)، شريط Marquee متحرك بـ CSS animation، عناصر تفاعلية غير تقليدية (تبويبات/مودال/أكورديون/مبدّل مقاسات أو حاسبة)، رسومات SVG مخصصة نظيفة وأشكال هندسية صريحة مع ظلال صلبة hard shadows، خط Tajawal العريض للعناوين + Cairo للنصوص، لوحة تباين عالٍ (أسود #101010 + كريمي #F2EDE3 + أحمر إشارة #FF3B30 + أصفر حمضي #E8FF47)، تجربة استخدام جريئة لا تشبه القوالب التقليدية.',
  },
];

export function resolveDesignSchool(presetKey) {
  const k = String(presetKey || '').trim().toLowerCase();
  const alias = { luxury_gold: 'editorial_luxury', cyber_navy: 'saas_bento', emerald_saas: 'bold_creative' }[k] || k;
  return DESIGN_SCHOOLS.find((s) => s.preset === alias) || DESIGN_SCHOOLS[0];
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

// Three radically different self-contained art directions (inline CSS+JS,
// only Google Fonts as an external stylesheet). Shared by joker-engineer
// generate_preset/designs as a high-quality local fallback.
export function buildSandboxPresetHtml(presetKey, briefRaw) {
  const school = resolveDesignSchool(presetKey);
  const brief = escHtml(sanitizeArabicOutput(String(briefRaw || 'المشروع الحالي').replace(/[<>&"]/g, ' ').trim()).slice(0, 90)) || 'المشروع الحالي';

  if (school.preset === 'editorial_luxury') {
    const rows = [
      ['٠١', 'استراتيجية وهوية', 'نحدد قصة المشروع ونبرة الصوت ونظاماً بصرياً متكاملاً يميزك عن أي منافس في مجالك.'],
      ['٠٢', 'تجربة استخدام تحريرية', 'واجهات هادئة بمساحات مدروسة وتنقل واضح، كل عنصر له سبب وجود ولا يوجد حشو بصري.'],
      ['٠٣', 'تنفيذ وتشغيل متكامل', 'كود نظيف سريع، ربط كامل بالبيانات، ومتابعة مصرية شخصية من أول اجتماع لحد الإطلاق.'],
    ].map(([n, t, d]) => `<article class="row" tabindex="0"><span class="num">${n}</span><div><h3>${t}</h3><p>${d}</p></div><span class="arrow" aria-hidden="true">←</span></article>`).join('');
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${brief} — استوديو تحريري</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;800;900&family=IBM+Plex+Sans+Arabic:wght@300;400;500;600&display=swap" rel="stylesheet">
<style>
:root{--ivory:#F7F3EC;--char:#1F1D1A;--terra:#B65A3C;--forest:#2E4A3C;--line:#D9D1C3}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--ivory);color:var(--char);font-family:'IBM Plex Sans Arabic',sans-serif;font-weight:300;line-height:1.9}
h1,h2,h3,.brand{font-family:'Cairo',sans-serif;font-weight:800}::selection{background:var(--terra);color:var(--ivory)}
.progress{position:fixed;top:0;right:0;height:2px;background:var(--terra);width:0;z-index:50;transition:width .1s linear}
.wrap{max-width:1240px;margin:auto;padding:0 28px}
header{display:flex;justify-content:space-between;align-items:center;padding:26px 0;border-bottom:1px solid var(--line)}
.brand{font-size:20px;letter-spacing:-.5px}.brand i{font-style:normal;color:var(--terra)}
nav{display:flex;gap:26px;font-size:13px;font-weight:500}nav a{color:var(--char);text-decoration:none;position:relative}
nav a:after{content:'';position:absolute;right:0;bottom:-4px;width:0;height:1px;background:var(--terra);transition:width .3s}nav a:hover:after{width:100%}
.hero{display:grid;grid-template-columns:repeat(12,1fr);gap:24px;padding:84px 0 64px;align-items:end}
.hero .kicker{grid-column:1/5;font-size:12px;letter-spacing:2px;color:var(--terra);font-weight:600}
.hero h1{grid-column:1/9;font-size:clamp(38px,6.2vw,84px);line-height:1.18;margin:0;letter-spacing:-1.5px}
.hero h1 em{font-style:normal;color:var(--terra)}
.hero .meta{grid-column:10/13;border-right:1px solid var(--line);padding-right:20px;font-size:13px;color:#5b554d}
.meta strong{display:block;font-family:'Cairo';font-size:28px;color:var(--char);font-weight:800}
.actions{grid-column:1/13;display:flex;gap:14px;flex-wrap:wrap;margin-top:18px}
.btn{display:inline-flex;align-items:center;gap:10px;padding:14px 30px;border-radius:999px;border:1px solid var(--char);background:var(--char);color:var(--ivory);text-decoration:none;font-family:'Cairo';font-weight:700;font-size:14px;cursor:pointer;transition:.25s}
.btn:hover{background:var(--terra);border-color:var(--terra);transform:translateY(-2px)}
.btn.ghost{background:transparent;color:var(--char)}.btn.ghost:hover{background:var(--forest);color:var(--ivory);border-color:var(--forest)}
.manifesto{display:grid;grid-template-columns:repeat(12,1fr);gap:24px;padding:50px 0;border-top:1px solid var(--line);border-bottom:1px solid var(--line)}
.manifesto .label{grid-column:1/4;font-size:12px;letter-spacing:2px;color:var(--forest);font-weight:600}
.manifesto p{grid-column:4/12;margin:0;font-size:clamp(20px,2.6vw,32px);line-height:1.65;font-family:'Cairo';font-weight:400}
section{padding:70px 0}.sec-head{display:flex;justify-content:space-between;align-items:baseline;margin-bottom:34px;gap:16px;flex-wrap:wrap}
.sec-head h2{font-size:clamp(28px,3.5vw,44px);margin:0}.sec-head span{font-size:12px;letter-spacing:2px;color:var(--terra);font-weight:600}
.rows{display:flex;flex-direction:column}
.row{display:grid;grid-template-columns:90px 1fr 40px;gap:20px;align-items:start;padding:28px 10px;border-top:1px solid var(--line);cursor:pointer;transition:.3s;text-decoration:none;color:inherit}
.row:last-child{border-bottom:1px solid var(--line)}.row:hover,.row:focus-visible{background:#fff;padding-right:24px;outline:none}
.row .num{font-family:'Cairo';font-size:13px;color:var(--terra);font-weight:700;padding-top:6px}
.row h3{margin:0 0 8px;font-size:23px}.row p{margin:0;color:#5b554d;max-width:670px;font-size:15px}
.row .arrow{font-size:22px;color:var(--terra);transition:transform .3s;text-align:left}.row:hover .arrow{transform:translateX(-8px)}
.editorial{display:grid;grid-template-columns:repeat(12,1fr);gap:24px;align-items:start}
.statement{grid-column:1/6;background:var(--forest);color:#F3EFE6;padding:42px;border-radius:2px;position:sticky;top:20px}
.statement h2{font-size:32px;line-height:1.4;margin:0 0 18px}.statement p{color:#cfe0d4;font-size:14px;font-weight:300}
.stats{grid-column:6/13;display:grid;grid-template-columns:1fr 1fr;gap:2px;background:var(--line)}
.stat{background:var(--ivory);padding:30px 26px}.stat b{display:block;font-family:'Cairo';font-size:clamp(32px,4vw,52px);font-weight:900;color:var(--char);line-height:1.2}
.stat span{font-size:13px;color:#5b554d}.stat:nth-child(2) b,.stat:nth-child(3) b{color:var(--terra)}
.notes{display:grid;grid-template-columns:repeat(12,1fr);gap:24px}
.note{grid-column:span 4;padding:26px 0;border-top:2px solid var(--char)}.note:nth-child(2){grid-column:5/10;margin-top:60px;border-top-color:var(--terra)}
.note:nth-child(3){grid-column:10/13;margin-top:18px;border-top-color:var(--forest)}
.note h3{margin:0 0 8px;font-size:19px}.note p{margin:0;font-size:14px;color:#5b554d}
.cta{background:var(--char);color:var(--ivory);padding:70px 0;margin-top:20px}
.cta-grid{display:grid;grid-template-columns:repeat(12,1fr);gap:24px;align-items:center}
.cta h2{grid-column:1/7;font-size:clamp(30px,4vw,54px);line-height:1.3;margin:0}.cta h2 em{font-style:normal;color:var(--terra)}
.cta form{grid-column:8/13;display:flex;flex-direction:column;gap:10px}
.cta input,.cta select{width:100%;background:transparent;border:1px solid #4b4640;color:var(--ivory);padding:13px 16px;border-radius:2px;font-family:inherit;font-size:14px}
.cta input:focus,.cta select:focus{outline:none;border-color:var(--terra)}.cta .btn{background:var(--terra);border-color:var(--terra);justify-content:center;width:100%}
.cta .btn:hover{background:var(--ivory);color:var(--char);border-color:var(--ivory)}#edDone{min-height:22px;font-size:13px;color:#e8b9a8;margin:2px 0 0}
footer{display:flex;justify-content:space-between;gap:14px;flex-wrap:wrap;padding:26px 0;font-size:12px;color:#6d665d}
@media(max-width:860px){.hero{padding:52px 0 40px}.hero .kicker,.hero h1,.hero .meta,.actions{grid-column:1/13}.hero .meta{border-right:0;border-top:1px solid var(--line);padding:18px 0 0;display:flex;align-items:baseline;gap:14px;justify-content:space-between}
.manifesto .label,.manifesto p{grid-column:1/13}.statement,.stats,.notes,.cta h2,.cta form{grid-column:1/13}.statement{position:static}.note,.note:nth-child(2),.note:nth-child(3){grid-column:1/13;margin-top:0}.row{grid-template-columns:52px 1fr 24px;gap:10px;padding:20px 4px}.row:hover{padding-right:10px}nav{display:none}}
@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
</style></head><body>
<div class="progress" id="edProgress"></div>
<div class="wrap">
<header><div class="brand">محمود قطب <i>/ استوديو</i></div><nav><a href="#work">الخدمات</a><a href="#about">الرؤية</a><a href="#start">ابدأ مشروعك</a></nav></header>
<section class="hero" style="padding-top:64px"><div class="kicker">استوديو رقمي تحريري — القاهرة</div>
<h1>${brief} <em>بتجربة</em> هادئة ومقصودة.</h1>
<div class="meta"><strong>+١٢٠٠</strong>عميل وثق في التفاصيل</div>
<div class="actions"><a class="btn" href="#start">احجز جلسة استكشاف ←</a><a class="btn ghost" href="#work">شوف الشغل</a></div></section>
<div class="manifesto"><div class="label">الرؤية</div><p>«التصميم الفاخر مش زحمة عناصر، لكن مساحة فاضية بتحترم عين القارئ وتخليه يسمع صوت علامتك بوضوح.»</p></div>
<section id="work"><div class="sec-head"><h2>الخدمات</h2><span>٠١ — ٠٣</span></div><div class="rows">${rows}</div></section>
<section id="about"><div class="editorial"><div class="statement"><h2>بنسلّم تجربة متكاملة، مش صفحة شكلها حلو بس.</h2><p>من أول جلسة نحدد الهدف التجاري، بعدها نبني الهوية والتجربة والكود، ونسلّمك أرقام حقيقية تقيس النجاح.</p></div>
<div class="stats"><div class="stat"><b data-count="350">0</b><span>مشروع تم تسليمه</span></div><div class="stat"><b data-count="98">0</b><span>% رضا العملاء</span></div><div class="stat"><b data-count="8">0</b><span>سنوات خبرة</span></div><div class="stat"><b>٤٨ ساعة</b><span>متوسط زمن أول نموذج</span></div></div></div></section>
<section><div class="notes"><article class="note"><h3>تسعير معلن</h3><p>باقات واضحة من ٢٩٩ جنيه شهرياً بدون تكاليف مخفية، وتقدر توقف في أي وقت.</p></article>
<article class="note"><h3>متابعة مصرية شخصية</h3><p>فريق قريب منك بيرد على واتساب ويشرح كل خطوة بالعامية المصرية.</p></article>
<article class="note"><h3>قياس حقيقي</h3><p>لوحة أرقام بسيطة تعرف منها أداء موقعك وتكلفة كل عميل محتمل.</p></article></div></section>
</div>
<section class="cta" id="start"><div class="wrap cta-grid"><h2>جاهز نبدأ <em>مشروعك القادم؟</em></h2>
<form id="edForm"><input required name="name" placeholder="الاسم بالكامل"><input required name="phone" placeholder="رقم الواتساب" inputmode="tel"><select name="budget" aria-label="الميزانية"><option value="">الميزانية التقديرية</option><option>أقل من ٥٠٠٠ جنيه</option><option>٥٠٠٠ — ١٥٠٠٠ جنيه</option><option>أكتر من ١٥٠٠٠ جنيه</option></select><button class="btn" type="submit">أرسل الطلب</button><p id="edDone" role="status"></p></form></div></section>
<div class="wrap"><footer><span>محمود قطب | استوديو تصميم وتطوير</span><span>© ٢٠٢٦ — القاهرة</span></footer></div>
<script>
(function(){
 var bar=document.getElementById('edProgress');
 addEventListener('scroll',function(){var h=document.documentElement;var p=h.scrollTop/(h.scrollHeight-h.clientHeight||1)*100;if(bar)bar.style.width=p+'%';},{passive:true});
 var f=document.getElementById('edForm');
 if(f)f.addEventListener('submit',function(e){e.preventDefault();var d=document.getElementById('edDone');var n=(f.elements.name.value||'').trim().split(' ')[0]||'يا فندم';if(d)d.textContent='تمام '+n+'، استلمنا طلبك وهنكلمك على واتساب خلال يوم عمل.';f.reset();});
 document.querySelectorAll('[data-count]').forEach(function(el){var target=Number(el.getAttribute('data-count'))||0;var cur=0;var step=Math.max(1,Math.ceil(target/45));var iv=setInterval(function(){cur+=step;if(cur>=target){cur=target;clearInterval(iv);}el.textContent=cur.toLocaleString('ar-EG');},32);});
})();
<\/script></body></html>`;
  }

  if (school.preset === 'saas_bento') {
    return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${brief} — منصة ذكية</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&family=Tajawal:wght@400;500;700;800;900&display=swap" rel="stylesheet">
<style>
:root{--bg:#F3F4F6;--ink:#0B0D10;--card:#FFFFFF;--orange:#FF5A1F;--cobalt:#1F4BFF;--muted:#5B6472;--line:#E4E7EC}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:'IBM Plex Sans Arabic',sans-serif;line-height:1.75;-webkit-font-smoothing:antialiased}
h1,h2,h3,.display{font-family:'Tajawal',sans-serif;letter-spacing:-.5px}::selection{background:var(--orange);color:#fff}
.bg-glow{position:fixed;inset:0;pointer-events:none;background:radial-gradient(600px 320px at 85% -5%,rgba(31,75,255,.10),transparent 70%),radial-gradient(520px 300px at 5% 15%,rgba(255,90,31,.09),transparent 70%);z-index:-1}
.wrap{max-width:1180px;margin:auto;padding:0 22px}
header{display:flex;align-items:center;justify-content:space-between;padding:18px 0;gap:12px;flex-wrap:wrap}
.logo{display:inline-flex;align-items:center;gap:9px;font-family:'Tajawal';font-weight:900;font-size:18px}.logo i{width:28px;height:28px;border-radius:9px;background:linear-gradient(135deg,var(--orange),var(--cobalt));display:inline-block}
nav{display:flex;gap:22px;font-size:13px;color:var(--muted)}nav a{color:inherit;text-decoration:none}nav a:hover{color:var(--ink)}
.pill{display:inline-flex;align-items:center;gap:8px;background:var(--ink);color:#fff;padding:10px 18px;border-radius:999px;font-size:13px;font-weight:600;text-decoration:none;transition:.2s}.pill:hover{transform:translateY(-1px);box-shadow:0 8px 22px rgba(11,13,16,.18)}
.hero{display:grid;grid-template-columns:1.02fr .98fr;gap:26px;align-items:center;padding:56px 0 34px}
.eyebrow{display:inline-flex;align-items:center;gap:8px;font-size:12px;font-weight:600;color:var(--cobalt);background:#E9EEFF;border:1px solid #D3DDFF;padding:5px 12px;border-radius:999px}
.hero h1{font-size:clamp(36px,4.8vw,60px);line-height:1.16;margin:18px 0 14px;font-weight:800}
.hero h1 span{background:linear-gradient(100deg,var(--orange),var(--cobalt));-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p.lead{color:var(--muted);font-size:16px;max-width:520px;margin:0 0 26px}
.hero-cta{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:26px}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;padding:12px 24px;border-radius:12px;border:1px solid transparent;font-family:'IBM Plex Sans Arabic';font-weight:600;font-size:14px;cursor:pointer;text-decoration:none;transition:transform .18s,box-shadow .18s,background .18s}
.btn.primary{background:var(--ink);color:#fff}.btn.primary:hover{transform:translateY(-2px);box-shadow:0 10px 24px rgba(11,13,16,.2)}
.btn.line{background:#fff;border-color:var(--line);color:var(--ink)}.btn.line:hover{border-color:var(--ink)}
.trust{display:flex;align-items:center;gap:18px;flex-wrap:wrap;color:var(--muted);font-size:12px}.trust b{color:var(--ink);font-size:16px;font-family:'Tajawal'}
.bento{display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:minmax(118px,auto);gap:12px}
.b-card{background:var(--card);border:1px solid var(--line);border-radius:20px;padding:20px;position:relative;overflow:hidden;transition:transform .25s,box-shadow .25s}
.b-card:hover{transform:translateY(-4px);box-shadow:0 18px 40px rgba(11,13,16,.08)}
.b-card .lbl{font-size:12px;color:var(--muted);margin-bottom:6px}
.b-card .big{font-family:'Tajawal';font-weight:800;font-size:34px;line-height:1.1}
.b-card .hint{font-size:11px;color:#0A8F5B;font-weight:600;margin-top:6px}
.b-main{grid-column:span 2;grid-row:span 2;background:linear-gradient(155deg,#0B0D10 0%,#161B26 60%,#121B3A 100%);color:#fff;border-color:transparent;display:flex;flex-direction:column;justify-content:space-between}
.b-main .lbl{color:#9AA4B5}.b-main .big{font-size:44px}.b-main .chart{display:flex;align-items:flex-end;gap:7px;height:96px;margin-top:14px}
.b-main .chart i{flex:1;background:linear-gradient(180deg,var(--orange),rgba(255,90,31,.25));border-radius:6px 6px 2px 2px;animation:grow 1s ease both;transform-origin:bottom}
@keyframes grow{from{transform:scaleY(.15);opacity:.2}to{transform:scaleY(1);opacity:1}}
.b-orange{grid-column:span 1}.b-orange .big{color:var(--orange)}.b-blue{grid-column:span 1;background:linear-gradient(160deg,#F7F8FF,#EDF1FF)}.b-blue .big{color:var(--cobalt)}
.b-wide{grid-column:span 2}.b-tall{grid-column:span 1;grid-row:span 2;background:linear-gradient(180deg,#FFF7F2,#FFFFFF)}
.dot{width:9px;height:9px;border-radius:50%;background:var(--orange);display:inline-block;box-shadow:0 0 0 5px rgba(255,90,31,.15)}
.sec{padding:48px 0}.sec-top{display:flex;justify-content:space-between;align-items:end;gap:14px;flex-wrap:wrap;margin-bottom:20px}
.sec-top h2{font-size:clamp(24px,3vw,34px);margin:0}.sec-top p{margin:0;color:var(--muted);font-size:13px}
.tabs{display:flex;gap:6px;background:#E9EAEE;padding:5px;border-radius:14px;margin-bottom:18px;width:max-content;max-width:100%;overflow:auto}
.tab{border:0;background:transparent;padding:9px 18px;border-radius:10px;font-family:inherit;font-weight:600;font-size:13px;color:var(--muted);cursor:pointer;white-space:nowrap;transition:.2s}
.tab.active{background:#fff;color:var(--ink);box-shadow:0 2px 8px rgba(11,13,16,.08)}
.panels{display:grid;grid-template-columns:1.15fr .85fr;gap:14px}
.panel{background:#fff;border:1px solid var(--line);border-radius:20px;padding:24px;display:none;animation:fade .35s ease}
.panel.active{display:block}@keyframes fade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.panel h3{margin:0 0 8px;font-size:20px}.panel p{margin:0 0 16px;color:var(--muted);font-size:14px}
.bars{display:flex;flex-direction:column;gap:11px}.bar-row{display:grid;grid-template-columns:110px 1fr 54px;gap:10px;align-items:center;font-size:12px;color:var(--muted)}
.bar-track{height:8px;background:#EDF0F4;border-radius:99px;overflow:hidden}.bar-fill{height:100%;border-radius:99px;background:linear-gradient(90deg,var(--orange),var(--cobalt));transition:width .8s cubic-bezier(.2,.8,.2,1)}
.calc{display:grid;grid-template-columns:1.1fr .9fr;gap:14px}
.calc-box{background:#fff;border:1px solid var(--line);border-radius:20px;padding:24px}
.calc label{display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin:14px 0 8px}
.calc input[type=range]{width:100%;accent-color:var(--orange)}
.calc-out{background:linear-gradient(160deg,#0B0D10,#15204A);color:#fff;border-radius:20px;padding:24px;display:flex;flex-direction:column;justify-content:center;gap:6px}
.calc-out b{font-family:'Tajawal';font-size:38px;line-height:1.2}.calc-out small{color:#AAB3C5}
.logos{display:flex;gap:10px;flex-wrap:wrap}.logos span{border:1px solid var(--line);background:#fff;border-radius:999px;padding:7px 16px;font-size:12px;color:var(--muted)}
footer{padding:30px 0;color:var(--muted);font-size:12px;display:flex;justify-content:space-between;flex-wrap:wrap;gap:10px;border-top:1px solid var(--line);margin-top:30px}
@media(max-width:900px){.hero{grid-template-columns:1fr;padding-top:34px}.bento{grid-template-columns:repeat(2,1fr)}.panels,.calc{grid-template-columns:1fr}.b-main{grid-column:span 2}.b-tall{grid-row:auto}.b-wide{grid-column:span 2}nav{display:none}}
@media(max-width:520px){.bento{grid-template-columns:1fr}.b-main,.b-wide,.b-tall,.b-orange,.b-blue{grid-column:1/2}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body><div class="bg-glow"></div><div class="wrap">
<header><div class="logo"><i></i>محمود قطب <span style="color:var(--orange)">| SaaS</span></div><nav><a href="#features">المنتج</a><a href="#calc">الحاسبة</a><a href="#start">الباقات</a></nav><a class="pill" href="#start">ابدأ مجاناً ←</a></header>
<section class="hero"><div><span class="eyebrow"><span class="dot"></span> منصة أعمال ذكية — النسخة الجديدة</span>
<h1>${brief} <span>بنمو مقاس</span> وأرقام واضحة.</h1>
<p class="lead">كل أدوات مشروعك في لوحة واحدة: عملاء، مبيعات، فواتير وتحليلات لحظية — بدون تعقيد وبدون أكسل.</p>
<div class="hero-cta"><a class="btn primary" href="#calc">احسب خطتك ←</a><a class="btn line" href="#features">شوف المزايا</a></div>
<div class="trust"><span><b data-count="1200">0</b>+ عميل نشط</span><span><b data-count="99">0</b>.9% وقت تشغيل</span><span><b>٤٨ ساعة</b> للانطلاق</span></div></div>
<div class="bento">
<article class="b-card b-main"><div><div class="lbl">إجمالي الإيرادات الشهرية</div><div class="big">١٨٤٬٢٥٠ <small style="font-size:16px;font-weight:500;color:#AAB3C5">جنيه</small></div><div class="hint">▲ +١٤.٨٪ عن الشهر اللي فات</div></div>
<div class="chart" aria-hidden="true"><i style="height:38%"></i><i style="height:52%"></i><i style="height:46%"></i><i style="height:68%"></i><i style="height:60%"></i><i style="height:82%"></i><i style="height:100%;background:linear-gradient(180deg,#fff,rgba(255,255,255,.35))"></i></div></article>
<article class="b-card b-orange"><div class="lbl">طلبات جديدة</div><div class="big" data-count="128">0</div><div class="hint">▲ +٢٢ اليوم</div></article>
<article class="b-card b-blue"><div class="lbl">متوسط قيمة الطلب</div><div class="big">٧٤٥ <small style="font-size:14px">ج.م</small></div><div class="hint" style="color:var(--cobalt)">▲ +٦.٣٪</div></article>
<article class="b-card b-wide"><div class="lbl">معدل التحويل</div><div class="big">٤.٨٪</div><div class="bar-track" style="margin-top:12px"><div class="bar-fill" style="width:78%"></div></div></article>
<article class="b-card b-tall"><div class="lbl">رضا العملاء</div><div class="big" style="color:var(--orange)">٤.٩ / ٥</div><p style="font-size:12px;color:var(--muted);margin:8px 0 0">بناءً على ٣٤٠ تقييم حقيقي من عملاء استخدموا المنصة لأكثر من ٣ شهور.</p></article>
</div></section>
<section class="sec" id="features"><div class="sec-top"><h2>كل حاجة محتاجها في مكان واحد</h2><p>اختار القسم وشوف التفاصيل فوراً</p></div>
<div class="tabs" role="tablist"><button class="tab active" data-tab="t1" role="tab">المبيعات</button><button class="tab" data-tab="t2" role="tab">العملاء</button><button class="tab" data-tab="t3" role="tab">التقارير</button></div>
<div class="panels"><div class="panel active" id="t1" role="tabpanel"><h3>لوحة مبيعات لحظية</h3><p>تابع كل طلب من أول رسالة لحد التحصيل، واعرف مصادر المبيعات أول ما تحصل.</p>
<div class="bars"><div class="bar-row"><span>واتساب</span><div class="bar-track"><div class="bar-fill" style="width:84%"></div></div><b>٨٤٪</b></div><div class="bar-row"><span>الموقع</span><div class="bar-track"><div class="bar-fill" style="width:62%"></div></div><b>٦٢٪</b></div><div class="bar-row"><span>فيسبوك</span><div class="bar-track"><div class="bar-fill" style="width:41%"></div></div><b>٤١٪</b></div></div></div>
<div class="panel" id="t2" role="tabpanel"><h3>ملف موحّد لكل عميل</h3><p>سجل كامل للمحادثات والفواتير والمتابعات، مع تنبيهات تلقائية قبل موعد التجديد.</p>
<div class="bars"><div class="bar-row"><span>عملاء نشطين</span><div class="bar-track"><div class="bar-fill" style="width:91%"></div></div><b>٩١٪</b></div><div class="bar-row"><span>تجديد تلقائي</span><div class="bar-track"><div class="bar-fill" style="width:73%"></div></div><b>٧٣٪</b></div></div></div>
<div class="panel" id="t3" role="tabpanel"><h3>تقارير تفهمها في ثانية</h3><p>أهم الأرقام قدام عينك: الإيراد، المصروف، هامش الربح وأفضل خدمة بتبيع.</p>
<div class="bars"><div class="bar-row"><span>هامش الربح</span><div class="bar-track"><div class="bar-fill" style="width:68%"></div></div><b>٦٨٪</b></div><div class="bar-row"><span>نمو شهري</span><div class="bar-track"><div class="bar-fill" style="width:54%"></div></div><b>١٤٪</b></div></div></div></div></section>
<section class="sec" id="calc"><div class="sec-top"><h2>احسب تكلفتك في ثانية</h2><p>حرّك المؤشرات وشوف السعر التقريبي</p></div>
<div class="calc"><div class="calc-box"><label><span>عدد المستخدمين</span><b id="vUsers">٥</b></label><input id="rUsers" type="range" min="1" max="50" value="5">
<label><span>الباقة</span><b id="vPlan">احترافية</b></label><input id="rPlan" type="range" min="0" max="2" step="1" value="1">
<label><span>سنوات الالتزام</span><b id="vYears">سنة</b></label><input id="rYears" type="range" min="1" max="3" value="1"></div>
<div class="calc-out"><small>التكلفة الشهرية التقديرية</small><b id="calcPrice">٥٩٩ جنيه</b><small>شرح بسيط: كل مستخدم إضافي بيضيف ٤٥ جنيه، والالتزام السنوي بيوفر ١٥٪.</small></div></div></section>
<div class="logos" aria-label="قطاعات نخدمها"><span>تجارة إلكترونية</span><span>عيادات</span><span>مطاعم</span><span>عقارات</span><span>تعليم</span><span>خدمات B2B</span></div>
<footer><span>محمود قطب | Dev — منصة أعمال ذكية</span><span>© ٢٠٢٦ جميع الحقوق محفوظة</span></footer>
</div>
<script>
(function(){
 var tabs=document.querySelectorAll('.tab');
 tabs.forEach(function(t){t.addEventListener('click',function(){tabs.forEach(function(x){x.classList.remove('active');});document.querySelectorAll('.panel').forEach(function(p){p.classList.remove('active');});t.classList.add('active');var el=document.getElementById(t.getAttribute('data-tab'));if(el)el.classList.add('active');});});
 document.querySelectorAll('[data-count]').forEach(function(el){var target=Number(el.getAttribute('data-count'))||0;var cur=0;var step=Math.max(1,Math.ceil(target/50));var iv=setInterval(function(){cur+=step;if(cur>=target){cur=target;clearInterval(iv);}el.textContent=cur.toLocaleString('ar-EG');},28);});
 var plans=['أساسية','احترافية','شركات'];var base=[299,599,1499];var rU=document.getElementById('rUsers'),rP=document.getElementById('rPlan'),rY=document.getElementById('rYears');
 function calc(){var u=Number(rU.value),p=Number(rP.value),y=Number(rY.value);var total=base[p]+Math.max(0,u-5)*45;if(y===2)total*=0.9;if(y===3)total*=0.85;document.getElementById('vUsers').textContent=u.toLocaleString('ar-EG');document.getElementById('vPlan').textContent=plans[p];document.getElementById('vYears').textContent=y===1?'سنة':(y===2?'سنتين':'٣ سنين');document.getElementById('calcPrice').textContent=Math.round(total).toLocaleString('ar-EG')+' جنيه';}
 if(rU&&rP&&rY){[rU,rP,rY].forEach(function(r){r.addEventListener('input',calc);});calc();}
})();
<\/script></body></html>`;
  }

  // Bold Creative / High-Contrast Brand
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${brief} — علامة جريئة</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700&family=Tajawal:wght@500;700;800;900&display=swap" rel="stylesheet">
<style>
:root{--black:#101010;--cream:#F2EDE3;--red:#FF3B30;--acid:#E8FF47}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--cream);color:var(--black);font-family:'Cairo',sans-serif;line-height:1.75;overflow-x:hidden}
h1,h2,h3,.heavy{font-family:'Tajawal',sans-serif;font-weight:900;letter-spacing:-1px}::selection{background:var(--acid);color:var(--black)}
.wrap{max-width:1240px;margin:auto;padding:0 22px}
.top{background:var(--black);color:var(--cream);padding:12px 0;overflow:hidden;white-space:nowrap;border-bottom:2px solid var(--black)}.top-inner{display:inline-flex;gap:42px;width:max-content;animation:slide 18s linear infinite;font-family:'Tajawal';font-weight:700;font-size:14px;letter-spacing:1px}
.top-inner b{color:var(--acid);font-weight:800}.top .star{color:var(--red)}
@keyframes slide{from{transform:translateX(0)}to{transform:translateX(50%)}}
header{display:flex;justify-content:space-between;align-items:center;padding:20px 0;gap:12px;flex-wrap:wrap}
.logo{display:flex;align-items:center;gap:9px;font-family:'Tajawal';font-weight:900;font-size:22px;border:2px solid var(--black);padding:5px 14px;border-radius:999px;background:var(--acid)}
.link{font-weight:700;font-size:14px;color:var(--black);text-decoration:none;border-bottom:2px solid var(--black);padding-bottom:2px;transition:.2s}.link:hover{background:var(--acid)}
.hero{display:grid;grid-template-columns:1.08fr .92fr;border:2px solid var(--black);margin:26px 0 54px;background:var(--cream);box-shadow:10px 10px 0 var(--black)}
.hero-left{padding:46px 36px;border-left:2px solid var(--black);display:flex;flex-direction:column;justify-content:space-between;gap:26px}
.tag{display:inline-flex;align-items:center;gap:8px;background:var(--black);color:var(--cream);font-family:'Tajawal';font-weight:700;font-size:12px;padding:6px 14px;border-radius:999px;width:max-content;transform:rotate(-2deg)}
.tag b{color:var(--acid)}
.hero h1{font-size:clamp(40px,6vw,86px);line-height:1.02;margin:0;text-transform:none}
.hero h1 .mark{display:inline-block;background:var(--red);color:#fff;padding:0 14px;transform:rotate(1.5deg);box-shadow:5px 5px 0 var(--black)}
.hero h1 .under{background:linear-gradient(transparent 58%,var(--acid) 58%)}
.hero p{margin:0;font-size:16px;max-width:480px;color:#34302a}
.cta-row{display:flex;gap:12px;flex-wrap:wrap;align-items:center}
.btn{display:inline-flex;align-items:center;gap:10px;padding:14px 28px;border:2px solid var(--black);background:var(--black);color:var(--cream);font-family:'Tajawal';font-weight:800;font-size:15px;text-decoration:none;cursor:pointer;box-shadow:5px 5px 0 var(--red);transition:transform .15s,box-shadow .15s;border-radius:0}
.btn:hover{transform:translate(-2px,-2px);box-shadow:8px 8px 0 var(--red)}.btn:active{transform:translate(2px,2px);box-shadow:2px 2px 0 var(--red)}
.btn.alt{background:var(--acid);color:var(--black);box-shadow:5px 5px 0 var(--black)}.btn.alt:hover{box-shadow:8px 8px 0 var(--black)}
.hero-right{background:var(--black);color:var(--cream);padding:34px 28px;display:flex;flex-direction:column;justify-content:space-between;gap:20px;position:relative;overflow:hidden}
.hero-right svg{position:absolute;left:-40px;bottom:-60px;width:260px;height:260px;opacity:.95;pointer-events:none;animation:spin 26s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.offer{position:relative;z-index:1;border:2px solid var(--cream);padding:22px;background:var(--black)}
.offer .big{font-family:'Tajawal';font-weight:900;font-size:45px;line-height:1;color:var(--acid)}
.offer .lbl{font-size:12px;color:#c9c2b4;margin-top:4px}
.stack{position:relative;z-index:1;display:grid;grid-template-columns:1fr 1fr;gap:10px}
.mini{border:1px solid #3a3630;padding:14px;background:#171717}.mini b{display:block;font-family:'Tajawal';font-size:25px;color:var(--acid);line-height:1.1}.mini span{font-size:11px;color:#a9a295}
.ticker{background:var(--acid);border-top:2px solid var(--black);border-bottom:2px solid var(--black);padding:14px 0;margin:0 0 54px;overflow:hidden;white-space:nowrap}
.ticker .track{display:inline-flex;gap:26px;width:max-content;animation:slide 14s linear infinite reverse;font-family:'Tajawal';font-weight:900;font-size:26px}
.ticker .track span{display:inline-flex;align-items:center;gap:26px}.ticker i{font-style:normal;color:var(--red);font-size:20px}
.sec{padding:0 0 64px}.sec-h{display:flex;justify-content:space-between;align-items:end;gap:16px;flex-wrap:wrap;margin-bottom:22px}
.sec-h h2{font-size:clamp(30px,4vw,52px);line-height:1.08;margin:0}.sec-h p{margin:0;font-size:13px;color:#4a453d;max-width:330px;font-weight:600}
.switch{display:inline-flex;border:2px solid var(--black);background:var(--cream);margin-bottom:20px}
.switch button{border:0;border-left:2px solid var(--black);background:transparent;padding:10px 22px;font-family:'Tajawal';font-weight:800;font-size:14px;cursor:pointer;color:var(--black)}
.switch button:last-child{border-left:0}.switch button.on{background:var(--black);color:var(--acid)}
.board{display:none;grid-template-columns:1.1fr .9fr;gap:18px}.board.on{display:grid}
.quote{border:2px solid var(--black);background:#fff;padding:30px;box-shadow:7px 7px 0 var(--black)}
.quote h3{font-size:24px;margin:0 0 10px}.quote p{margin:0 0 18px;font-size:14px;color:#3a352e}
.qa{border-top:2px solid var(--black)}.qa details{border-bottom:1px solid #cfc7b8;padding:14px 2px}.qa summary{font-family:'Tajawal';font-weight:800;font-size:17px;cursor:pointer;list-style:none;display:flex;justify-content:space-between;gap:10px}.qa summary::-webkit-details-marker{display:none}.qa summary:after{content:'+';font-size:22px;line-height:1;color:var(--red);font-weight:900}.qa details[open] summary:after{content:'−'}
.qa p{margin:10px 0 0;font-size:13px;color:#4a453d}
.side{background:var(--red);color:#fff;border:2px solid var(--black);padding:30px;display:flex;flex-direction:column;justify-content:space-between;gap:20px;box-shadow:7px 7px 0 var(--black)}
.side h3{font-size:30px;line-height:1.18;margin:0}.side .price{font-family:'Tajawal';font-weight:900;font-size:52px;line-height:1;color:var(--acid)}
.side ul{margin:0;padding:0 20px 0 0;font-size:13px;display:grid;gap:6px}.side .btn{align-self:flex-start;background:var(--acid);color:var(--black);box-shadow:5px 5px 0 var(--black);border-color:var(--black)}
.form-sec{background:var(--black);color:var(--cream);border-top:2px solid var(--black);padding:56px 0}
.form-grid{display:grid;grid-template-columns:1fr 1fr;gap:26px;align-items:center}
.form-grid h2{font-size:clamp(32px,4.2vw,58px);line-height:1.06;margin:0}.form-grid h2 span{color:var(--acid)}
form{display:grid;gap:12px}input,select,textarea{width:100%;background:transparent;border:2px solid #4a453d;color:var(--cream);padding:13px 15px;font-family:inherit;font-size:14px;border-radius:0}
input:focus,select:focus,textarea:focus{outline:none;border-color:var(--acid)}textarea{min-height:90px;resize:vertical}
form .btn{justify-content:center;width:100%}.form-msg{min-height:22px;font-size:13px;color:var(--acid);margin:0}
.modal-bk{position:fixed;inset:0;background:rgba(16,16,16,.72);display:none;align-items:center;justify-content:center;padding:20px;z-index:60}.modal-bk.on{display:flex}
.modal{background:var(--cream);border:2px solid var(--black);box-shadow:10px 10px 0 var(--red);max-width:480px;width:100%;padding:30px;position:relative}
.modal h3{margin:0 0 8px;font-size:26px}.modal p{margin:0 0 18px;font-size:14px}.modal .x{position:absolute;top:12px;left:12px;border:2px solid var(--black);background:var(--acid);width:34px;height:34px;font-weight:900;font-size:18px;cursor:pointer;line-height:1}
footer{border-top:2px solid var(--black);padding:24px 0;display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;font-size:12px;font-weight:600}
@media(max-width:860px){.hero{grid-template-columns:1fr}.hero-left{border-left:0;border-bottom:2px solid var(--black);padding:30px 22px}.hero-right{padding:24px 20px}.board.on,.form-grid{grid-template-columns:1fr}.hero h1{font-size:clamp(36px,10vw,58px)}.ticker .track{font-size:20px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>
<div class="top"><div class="top-inner"><span>استوديو إبداعي مستقل <span class="star">✦</span></span><span><b>مواعيد محدودة</b> لشهر ديسمبر <span class="star">✦</span></span><span>تصميم · تطوير · هوية <span class="star">✦</span></span><span>القاهرة — عن بُعد لكل الوطن العربي <span class="star">✦</span></span><span>استوديو إبداعي مستقل <span class="star">✦</span></span><span><b>مواعيد محدودة</b> لشهر ديسمبر <span class="star">✦</span></span><span>تصميم · تطوير · هوية <span class="star">✦</span></span><span>القاهرة — عن بُعد لكل الوطن العربي <span class="star">✦</span></span></div></div>
<div class="wrap">
<header><div class="logo">MQ ✦ استوديو</div><div style="display:flex;gap:18px;align-items:center"><a class="link" href="#work">الشغل</a><a class="link" href="#offer">الباقات</a><a class="link" href="#talk">تواصل</a></div></header>
<section class="hero"><div class="hero-left"><span class="tag">★ علامة جريئة — <b>بدون قوالب</b></span>
<h1>${brief} <span class="mark">مش عادي.</span> <span class="under">لافت للنظر.</span></h1>
<p>بنبني علامات وواجهات جريئة تخلي الناس تفتكرك. استراتيجية واضحة، تصميم له شخصية، وكود سريع — من غير كليشيهات.</p>
<div class="cta-row"><button class="btn" type="button" id="openModal">ابدأ مشروعك ←</button><a class="btn alt" href="#work">شوف الباقات</a></div></div>
<div class="hero-right"><div class="offer"><div class="big" data-count="120">0</div><div class="lbl">علامة ومنتج أطلقناهم بنجاح</div></div>
<div class="stack"><div class="mini"><b>٤٨ س</b><span>أول نموذج تصور</span></div><div class="mini"><b>+٣.٢×</b><span>متوسط نمو التحويل</span></div><div class="mini"><b>٩٨٪</b><span>عملاء بيوصوا بنا</span></div><div class="mini"><b>٧ أيام</b><span>لإطلاق النسخة الأولى</span></div></div>
<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M100 4l22 61 62 9-46 42 13 66-51-34-55 32 16-65L4 68l63-5z" fill="#FF3B30" stroke="#F2EDE3" stroke-width="5"/></svg>
</div></section>
<div class="ticker"><div class="track"><span>هوية بصرية <i>✦</i></span><span>مواقع بتتباع <i>✦</i></span><span>متاجر إلكترونية <i>✦</i></span><span>حملات إعلانية <i>✦</i></span><span>تطبيقات ويب <i>✦</i></span><span>كتابة محتوى <i>✦</i></span><span>هوية بصرية <i>✦</i></span><span>مواقع بتتباع <i>✦</i></span><span>متاجر إلكترونية <i>✦</i></span><span>حملات إعلانية <i>✦</i></span><span>تطبيقات ويب <i>✦</i></span><span>كتابة محتوى <i>✦</i></span></div></div>
<section class="sec" id="work"><div class="sec-h"><h2>اختار <span style="color:var(--red)">طريقتك</span> في الشغل</h2><p>بدّل بين الباقات وشوف المناسب لمشروعك.</p></div>
<div class="switch" role="tablist"><button class="on" data-b="b1" role="tab">إطلاق سريع</button><button data-b="b2" role="tab">علامة كاملة</button></div>
<div class="board on" id="b1"><div class="quote"><h3>إطلاق سريع في ٧ أيام</h3><p>للمشاريع اللي عايزة تبدأ تبيع بسرعة: صفحة هبوط قوية، رسالة واضحة، ونموذج تواصل شغال مع متابعة أولى.</p>
<div class="qa"><details open><summary>إيه اللي هتستلمه؟</summary><p>تصميم صفحة كاملة + كتابة المحتوى + ربط واتساب + قياس أساسي للزيارات.</p></details><details><summary>مدة التنفيذ قد إيه؟</summary><p>من ٥ لـ ٧ أيام عمل من يوم اعتماد المحتوى.</p></details><details><summary>في تعديلات؟</summary><p>جولتين تعديل مجانيتين على التصميم قبل الإطلاق.</p></details></div></div>
<div class="side"><div><h3>ابدأ صح من أول خطوة.</h3><div class="price">٤٩٠٠<small style="font-size:16px;font-weight:600"> جنيه</small></div></div><ul><li>صفحة هبوط عربية RTL</li><li>محتوى مكتوب لمجال</li><li>ربط واتساب وتحليل</li><li>تسليم في ٧ أيام</li></ul><button class="btn" type="button" data-choose="إطلاق سريع">احجز مكانك ←</button></div></div>
<div class="board" id="b2"><div class="quote"><h3>علامة كاملة من الصفر</h3><p>لمشروع محتاج حضور قوي ومتماسك: هوية بصرية، موقع متكامل، ونظام محتوى يخلي الناس تفتكرك وتثق فيك.</p>
<div class="qa"><details open><summary>إيه اللي هتستلمه؟</summary><p>دليل هوية + موقع بعدة أقسام + صور ومنشورات أساسية + تدريب على الاستخدام.</p></details><details><summary>مدة التنفيذ قد إيه؟</summary><p>من ٣ لـ ٤ أسابيع حسب حجم المحتوى المطلوب.</p></details><details><summary>بتشتغلوا عن بُعد؟</summary><p>أه، كل الاجتماعات والتسليم أونلاين ومناسب لكل الدول العربية.</p></details></div></div>
<div class="side" style="background:var(--black);color:var(--cream)"><div><h3>علامة متكاملة تفضل في الدماغ.</h3><div class="price">١٤٩٠٠<small style="font-size:16px;font-weight:600"> جنيه</small></div></div><ul><li>هوية بصرية ودليل استخدام</li><li>موقع متجاوب بعدة أقسام</li><li>محتوى تأسيسي للسوشيال</li><li>متابعة شهر بعد الإطلاق</li></ul><button class="btn" type="button" data-choose="علامة كاملة">احجز مكانك ←</button></div></div></section>
</div>
<section class="form-sec" id="talk"><div class="wrap form-grid"><h2>فكرتك تستاهل <span>تنطق صح.</span></h2>
<form id="boldForm"><input required name="name" placeholder="اسمك إيه؟"><input required name="phone" placeholder="رقم واتساب للتواصل" inputmode="tel"><select name="service" aria-label="الخدمة"><option value="">اختار الخدمة المهتم بيها</option><option>إطلاق سريع</option><option>علامة كاملة</option><option>مشروع مخصص</option></select><textarea name="idea" placeholder="احكي لنا عن المشروع في سطرين…"></textarea><button class="btn" type="submit">ابعت الفكرة ←</button><p class="form-msg" id="boldMsg" role="status"></p></form></div></section>
<div class="wrap"><footer><span>محمود قطب | استوديو إبداعي</span><span>كل الحقوق محفوظة © ٢٠٢٦</span></footer></div>
<div class="modal-bk" id="modalBk" role="dialog" aria-modal="true" aria-labelledby="mTitle"><div class="modal"><button class="x" type="button" id="closeModal" aria-label="إغلاق">×</button><h3 id="mTitle">يلا نبدأ بمكالمة قصيرة</h3><p>سيب رقم واتساب وهنرجعلك خلال ساعات العمل بخطة أولية وعرض سعر واضح.</p><form id="modalForm"><input required name="phone" placeholder="رقم الواتساب" inputmode="tel"><button class="btn" type="submit" style="width:100%;justify-content:center">اطلب معاودة الاتصال ←</button><p class="form-msg" id="modalMsg" role="status"></p></form></div></div>
<script>
(function(){
 var sw=document.querySelectorAll('.switch button');
 function show(id){document.querySelectorAll('.board').forEach(function(b){b.classList.toggle('on',b.id===id);});sw.forEach(function(x){x.classList.toggle('on',x.getAttribute('data-b')===id);});}
 sw.forEach(function(b){b.addEventListener('click',function(){show(b.getAttribute('data-b'));});});
 var bk=document.getElementById('modalBk'),openBtn=document.getElementById('openModal'),closeBtn=document.getElementById('closeModal');
 function open(){if(bk)bk.classList.add('on');}function close(){if(bk)bk.classList.remove('on');}
 if(openBtn)openBtn.addEventListener('click',open);if(closeBtn)closeBtn.addEventListener('click',close);if(bk)bk.addEventListener('click',function(e){if(e.target===bk)close();});
 document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
 document.querySelectorAll('[data-choose]').forEach(function(b){b.addEventListener('click',function(){var f=document.getElementById('boldForm');if(f){f.scrollIntoView({behavior:'smooth'});f.dataset.service=b.getAttribute('data-choose')||'';}});});
 var mf=document.getElementById('modalForm');if(mf)mf.addEventListener('submit',function(e){e.preventDefault();var m=document.getElementById('modalMsg');if(m)m.textContent='تمام! هنكلمك على واتساب في أقرب وقت.';mf.reset();setTimeout(close,1200);});
 var f=document.getElementById('boldForm');if(f)f.addEventListener('submit',function(e){e.preventDefault();var m=document.getElementById('boldMsg');var n=(f.elements.name.value||'').trim();if(m)m.textContent='وصلتنا فكرتك يا '+n+'! هنبعتلك خطة أولية على واتساب.';f.reset();});
 document.querySelectorAll('[data-count]').forEach(function(el){var target=Number(el.getAttribute('data-count'))||0;var cur=0;var step=Math.max(1,Math.ceil(target/45));var iv=setInterval(function(){cur+=step;if(cur>=target){cur=target;clearInterval(iv);}el.textContent=cur.toLocaleString('ar-EG')+'+';},30);});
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
