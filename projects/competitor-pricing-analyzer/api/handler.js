// ============================================================================
// Full-Stack Serverless API Handler — competitor-pricing-analyzer
// Route: GET / POST /projects/competitor-pricing-analyzer/api/handler (or /api/handler on Vercel)
// Connects to Supabase (competitor_pricing_analyzer_records) when SUPABASE_URL & SUPABASE_ANON_KEY are set,
// with automatic local JSON persistence fallback in data/records.json.
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "..", "data", "records.json");
const TABLE_NAME = "competitor_pricing_analyzer_records";

function readLocalRecords() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (_) {}
  return [];
}

function writeLocalRecords(records) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(records.slice(0, 200), null, 2), "utf8");
}

export default async function handler(req, res) {
  const allowedOrigins = String(process.env.ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000,https://mahmoud-qutb.vercel.app,https://mahmoud-qutb-systems.vercel.app")
    .split(",").map((s) => s.trim().replace(/\/$/, "")).filter(Boolean);
  const reqOrigin = String(req.headers?.origin || "").trim().replace(/\/$/, "");
  if (reqOrigin && allowedOrigins.includes(reqOrigin)) {
    res.setHeader("Access-Control-Allow-Origin", reqOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(reqOrigin && !allowedOrigins.includes(reqOrigin) ? 403 : 204).end();
  if (reqOrigin && !allowedOrigins.includes(reqOrigin)) return res.status(403).json({ ok: false, error: "CORS Origin Not Allowed" });

  const sbUrl = String(process.env.SUPABASE_URL || "").replace(/\/$/, "");
  const sbKey = String(process.env.SUPABASE_ANON_KEY || "");

  if (req.method === "GET") {
    if (sbUrl && sbKey) {
      try {
        const r = await fetch(`${sbUrl}/rest/v1/${TABLE_NAME}?select=*&order=created_at.desc&limit=50`, {
          headers: { apikey: sbKey, Authorization: req.headers?.authorization || `Bearer ${sbKey}` },
          signal: AbortSignal.timeout(3500),
        });
        if (r.ok) {
          const items = await r.json();
          return res.status(200).json({ ok: true, project: "competitor-pricing-analyzer", source: "supabase", count: items.length, items });
        }
      } catch (_) {}
    }
    const items = readLocalRecords();
    return res.status(200).json({ ok: true, project: "competitor-pricing-analyzer", source: "local_json", count: items.length, items });
  }

  if (req.method === "POST") {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const title = String(body.title || body.name || "").trim();
    if (!title) {
      return res.status(400).json({ ok: false, error: "الحقل title مطلوب لإنشاء سجل جديد." });
    }
    const record = {
      title: title.slice(0, 200),
      status: ["active", "pending", "completed", "archived"].includes(body.status) ? body.status : "active",
      amount: Number.isFinite(Number(body.amount)) ? Number(body.amount) : 0,
      payload: body.payload && typeof body.payload === "object" ? body.payload : {},
    };

    if (sbUrl && sbKey) {
      try {
        const r = await fetch(`${sbUrl}/rest/v1/${TABLE_NAME}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Prefer: "return=representation",
            apikey: sbKey,
            Authorization: req.headers?.authorization || `Bearer ${sbKey}`,
          },
          body: JSON.stringify(record),
          signal: AbortSignal.timeout(4000),
        });
        if (r.ok) {
          const rows = await r.json().catch(() => []);
          return res.status(201).json({ ok: true, source: "supabase", item: rows[0] || record });
        }
      } catch (_) {}
    }

    const items = readLocalRecords();
    const localItem = { id: items.length ? (Number(items[0].id) || items.length) + 1 : 1, ...record, created_at: new Date().toISOString() };
    items.unshift(localItem);
    writeLocalRecords(items);
    return res.status(201).json({ ok: true, source: "local_json", item: localItem });
  }

  return res.status(405).json({ ok: false, error: "Method not allowed" });
}
