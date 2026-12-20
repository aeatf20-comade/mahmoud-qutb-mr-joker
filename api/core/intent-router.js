// ============================================================================
// 🧭 Server-Side Intent Router: api/core/intent-router.js
// Deterministic, server-controlled intent classification & validation layer.
// Supports all 11 required engineering intents, produces structured validated
// output, and NEVER trusts or auto-executes LLM-suggested tools.
// ============================================================================
import { validateToolCall } from "./tool-registry.js";
import { RISK_LEVELS } from "./policy-engine.js";

export const INTENTS = Object.freeze({
  CREATE_PROJECT: "CREATE_PROJECT",
  MODIFY_PROJECT: "MODIFY_PROJECT",
  DEBUG_PROJECT: "DEBUG_PROJECT",
  ANALYZE_CODEBASE: "ANALYZE_CODEBASE",
  RUN_TESTS: "RUN_TESTS",
  BUILD_PROJECT: "BUILD_PROJECT",
  DEPLOY_PROJECT: "DEPLOY_PROJECT",
  DATABASE_OPERATION: "DATABASE_OPERATION",
  SECURITY_AUDIT: "SECURITY_AUDIT",
  FILE_OPERATION: "FILE_OPERATION",
  GENERAL_QUESTION: "GENERAL_QUESTION",
});

export const VALID_INTENT_SET = new Set(Object.values(INTENTS));

export const INTENT_POLICIES = Object.freeze({
  [INTENTS.CREATE_PROJECT]: {
    defaultAgent: "backend_engineer",
    allowedTools: [
      "workspace.list_projects",
      "workspace.create_project",
      "workspace.inspect",
      "workspace.write_file",
      "project.generate_app",
      "project.install_deps",
      "project.build",
      "project.test",
    ],
    riskLevel: RISK_LEVELS.MEDIUM,
    requiresApproval: false,
  },
  [INTENTS.MODIFY_PROJECT]: {
    defaultAgent: "backend_engineer",
    allowedTools: [
      "workspace.inspect",
      "workspace.read_file",
      "workspace.write_file",
      "code.patch",
      "code.syntax_check",
      "project.build",
      "project.test",
      "system.self_upgrade",
      "website.suggest_pricing",
      "website.update_landing",
    ],
    riskLevel: RISK_LEVELS.MEDIUM,
    requiresApproval: false,
  },
  [INTENTS.DEBUG_PROJECT]: {
    defaultAgent: "debugging_engineer",
    allowedTools: [
      "workspace.inspect",
      "workspace.read_file",
      "code.syntax_check",
      "code.patch",
      "code.diagnose_and_fix",
      "project.test",
      "project.build",
    ],
    riskLevel: RISK_LEVELS.MEDIUM,
    requiresApproval: false,
  },
  [INTENTS.ANALYZE_CODEBASE]: {
    defaultAgent: "architect",
    allowedTools: ["workspace.list_projects", "workspace.inspect", "workspace.read_file", "git.status"],
    riskLevel: RISK_LEVELS.LOW,
    requiresApproval: false,
  },
  [INTENTS.RUN_TESTS]: {
    defaultAgent: "qa_engineer",
    allowedTools: ["workspace.inspect", "code.syntax_check", "project.test"],
    riskLevel: RISK_LEVELS.LOW,
    requiresApproval: false,
  },
  [INTENTS.BUILD_PROJECT]: {
    defaultAgent: "backend_engineer",
    allowedTools: ["workspace.inspect", "code.syntax_check", "project.install_deps", "project.build", "project.test"],
    riskLevel: RISK_LEVELS.MEDIUM,
    requiresApproval: false,
  },
  [INTENTS.DEPLOY_PROJECT]: {
    defaultAgent: "devops_engineer",
    allowedTools: ["git.status", "git.deploy"],
    riskLevel: RISK_LEVELS.CRITICAL,
    requiresApproval: true,
  },
  [INTENTS.DATABASE_OPERATION]: {
    defaultAgent: "architect",
    allowedTools: ["db.inspect_schema", "workspace.read_file"],
    riskLevel: RISK_LEVELS.HIGH,
    requiresApproval: true,
  },
  [INTENTS.SECURITY_AUDIT]: {
    defaultAgent: "security_engineer",
    allowedTools: ["security.audit_workspace", "workspace.inspect", "workspace.read_file", "git.status"],
    riskLevel: RISK_LEVELS.LOW,
    requiresApproval: false,
  },
  [INTENTS.FILE_OPERATION]: {
    defaultAgent: "backend_engineer",
    allowedTools: ["workspace.list_projects", "workspace.inspect", "workspace.read_file", "workspace.write_file", "code.patch"],
    riskLevel: RISK_LEVELS.MEDIUM,
    requiresApproval: false,
  },
  [INTENTS.GENERAL_QUESTION]: {
    defaultAgent: "architect",
    allowedTools: [],
    riskLevel: RISK_LEVELS.LOW,
    requiresApproval: false,
  },
});

