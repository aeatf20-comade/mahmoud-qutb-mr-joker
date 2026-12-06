// ============================================================================
// 🃏 Local Development Server for Mahmoud Qutb CRM & Mr. Joker AI (Windows-Safe)
// Replaces `vercel dev` when Windows symlink permissions block Vercel builders.
// Usage: npm run dev   (serves http://localhost:3000 with cleanUrls + /api/*)
// ============================================================================
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
process.env.LOCAL_DEV_SERVER = "1";
const PORT = Number(process.env.PORT || 3000);
const PROD_ORIGIN = "https://mahmoud-qutb-systems.vercel.app";

// Load .env.local or .env if present (ignoring Vercel "[SENSITIVE]" placeholders)
for (const envFile of [".env.local", ".env"]) {
  const full = path.join(__dirname, envFile);
  if (fs.existsSync(full)) {
    const lines = fs.readFileSync(full, "utf8").split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let val = trimmed.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (val && val !== "[SENSITIVE]" && !process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".sql": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
};

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function enhanceResponse(res) {
  res.status = function (code) {
    res.statusCode = code;
    return res;
  };
  res.json = function (obj) {
    if (!res.headersSent) res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(obj));
    return res;
  };
  res.send = function (payload) {
    if (Buffer.isBuffer(payload)) {
      res.end(payload);
    } else if (typeof payload === "object" && payload !== null) {
      if (!res.headersSent) res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify(payload));
    } else {
      res.end(String(payload ?? ""));
    }
    return res;
  };
  return res;
}

async function proxyToProduction(req, res, rawBody) {
  const targetUrl = `${PROD_ORIGIN}${req.url}`;
  const headers = { "User-Agent": "MrJokerLocalDevProxy/1.0" };
  if (req.headers["content-type"]) headers["Content-Type"] = req.headers["content-type"];
  const upstream = await fetch(targetUrl, {
    method: req.method,
    headers,
    body: req.method !== "GET" && req.method !== "HEAD" && rawBody.length ? rawBody : undefined,
  });
  res.statusCode = upstream.status;
  for (const h of ["content-type", "cache-control", "x-voice-model", "x-voice-fallback", "x-voice-tier"]) {
    const v = upstream.headers.get(h);
    if (v) res.setHeader(h, v);
  }
  res.setHeader("Access-Control-Allow-Origin", "*");
  const buf = Buffer.from(await upstream.arrayBuffer());
  res.end(buf);
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedUrl = new URL(req.url, `http://localhost:${PORT}`);
    const pathname = decodeURIComponent(parsedUrl.pathname);

    // 1) Serverless API routes: /api/<name>
    if (pathname.startsWith("/api/")) {
      const apiName = pathname.replace(/^\/api\//, "").replace(/\.js$/, "");
      const apiPath = path.join(__dirname, "api", `${apiName}.js`);
      if (!fs.existsSync(apiPath)) {
        enhanceResponse(res).status(404).json({ ok: false, error: `API route not found: ${pathname}` });
        return;
      }

      const rawBody = await readRawBody(req);
      // /api/joker-evolve ALWAYS runs locally so it can create .bak + git commit + node --check + write files
      const needsGemini = apiName === "joker-brain" || apiName === "joker-voice" || apiName === "joker-engineer" || apiName === "joker-stt";
      if (needsGemini && !process.env.GEMINI_API_KEY && process.env.LOCAL_ONLY !== "1") {
        // Seamless proxy to live Vercel when GEMINI_API_KEY isn't stored locally
        try {
          await proxyToProduction(req, res, rawBody);
          return;
        } catch (_) {
          // Fall through to local free fallback if offline
        }
      }

      req.query = Object.fromEntries(parsedUrl.searchParams.entries());
      const contentType = String(req.headers["content-type"] || "");
      if (rawBody.length) {
        const textBody = rawBody.toString("utf8");
        if (contentType.includes("application/json")) {
          try {
            req.body = JSON.parse(textBody);
          } catch (_) {
            req.body = textBody;
          }
        } else {
          req.body = textBody;
        }
      } else {
        req.body = {};
      }

      const mod = await import(`${pathToFileURL(apiPath).href}?t=${fs.statSync(apiPath).mtimeMs}`);
      await mod.default(req, enhanceResponse(res));
      return;
    }

    // 2) Static files + cleanUrls (/crm -> crm.html, /landing -> landing.html)
    let relPath = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
    let filePath = path.join(__dirname, relPath);

    // Prevent path traversal
    if (!filePath.startsWith(__dirname)) {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }

    if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      if (fs.existsSync(`${filePath}.html`)) {
        filePath = `${filePath}.html`;
      } else if (fs.existsSync(path.join(filePath, "index.html"))) {
        filePath = path.join(filePath, "index.html");
      } else {
        res.statusCode = 404;
        res.setHeader("Content-Type", "text/plain; charset=utf-8");
        res.end(`404 Not Found: ${pathname}`);
        return;
      }
    }

    const ext = path.extname(filePath).toLowerCase();
    res.setHeader("Content-Type", MIME_TYPES[ext] || "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    console.error("[dev-server] Error:", err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ ok: false, error: err?.message || "Internal dev server error" }));
    }
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const keyMode = process.env.GEMINI_API_KEY
    ? "Local GEMINI_API_KEY (Free Tier)"
    : "Local Free Engines + Cloud Proxy for Gemini Studio";
  console.log(`\n🃏 Mr. Joker Local Server Ready!`);
  console.log(`   • Website: http://localhost:${PORT}/`);
  console.log(`   • CRM Hub: http://localhost:${PORT}/crm`);
  console.log(`   • Landing: http://localhost:${PORT}/landing`);
  console.log(`   • Command: http://localhost:${PORT}/command-center`);
  console.log(`   • Mode:    ${keyMode}\n`);
  import("./api/joker-remote.js")
    .then((mod) => { if (typeof mod.startRemoteCommandListener === "function") mod.startRemoteCommandListener(); })
    .catch((e) => console.warn("[Remote Listener]", e?.message || e));
});
