// Vercel Serverless API Route: POST /api/leads
// يستقبل بيانات نموذج الموقع العام ويحفظها في جدول public.leads داخل Supabase بصلاحية ANON فقط (لا يستخدم SERVICE_ROLE أبداً)
import { applyStrictCors } from "./_guard.js";

const DEFAULT_SUPABASE_URL = "https://cdtmqkaxjoslteoodoou.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX_REQ = 5;
const ipHits = new Map();

function checkRateLimit(req) {
  const ip =
    String(req.headers?.["cf-connecting-ip"] || req.headers?.["x-forwarded-for"] || req.socket?.remoteAddress || "unknown")
      .split(",")[0]
      .trim();
  const now = Date.now();
  const entry = ipHits.get(ip) || { count: 0, resetAt: now + RATE_WINDOW_MS };
  if (now > entry.resetAt) {
    entry.count = 0;
    entry.resetAt = now + RATE_WINDOW_MS;
  }
  entry.count += 1;
  ipHits.set(ip, entry);
  return entry.count <= RATE_MAX_REQ;
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "POST, OPTIONS");
  if (cors.handled) return;

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  if (!checkRateLimit(req)) {
    return res.status(429).json({ ok: false, error: "Too many submissions. Please try again later." });
  }

  const SUPABASE_URL = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  // Strictly use ANON key for public lead form — NEVER SUPABASE_SERVICE_ROLE_KEY
  const SUPABASE_KEY = process.env.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_ANON_KEY;

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

    const full_name = String(body.full_name || body.name || "").trim().slice(0, 120);
    const whatsapp_number = String(body.whatsapp_number || body.phone || "").trim().slice(0, 30);
    const service_type = String(body.service_type || body.service || "").trim().slice(0, 100);
    const desc =
      (String(body.project_description || body["مشروع_وصف"] || body.details || "").trim() || "استشارة مبدئية").slice(0, 1500);

    // Public form can only set public sources (blocks crm_manual spoofing)
    const allowedSources = ["website", "landing_page"];
    const source = allowedSources.includes(body.source) ? body.source : "website";

    if (!full_name || !whatsapp_number || !service_type) {
      return res.status(400).json({
        ok: false,
        error: "الحقول المطلوبة ناقصة: full_name, whatsapp_number, service_type",
      });
    }
    if (!/^[+\d\s()-]{6,30}$/.test(whatsapp_number)) {
      return res.status(400).json({ ok: false, error: "صيغة رقم الواتساب غير صالحة." });
    }

    const response = await fetch(`${SUPABASE_URL}/rest/v1/leads`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Prefer: "return=minimal",
      },
      body: JSON.stringify({
        full_name,
        whatsapp_number,
        service_type,
        project_description: desc,
        "مشروع_وصف": desc,
        source,
      }),
    });

    if (!response.ok) {
      return res.status(502).json({
        ok: false,
        error: "تعذر حفظ البيانات حالياً، يرجى المحاولة مرة أخرى.",
      });
    }

    return res.status(201).json({ ok: true });
  } catch (_) {
    return res.status(500).json({
      ok: false,
      error: "Unexpected server error",
    });
  }
}