// Deterministic intent classification with explicit precedence & disambiguation
const DB_SPECIFIC_CREATE_RE = /\b(create|design|write|update|alter|inspect|migrate)\s+(?:a\s+|an\s+|the\s+)?(database\s+schema|db\s+schema|sql\s+schema|migration|sql\s+table|rls\s+policy|postgres\s+table)\b/i;
const CREATE_APP_RE = /\b(create|build|scaffold|bootstrap|generate|make|develop)\s+(?:a\s+|an\s+|the\s+)?(?:new\s+|small\s+|full[- ]?stack\s+|complete\s+|simple\s+)?(?:[a-z0-9-]+\s+){0,4}(project|app|application|website|web\s+app|web\s+application|saas|platform|system|api|dashboard)\b|(انشئ\s+مشروع|ابني\s+مشروع|صمم\s+تطبيق|ابني\s+تطبيق)/i;
const ADVISORY_QUESTION_RE = /^(?:اعرض|قولي|قل\s*لي|ما\s*هي|ما\s*هو|كم|بكم|ايه|إيه|هل|كيف|لماذا|explain|what|how|tell\s+me|show\s+me|list)\b|(?:اسعار|أسعار|سعر|تكلفة|باقات|pricing|price|cost|quote)/i;
const EXPLICIT_EDIT_OR_BUILD_RE = /(?:عد[ّ]?ل|غي[ّ]?ر|احذف|بد[ّ]?ل|صل[ّ]?ح|حط\s+سعر|اعمل\s+خصم|landing\.html|index\.html|\b(?:modify|update|refactor|edit|fix|patch|deploy)\b|(?:^|\s)(?:ابنِ|ابني|ابن|أنشئ|انشئ|build|create)\s+(?:لي\s+|مشروع\s+)?[a-z][a-z0-9-]*\s*[:：])/i;

const INTENT_RULES = [
  {
    intent: INTENTS.GENERAL_QUESTION,
    test: (p) => ADVISORY_QUESTION_RE.test(p) && !EXPLICIT_EDIT_OR_BUILD_RE.test(p) && !DB_SPECIFIC_CREATE_RE.test(p),
  },
  {
    intent: INTENTS.DEPLOY_PROJECT,
    test: (p) => (/\b(deploy|push\s+to\s+prod|vercel\s+--prod|git\s+push|release\s+to\s+prod)\b|(?:نشر|ارفع\s+للموقع|ارفع\s+الإنتاج)/i.test(p)) && !CREATE_APP_RE.test(p),
  },
  {
    intent: INTENTS.SECURITY_AUDIT,
    test: (p) => /\b(security\s+audit|vulnerability|penetration|rls\s+audit|secret\s+scan)\b|(?:تدقيق\s+أمني|فحص\s+أمان|ثغرات)/i.test(p),
  },
  {
    intent: INTENTS.DATABASE_OPERATION,
    test: (p) => DB_SPECIFIC_CREATE_RE.test(p) || ((/\b(database|supabase|postgres|migration|schema\.sql|rls\s+policy|sql\s+table)\b|(?:قاعدة\s+بيانات|جداول|مايجريشن)/i.test(p)) && !CREATE_APP_RE.test(p)),
  },
  {
    intent: INTENTS.BUILD_PROJECT,
    test: (p) => /\b(build\s+project|compile|bundle|apk|flutter\s+build|npm\s+run\s+build)\b|(?:ابني\s+النسخة|بناء\s+التطبيق)/i.test(p),
  },
  {
    intent: INTENTS.CREATE_PROJECT,
    test: (p) => CREATE_APP_RE.test(p) && !DB_SPECIFIC_CREATE_RE.test(p),
  },
  {
    intent: INTENTS.DEBUG_PROJECT,
    test: (p) => /\b(debug|fix\s+(?:the\s+|a\s+)?(?:[a-z0-9_-]+\s+){0,2}(?:bug|error|issue|crash|failure|test)|error|exception|stack\s*trace|crash|troubleshoot)\b|(?:تصحيح|إصلاح\s+خطأ|مشكلة\s+في\s+الكود)/i.test(p),
  },
  {
    intent: INTENTS.RUN_TESTS,
    test: (p) => /\b(run\s+tests?|smoke\s+test|unit\s+test|verify\s+tests?|npm\s+test)\b|(?:اختبر\s+المشروع|شغ[ّ]?ل\s+الاختبارات|تشغيل\s+الاختبارات|فحص\s+الاختبارات|اختبر)/i.test(p),
  },
  {
    intent: INTENTS.MODIFY_PROJECT,
    test: (p) => /\b(modify|update|refactor|add\s+feature|edit\s+project|upgrade|landing\s+page)\b|(?:تعديل|عدّل|عدل\s+اسعار\s+الموقع|عدّل\s+أسعار\s+الموقع|حط\s+سعر\s+باقة|هات\s+اسعار\s+السوق|اعمل\s+خصم\s+على\s+اللاندينج|حدّث|أضف\s+ميزة|طوّر|طور)/i.test(p),
  },
  {
    intent: INTENTS.FILE_OPERATION,
    test: (p) => /\b(read\s+file|write\s+file|list\s+files|inspect\s+file)\b|(?:اقرأ\s+ملف|اكتب\s+ملف|اعرض\s+الملفات)/i.test(p),
  },
  {
    intent: INTENTS.ANALYZE_CODEBASE,
    test: (p) => /\b(analyze|inspect|review\s+code|architecture|codebase|repository|how\s+does)\b|(?:افحص\s+ملفات|فحص\s+الملفات|فحص\s+الكود|افحص\s+الكود|حلل|معمارية|مراجعة\s+الكود)/i.test(p),
  },
];

