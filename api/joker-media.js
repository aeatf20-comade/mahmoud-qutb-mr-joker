// ============================================================================
// 🎬 API Route: GET/POST /api/joker-media
// نظام إدارة الفيديوهات والوسائط الذكي (Smart Video & Asset Manager)
// 1) فحص وعرض كل الفيديوهات والوسائط الحالية في الموقع (index.html, landing.html, assets/)
// 2) رفع الفيديوهات والصور الكبيرة إلى Supabase Storage (Bucket: joker-media) أو التخزين المحلي
// 3) استبدال/حذف الفيديو القديم وإدراج مشغل الفيديو الجديد تلقائياً في الصفحة مع نسخة احتياطية
// 🔒 حماية صارمة: لا يلمس api/joker-voice.js أو أي ملف صوت نهائياً
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { applyStrictCors, requireAdminSecret } from "./_guard.js";

const DEFAULT_SB_URL = (process.env.SUPABASE_URL || "https://cdtmqkaxjoslteoodoou.supabase.co").replace(/\/$/, "");
const DEFAULT_SB_KEY =
  process.env.SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNkdG1xa2F4am9zbHRlb29kb291Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4MTA0MzcsImV4cCI6MjExMTM4NjQzN30.VkmJd2WxxHwTPM-ne5xwnHQfN0poiP-paEMNH_pFLcY";

const MEDIA_BUCKET = process.env.SUPABASE_MEDIA_BUCKET || "joker-media";
const ALLOWED_HTML_TARGETS = ["index.html", "landing.html", "crm.html", "meeting.html"];

function isWritableLocalEnv() {
  if (process.env.LOCAL_DEV_SERVER === "1") return true;
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) return false;
  try {
    const p = path.join(process.cwd(), ".media_write_probe");
    fs.writeFileSync(p, "ok");
    fs.unlinkSync(p);
    return true;
  } catch (_) {
    return false;
  }
}

function scanVideosInProject(root) {
  const found = [];
  for (const rel of ALLOWED_HTML_TARGETS) {
    const full = path.join(root, rel);
    if (!fs.existsSync(full)) continue;
    const html = fs.readFileSync(full, "utf8");
    const vidRe = /<(?:video|source|iframe)[^>]+src=["']([^"']+)["'][^>]*>/gi;
    let m;
    while ((m = vidRe.exec(html)) !== null) {
      const src = m[1];
      if (/\.(mp4|webm|mov|m4v)(\?|$)/i.test(src) || /youtube\.com|youtu\.be|vimeo\.com|supabase\.co\/storage/i.test(src)) {
        found.push({ file: rel, src, tag: m[0].slice(0, 140) });
      }
    }
  }
  const assetsDir = path.join(root, "assets");
  const localFiles = [];
  if (fs.existsSync(assetsDir)) {
    const walk = (d) => {
      for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
        const f = path.join(d, ent.name);
        if (ent.isDirectory()) walk(f);
        else if (/\.(mp4|webm|mov|png|jpg|jpeg|webp)$/i.test(ent.name)) {
          let size = 0;
          try { size = fs.statSync(f).size; } catch (_) {}
          localFiles.push({
            path: path.relative(root, f).replace(/\\/g, "/"),
            sizeKB: Math.round(size / 1024),
          });
        }
      }
    };
    walk(assetsDir);
  }
  return { embeddedVideos: found, localAssets: localFiles.slice(0, 80) };
}

