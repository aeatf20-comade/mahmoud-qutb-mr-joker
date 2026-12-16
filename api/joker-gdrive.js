// ============================================================================
// ☁️ Local API Route: /api/joker-gdrive
// ربط القراءة والرفع المباشر مع Google Drive API v3 لحساب aeatf20@gmail.com
// يقرأ credentials.json (Service Account) أو متغيرات OAuth2 من البيئة دون أي حزم خارجية
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { applyStrictCors, requireLocalExecutionEnv, requireAdminSecret, isBlockedSecretPath } from "./_guard.js";
import { ROOT_DIR } from "./_shared.js";
const DEFAULT_CREDS_PATH = process.env.GDRIVE_CREDENTIALS_PATH || path.join(ROOT_DIR, "credentials.json");
const DNA_PATH = path.join(ROOT_DIR, "Founder_DNA.json");

function getPrimaryDriveAccount() {
  try {
    if (fs.existsSync(DNA_PATH)) {
      const dna = JSON.parse(fs.readFileSync(DNA_PATH, "utf8"));
      return dna.primary_google_account || "aeatf20@gmail.com";
    }
  } catch (_) {}
  return "aeatf20@gmail.com";
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getGoogleDriveAccessToken() {
  const clientId = String(process.env.GDRIVE_CLIENT_ID || "").trim();
  const clientSecret = String(process.env.GDRIVE_CLIENT_SECRET || "").trim();
  const refreshToken = String(process.env.GDRIVE_REFRESH_TOKEN || "").trim();

  if (clientId && clientSecret && refreshToken) {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });
    const d = await r.json();
    if (!r.ok || !d.access_token) throw new Error(d.error_description || d.error || "OAuth2 refresh failed");
    return { accessToken: d.access_token, authType: "oauth2_refresh_token", serviceEmail: getPrimaryDriveAccount() };
  }

  if (!fs.existsSync(DEFAULT_CREDS_PATH)) {
    throw new Error(`MISSING_CREDENTIALS: ملف ${DEFAULT_CREDS_PATH} غير موجود بعد.`);
  }

  const creds = JSON.parse(fs.readFileSync(DEFAULT_CREDS_PATH, "utf8"));
  if (!creds.client_email || !creds.private_key) {
    throw new Error("INVALID_CREDENTIALS: ملف credentials.json لا يحتوي على client_email و private_key.");
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: creds.client_email,
      scope: "https://www.googleapis.com/auth/drive",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );
  const unsigned = `${header}.${claim}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(unsigned);
  const sig = base64UrlEncode(signer.sign(creds.private_key));

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${sig}`,
    }),
  });
  const tokenJson = await res.json();
  if (!res.ok || !tokenJson.access_token) {
    throw new Error(tokenJson.error_description || tokenJson.error || "Service Account JWT exchange failed");
  }
  return { accessToken: tokenJson.access_token, authType: "service_account", serviceEmail: creds.client_email };
}

async function listDriveFolderFiles(folderId, accessToken) {
  const q = folderId ? `'${folderId}' in parents and trashed = false` : "trashed = false";
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent("files(id,name,mimeType,size,modifiedTime,webViewLink)")}&pageSize=50`;
  const r = await fetch(url, { headers: { Authorization: `Bearer ${accessToken}` } });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message || `Drive list HTTP ${r.status}`);
  return d.files || [];
}

async function uploadFileToDrive({ filePath, fileName, folderId, mimeType, accessToken }) {
  if (!fs.existsSync(filePath)) throw new Error(`File not found: ${filePath}`);
  const meta = { name: fileName || path.basename(filePath), ...(folderId ? { parents: [folderId] } : {}) };
  const fileBytes = fs.readFileSync(filePath);
  const boundary = `joker_drive_${Date.now()}`;
  const headPart = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mimeType || "application/octet-stream"}\r\n\r\n`,
    "utf8"
  );
  const tailPart = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const body = Buffer.concat([headPart, fileBytes, tailPart]);

  const r = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
      "Content-Length": String(body.length),
    },
    body,
  });
  const d = await r.json();
  if (!r.ok) throw new Error(d?.error?.message || `Drive upload HTTP ${r.status}`);
  return d;
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireLocalExecutionEnv(res)) return;
  if (!requireAdminSecret(req, res)) return;

  try {
    const body = req.method === "POST" ? (typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}) : req.query || {};
    const action = String(body.action || (req.method === "GET" ? "status" : "list_files")).trim();
    const folderId = String(body.folderId || process.env.GDRIVE_FOLDER_ID || "").trim();

    if (action === "status") {
      return res.status(200).json({
        ok: true,
        primaryGoogleAccount: getPrimaryDriveAccount(),
        credentialsFileExpected: DEFAULT_CREDS_PATH,
        credentialsExists: fs.existsSync(DEFAULT_CREDS_PATH),
        oauthRefreshConfigured: Boolean(process.env.GDRIVE_CLIENT_ID && process.env.GDRIVE_CLIENT_SECRET && process.env.GDRIVE_REFRESH_TOKEN),
        folderIdConfigured: Boolean(folderId),
      });
    }

    const auth = await getGoogleDriveAccessToken();
    if (action === "list_files") {
      const files = await listDriveFolderFiles(folderId, auth.accessToken);
      return res.status(200).json({ ok: true, authType: auth.authType, serviceEmail: auth.serviceEmail, count: files.length, files });
    }

    if (action === "upload_file") {
      const targetPath = String(body.filePath || "").trim();
      const allowedRoot = path.resolve(ROOT_DIR);
      const resolved = path.resolve(targetPath);
      if (!targetPath || (resolved !== allowedRoot && !resolved.startsWith(allowedRoot + path.sep))) {
        return res.status(400).json({ ok: false, error: "filePath خارج نطاق المشروع المسموح به." });
      }
      const relNorm = path.relative(allowedRoot, resolved).replace(/\\/g, "/");
      if (isBlockedSecretPath(relNorm, { blockSystemCore: true })) {
        return res.status(403).json({ ok: false, error: "محظور رفع الملفات السرية أو ملفات النظام." });
      }
      const safeMime = String(body.mimeType || "application/octet-stream").replace(/[\r\n]/g, "").trim();
      const uploaded = await uploadFileToDrive({
        filePath: resolved,
        fileName: String(body.fileName || path.basename(resolved)).replace(/[\r\n"]/g, ""),
        folderId: String(folderId || "").replace(/'/g, "\\'"),
        mimeType: safeMime,
        accessToken: auth.accessToken,
      });
      return res.status(200).json({ ok: true, uploaded });
    }

    return res.status(400).json({ ok: false, error: `Unknown action: ${action}` });
  } catch (err) {
    const msg = String(err?.message || err);
    const code = msg.startsWith("MISSING_CREDENTIALS") ? 412 : 500;
    return res.status(code).json({
      ok: false,
      error: msg,
      primaryGoogleAccount: getPrimaryDriveAccount(),
      credentialsFileExpected: DEFAULT_CREDS_PATH,
    });
  }
}