const SLUG_EXTRACT_RE = /\b(?:slug|project)\s*[:=]\s*([a-z0-9][a-z0-9-_]{1,63})\b/i;

/**
 * Classify and validate a user request or structured intent payload server-side.
 * Rejects invalid explicit intents or unauthorized LLM-proposed tool invocations.
 */
export function routeIntent({ prompt = "", explicitIntent = "", workspaceSlug = "", proposedTool = "", proposedParams = {} } = {}) {
  const cleanPrompt = String(prompt || "").trim();
  const cleanExplicit = String(explicitIntent || "").trim().toUpperCase();

  // 1. Validate explicit intent if provided
  if (cleanExplicit && !VALID_INTENT_SET.has(cleanExplicit)) {
    return {
      ok: false,
      validated: false,
      status: 400,
      code: "INVALID_INTENT",
      error: `Invalid intent rejected: '${cleanExplicit}'. Must be one of: ${Array.from(VALID_INTENT_SET).join(", ")}`,
    };
  }

  let intent = cleanExplicit;
  let confidence = cleanExplicit ? 1.0 : 0.0;
  let matchedBy = cleanExplicit ? "explicit" : "default";

  if (!intent) {
    if (!cleanPrompt) {
      return {
        ok: false,
        validated: false,
        status: 400,
        code: "EMPTY_REQUEST",
        error: "Either 'prompt' or 'explicitIntent' is required for intent routing.",
      };
    }
    for (const rule of INTENT_RULES) {
      if (rule.test(cleanPrompt)) {
        intent = rule.intent;
        confidence = 0.9;
        matchedBy = "rule";
        break;
      }
    }
    if (!intent) {
      intent = INTENTS.GENERAL_QUESTION;
      confidence = 0.7;
      matchedBy = "fallback";
    }
  }

  const policy = INTENT_POLICIES[intent];
  const slugFromPrompt = cleanPrompt.match(SLUG_EXTRACT_RE)?.[1] || "";
  const resolvedSlug = String(workspaceSlug || slugFromPrompt || "main-website").trim();
  if (!/^[a-z0-9][a-z0-9-_]{0,63}$/i.test(resolvedSlug)) {
    return {
      ok: false,
      validated: false,
      status: 400,
      code: "INVALID_WORKSPACE_SLUG",
      error: `Invalid workspace slug: '${resolvedSlug}'`,
    };
  }

  // 2. Independently validate any LLM-proposed tool against the intent's allowedTools & tool schema
  let validatedToolCall = null;
  if (proposedTool) {
    const cleanTool = String(proposedTool).trim();
    if (!policy.allowedTools.includes(cleanTool)) {
      return {
        ok: false,
        validated: false,
        status: 403,
        code: "TOOL_NOT_ALLOWED_FOR_INTENT",
        intent,
        error: `Tool '${cleanTool}' is not allowed for intent '${intent}'. Allowed: ${policy.allowedTools.join(", ") || "none"}`,
      };
    }
    const toolCheck = validateToolCall(cleanTool, proposedParams || {});
    if (!toolCheck.ok) {
      return {
        ok: false,
        validated: false,
        status: toolCheck.status || 400,
        code: toolCheck.code,
        intent,
        error: toolCheck.error,
        details: toolCheck.details,
      };
    }
    validatedToolCall = { toolName: cleanTool, params: proposedParams || {} };
  }

  return {
    ok: true,
    validated: true,
    intent,
    confidence,
    matchedBy,
    workspaceSlug: resolvedSlug,
    defaultAgent: policy.defaultAgent,
    allowedTools: [...policy.allowedTools],
    riskLevel: policy.riskLevel,
    requiresApproval: policy.requiresApproval,
    validatedToolCall,
    prompt: cleanPrompt,
    routedAt: new Date().toISOString(),
  };
}
