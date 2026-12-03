// Vercel Serverless API Route: POST /api/leads
// يستقبل بيانات نموذج الموقع ويحفظها مباشرة في جدول public.leads داخل Supabase

const DEFAULT_SUPABASE_URL = "https://cdtmqkaxjoslteoodoou.supabase.co";
const DEFAULT_SUPABASE_ANON_KEY =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ ok: false, error: "Method not allowed. Use POST." });
  }

  const SUPABASE_URL = (process.env.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/$/, "");
  const SUPABASE_KEY =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    DEFAULT_SUPABASE_ANON_KEY;

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});

    const full_name = String(body.full_name || body.name || "").trim();
    const whatsapp_number = String(body.whatsapp_number || body.phone || "").trim();
    const service_type = String(body.service_type || body.service || "").trim();
    const desc =
      String(body.project_description || body["مشروع_وصف"] || body.details || "").trim() ||
      "استشارة مبدئية";

    const allowedSources = ["website", "landing_page", "crm_manual"];
    const source = allowedSources.includes(body.source) ? body.source : "website";

    if (!full_name || !whatsapp_number || !service_type) {
      return res.status(400).json({
        ok: false,
        error: "الحقول المطلوبة ناقصة: full_name, whatsapp_number, service_type",
      });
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
      const errData = await response.json().catch(() => null);
      return res.status(response.status).json({
        ok: false,
        error: errData?.message || errData?.error || "Supabase insert failed",
      });
    }

    return res.status(201).json({ ok: true });
  } catch (err) {
    return res.status(500).json({
      ok: false,
      error: err?.message || "Unexpected server error",
    });
  }
}