function buildResponsiveVideoPlayer(url, title = "فيديو تعريفي — Mahmoud Qutb Systems") {
  const rawUrl = String(url || "").trim();
  if (!/^(https?:\/\/|\/|assets\/)/i.test(rawUrl) || /["'<>]/.test(rawUrl)) {
    throw new Error("Unsafe video URL blocked");
  }
  const safeUrl = rawUrl;
  const safeTitle = String(title || "Video").replace(/[<>"]/g, "");
  // دعم روابط YouTube تلقائياً
  const ytMatch = safeUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
  if (ytMatch) {
    return `<div class="joker-managed-video" style="position:relative;padding-bottom:56.25%;height:0;overflow:hidden;border-radius:16px;border:1px solid rgba(34,211,238,0.35);background:#050b16;"><iframe src="https://www.youtube.com/embed/${ytMatch[1]}" title="${safeTitle}" style="position:absolute;top:0;left:0;width:100%;height:100%;border:0;" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`;
  }
  return `<video class="joker-managed-video" controls playsinline preload="metadata" style="width:100%;border-radius:16px;border:1px solid rgba(34,211,238,0.35);background:#050b16;" title="${safeTitle}"><source src="${safeUrl}" type="video/mp4" />متصفحك لا يدعم تشغيل الفيديو.</video>`;
}

const ALLOWED_MEDIA_MIMES = new Set([
  "video/mp4",
  "video/webm",
  "image/png",
  "image/jpeg",
  "image/webp",
  "audio/mpeg",
  "audio/wav",
]);
const MAX_MEDIA_BYTES = 15 * 1024 * 1024; // 15 MB cap

async function uploadToSupabaseStorage(fileName, mimeType, buffer, authHeader) {
  // Never fall back to SUPABASE_SERVICE_ROLE_KEY for request uploads
  const token = String(authHeader || "").replace(/^Bearer\s+/i, "").trim() || DEFAULT_SB_KEY;
  const safeName = `${Date.now()}_${String(fileName || "media.mp4").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const uploadUrl = `${DEFAULT_SB_URL}/storage/v1/object/${MEDIA_BUCKET}/${safeName}`;

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      apikey: DEFAULT_SB_KEY,
      Authorization: `Bearer ${token}`,
      "Content-Type": mimeType || "application/octet-stream",
      "x-upsert": "true",
    },
    body: buffer,
  });

  if (res.ok) {
    const publicUrl = `${DEFAULT_SB_URL}/storage/v1/object/public/${MEDIA_BUCKET}/${safeName}`;
    return { ok: true, storedIn: "supabase_storage", bucket: MEDIA_BUCKET, path: safeName, publicUrl };
  }
  const errTxt = await res.text().catch(() => "");
  return { ok: false, status: res.status, error: errTxt.slice(0, 220) };
}

export default async function handler(req, res) {
  const cors = applyStrictCors(req, res, "GET, POST, OPTIONS");
  if (cors.handled) return;
  if (!requireAdminSecret(req, res)) return;

  const root = process.cwd();
  const writable = isWritableLocalEnv();
  const authHeader = req.headers.authorization || "";

  if (req.method === "GET") {
    const scan = scanVideosInProject(root);
    return res.status(200).json({
      ok: true,
      writable,
      bucket: MEDIA_BUCKET,
      ...scan,
    });
  }

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
    const action = String(body.action || "").trim();

    if (action === "upload_asset") {
      const fileName = String(body.fileName || "video.mp4").trim();
      const mimeType = String(body.mimeType || "video/mp4").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_MEDIA_MIMES.has(mimeType)) {
        return res.status(400).json({ ok: false, error: `Unsupported media MIME type: ${mimeType}` });
      }
      const b64 = String(body.base64Data || "").replace(/^data:[^;]+;base64,/, "").trim();
      if (!b64) return res.status(400).json({ ok: false, error: "base64Data مطلوب لرفع الملف." });
      const buffer = Buffer.from(b64, "base64");
      if (buffer.length > MAX_MEDIA_BYTES) {
        return res.status(413).json({ ok: false, error: "File exceeds 15 MB limit." });
      }

      // 1) Try Supabase Storage first
      const sbRes = await uploadToSupabaseStorage(fileName, mimeType, buffer, authHeader);
      if (sbRes.ok) return res.status(200).json(sbRes);

      // 2) Fallback: save locally in assets/media/ when running on local dev-server
      if (writable) {
        const safeName = `${Date.now()}_${fileName.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const dir = path.join(root, "assets", "media");
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, safeName), buffer);
        return res.status(200).json({
          ok: true,
          storedIn: "local_assets",
          path: `assets/media/${safeName}`,
          publicUrl: `assets/media/${safeName}`,
          supabaseNote: sbRes.error || `Bucket '${MEDIA_BUCKET}' يحتاج إنشاءه كـ Public Bucket في Supabase Storage.`,
        });
      }

      return res.status(422).json({
        ok: false,
        error: `تعذر الرفع على Supabase Storage (${sbRes.status || ""}): ${sbRes.error || "تأكد من وجود Public Bucket باسم joker-media في Supabase Storage أو الصق رابط الفيديو المباشر."}`,
      });
    }

    if (action === "replace_video") {
      const targetFile = String(body.targetFile || "index.html").trim();
      if (!ALLOWED_HTML_TARGETS.includes(targetFile)) {
        return res.status(400).json({ ok: false, error: `الملف المستهدف غير مسموح: ${targetFile}` });
      }
      const oldVideoSrc = String(body.oldVideoSrc || "").trim();
      const newVideoUrl = String(body.newVideoUrl || "").trim();
      const newTitle = String(body.newTitle || "فيديو عرض النظام — Mahmoud Qutb Systems").trim();
      const deleteOldFile = body.deleteOldFile === true;

      if (!newVideoUrl && !oldVideoSrc) {
        return res.status(400).json({ ok: false, error: "أدخل رابط الفيديو الجديد أو الفيديو القديم المراد حذفه." });
      }
      if (!writable) {
        return res.status(200).json({
          ok: true,
          mode: "cloud_preview_snippet",
          playerHtml: newVideoUrl ? buildResponsiveVideoPlayer(newVideoUrl, newTitle) : "",
          summaryAr: "تم تجهيز كود مشغل الفيديو الجديد بنجاح! شغّل dev-server.mjs محلياً لتعديل الملف وحذف الفيديو القديم والنشر التلقائي على Vercel.",
        });
      }

      const full = path.join(root, targetFile);
      if (!fs.existsSync(full)) return res.status(404).json({ ok: false, error: `الملف غير موجود: ${targetFile}` });
      const original = fs.readFileSync(full, "utf8");

      // Backup before modifying
      const bakDir = path.join(root, ".evolve-backups");
      fs.mkdirSync(bakDir, { recursive: true });
      const bakPath = path.join(bakDir, `${targetFile}.${Date.now()}.bak`);
      fs.writeFileSync(bakPath, original, "utf8");

      let updated = original;
      let replaced = false;
      const newPlayer = newVideoUrl ? buildResponsiveVideoPlayer(newVideoUrl, newTitle) : "";

      if (oldVideoSrc && updated.includes(oldVideoSrc)) {
        if (newVideoUrl) {
          // استبدال الرابط مباشرة داخل الوسم الموجود
          updated = updated.split(oldVideoSrc).join(newVideoUrl);
          replaced = true;
        } else {
          // حذف كتلة <video> كاملة تحتوي على oldVideoSrc
          const escaped = oldVideoSrc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const blockRe = new RegExp(`<video[\\s\\S]*?${escaped}[\\s\\S]*?<\\/video>`, "i");
          if (blockRe.test(updated)) {
            updated = updated.replace(blockRe, "");
            replaced = true;
          }
        }
      } else if (newPlayer) {
        // لو لم يُحدد فيديو قديم: أدرج مشغل الفيديو الجديد في قسم الـ portfolio أو قبل الفوتر
        if (/<section[^>]+id=["']portfolio["'][^>]*>/i.test(updated)) {
          updated = updated.replace(
            /(<section[^>]+id=["']portfolio["'][^>]*>[\s\S]*?<div class="container">)/i,
            `$1\n      <div style="margin:18px 0;">${newPlayer}</div>`
          );
          replaced = true;
        } else if (/<\/main>/i.test(updated)) {
          updated = updated.replace(/<\/main>/i, `  <div class="container" style="margin:24px auto;">${newPlayer}</div>\n  </main>`);
          replaced = true;
        }
      }

      if (!replaced) {
        return res.status(422).json({ ok: false, error: "لم يتم العثور على موضع الفيديو القديم داخل الصفحة." });
      }

      fs.writeFileSync(full, updated, "utf8");

      // حذف الملف القديم غير المستخدم بأمان فقط إذا كان داخل مجلد assets/
      let deletedOldAsset = false;
      if (deleteOldFile && oldVideoSrc && !/^https?:\/\//i.test(oldVideoSrc)) {
        const cleanOld = oldVideoSrc.replace(/^\/+/, "");
        const oldFull = path.resolve(root, cleanOld);
        const assetsRoot = path.resolve(root, "assets");
        if (oldFull.startsWith(assetsRoot) && fs.existsSync(oldFull)) {
          fs.unlinkSync(oldFull);
          deletedOldAsset = true;
        }
      }

      return res.status(200).json({
        ok: true,
        targetFile,
        oldVideoSrc,
        newVideoUrl,
        deletedOldAsset,
        backupPath: path.relative(root, bakPath),
        summaryAr: newVideoUrl
          ? `تم استبدال/إدراج الفيديو الجديد في ${targetFile} بنجاح${deletedOldAsset ? " وحذف ملف الفيديو القديم غير المستخدم" : ""}!`
          : `تم حذف الفيديو القديم من ${targetFile} بنجاح!`,
      });
    }

    return res.status(400).json({ ok: false, error: `Unknown media action: ${action}` });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "Media Manager error" });
  }
}
