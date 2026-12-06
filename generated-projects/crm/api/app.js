// Vercel Serverless API: /api/app.js — CRM شركة عقارات وتطوير عقاري (شركة عقارات وتطوير عقاري)
export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(200).end();

  const SUPABASE_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || "";
  const table = String(req.query?.table || "leads").replace(/[^a-z0-9_]/gi, "");

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(200).json({ ok: true, mode: "local_demo", table, data: [] });
  }

  try {
    const headers = {
      "Content-Type": "application/json",
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      Prefer: "return=representation",
    };

    if (req.method === "GET") {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&order=created_at.desc&limit=100`, { headers });
      const data = await r.json();
      return res.status(r.status).json({ ok: r.ok, data });
    }

    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    if (req.method === "POST") {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, { method: "POST", headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => null);
      return res.status(r.status).json({ ok: r.ok, data });
    }

    if (req.method === "PATCH" && req.query?.id) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(req.query.id)}`, { method: "PATCH", headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => null);
      return res.status(r.status).json({ ok: r.ok, data });
    }

    if (req.method === "DELETE" && req.query?.id) {
      const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(req.query.id)}`, { method: "DELETE", headers });
      return res.status(r.status).json({ ok: r.ok });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Server error" });
  }
}