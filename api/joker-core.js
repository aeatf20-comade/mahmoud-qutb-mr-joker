// ============================================================================
// 🧠 Central Engineering Core API: /api/joker-core
// Unified, policy-enforced endpoint for Phase 1 Central Engineering Core:
// - Intent Routing (11 validated intents)
// - Tool Registry Execution (schema-validated, timeout-capped, policy-gated)
// - Resumable Engineering Task Planner
// - Least-Privilege Multi-Agent Orchestrator
// - Execution Lifecycle Inspection & Cancellation
// ============================================================================
import { verifyJokerRequest } from "./_guard.js";
import { listTools } from "./core/tool-registry.js";
import { routeIntent, INTENTS } from "./core/intent-router.js";
import { createEngineeringPlan, loadPlan, listPlans } from "./core/task-planner.js";
import { loadExecution, listExecutions, cancelExecution } from "./core/execution-lifecycle.js";
import { listAgents, executeRegisteredTool, runOrchestratedEngineeringTask } from "./core/agent-orchestrator.js";
import { readRecentAuditEvents } from "./core/audit-log.js";

function safeHttpStatus(code, fallback = 500) {
  const n = Number(code);
  return Number.isInteger(n) && n >= 200 && n <= 599 ? n : fallback;
}

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;

  if (req.method === "GET") {
    const query = req.query || {};
    const action = String(query.action || "status").trim();

    if (action === "status" || action === "ping") {
      return res.status(200).json({
        ok: true,
        engine: "mr-joker-central-engineering-core",
        phase: "1",
        intents: Object.values(INTENTS),
        tools: listTools(),
        agents: listAgents(),
        recentPlans: listPlans(10),
        recentExecutions: listExecutions(10),
      });
    }

    if (action === "execution") {
      const exec = loadExecution(query.executionId || "");
      if (!exec) return res.status(404).json({ ok: false, error: "Execution not found" });
      return res.status(200).json({ ok: true, execution: exec });
    }

    if (action === "plan") {
      const plan = loadPlan(query.planId || "");
      if (!plan) return res.status(404).json({ ok: false, error: "Plan not found" });
      return res.status(200).json({ ok: true, plan });
    }

    if (action === "audit") {
      const limit = Math.min(Math.max(Number(query.limit || 30), 1), 100);
      return res.status(200).json({
        ok: true,
        events: readRecentAuditEvents({
          limit,
          executionId: String(query.executionId || ""),
          toolName: String(query.toolName || ""),
        }),
      });
    }

    return res.status(400).json({ ok: false, error: `Unknown GET action: ${action}` });
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method Not Allowed — GET or POST only" });
  }

  let body = {};
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch (_) {
    return res.status(400).json({ ok: false, error: "Invalid JSON request body" });
  }

  const action = String(body.action || "").trim();

  try {
    if (action === "route_intent") {
      const routed = routeIntent({
        prompt: body.prompt,
        explicitIntent: body.intent || body.explicitIntent,
        workspaceSlug: body.workspaceSlug || body.slug,
        proposedTool: body.proposedTool,
        proposedParams: body.proposedParams,
      });
      return res.status(routed.ok ? 200 : (routed.status || 400)).json(routed);
    }

    if (action === "create_plan") {
      const routed = routeIntent({
        prompt: body.prompt,
        explicitIntent: body.intent || body.explicitIntent,
        workspaceSlug: body.workspaceSlug || body.slug,
      });
      if (!routed.ok) return res.status(routed.status || 400).json(routed);
      const plan = createEngineeringPlan({
        intent: routed.intent,
        workspaceSlug: routed.workspaceSlug,
        prompt: routed.prompt,
        customTasks: body.tasks,
      });
      return res.status(200).json({ ok: true, routed, plan });
    }

    if (action === "execute_tool") {
      const out = await executeRegisteredTool({
        req,
        toolName: body.toolName || body.tool,
        params: body.params && typeof body.params === "object" ? body.params : {},
        agentId: body.agentId || null,
        scope: body.scope || body.params?.slug || "default",
      });
      return res.status(safeHttpStatus(out.status, out.ok ? 200 : 500)).json(out);
    }

    if (action === "run_task" || action === "resume_plan") {
      const out = await runOrchestratedEngineeringTask({
        req,
        prompt: body.prompt,
        explicitIntent: body.intent || body.explicitIntent,
        workspaceSlug: body.workspaceSlug || body.slug,
        planId: body.planId || "",
        customTasks: body.tasks,
      });
      return res.status(safeHttpStatus(out.status, out.ok ? 200 : 500)).json(out);
    }

    if (action === "website.suggest_pricing" || action === "website.update_landing") {
      const out = await executeRegisteredTool({
        req,
        toolName: action,
        params: body.params && typeof body.params === "object" ? body.params : {},
        agentId: "backend_engineer",
        scope: "main-website",
      });
      return res.status(safeHttpStatus(out.status, out.ok ? 200 : 500)).json(out);
    }

    if (action === "cancel_execution") {
      const cancelled = cancelExecution(body.executionId, body.reason || "Cancelled via API");
      return res.status(200).json({ ok: true, execution: cancelled });
    }

    return res.status(400).json({
      ok: false,
      error: `Unknown action: '${action}'`,
      supported: ["route_intent", "create_plan", "execute_tool", "run_task", "resume_plan", "cancel_execution"],
    });
  } catch (err) {
    return res.status(safeHttpStatus(err?.httpStatus ?? err?.status, 500)).json({
      ok: false,
      error: err?.message || String(err),
    });
  }
}
