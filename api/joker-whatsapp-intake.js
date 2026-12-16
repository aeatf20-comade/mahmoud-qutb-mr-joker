// ============================================================================
// 📥 POST / GET /api/joker-whatsapp-intake
// يستلم أحدث صورة مستخرجة من واتساب ويب (message-in أو message-out خاصة شات (You))
// ويحفظها محلياً في uploads/whatsapp-latest.<ext> + uploads/whatsapp-latest.json
// لتمريرها فوراً إلى محرك التصميم والهندسة (api/joker-engineer.js / Gemini Vision)
// ============================================================================
import fs from "node:fs";
import path from "node:path";
import { verifyJokerRequest } from "./_guard.js";

const MAX_WA_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB cap

const UPLOADS_DIR = path.join(process.cwd(), "uploads");
const INBOX_DIR = path.join(UPLOADS_DIR, "whatsapp-inbox");
const META_PATH = path.join(UPLOADS_DIR, "whatsapp-latest.json");

function ensureUploadsDir() {
  if (!fs.existsSync(INBOX_DIR)) {
    fs.mkdirSync(INBOX_DIR, { recursive: true });
  }
}

function extFromMime(mime) {
  const m = String(mime || "image/jpeg").toLowerCase();
  if (m.includes("png")) return "png";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  return "jpg";
}

export default async function handler(req, res) {
  if (!verifyJokerRequest(req, res)) return;

  try {
    if (req.method === "GET") {
      if (!fs.existsSync(META_PATH)) {
        return res.status(200).json({ ok: false, hasImage: false, error: "لم يتم استلام أي صورة من واتساب ويب بعد." });
      }
      const meta = JSON.parse(fs.readFileSync(META_PATH, "utf8"));
      const { filePath: _hiddenPath, ...safeMeta } = meta || {};
      return res.status(200).json({ ok: true, hasImage: Boolean(safeMeta?.imageBase64), ...safeMeta });
    }

    if (req.method === "POST") {
      const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
      let rawBase64 = String(body.imageBase64 || body.dataUrl || "").trim();
      let mimeType = String(body.mimeType || "image/jpeg").trim();

      if (!rawBase64) {
        return res.status(400).json({ ok: false, error: "imageBase64 مطلوب." });
      }

      const dataUrlMatch = rawBase64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
      if (dataUrlMatch) {
        mimeType = dataUrlMatch[1];
        rawBase64 = dataUrlMatch[2];
      }

      const buf = Buffer.from(rawBase64, "base64");
      if (!buf.length) {
        return res.status(400).json({ ok: false, error: "بيانات الصورة غير صالحة." });
      }
      if (buf.length > MAX_WA_IMAGE_BYTES) {
        return res.status(413).json({ ok: false, error: "حجم الصورة يتجاوز الحد الأقصى (8MB)." });
      }
      if (!/^image\/(jpeg|jpg|png|webp|gif)$/i.test(mimeType)) {
        return res.status(400).json({ ok: false, error: "نوع الصورة غير مدعوم." });
      }

      ensureUploadsDir();
      const ext = extFromMime(mimeType);
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const fileName = `wa-design-${stamp}.${ext}`;
      const fullPath = path.join(INBOX_DIR, fileName);
      const relativePath = `./uploads/whatsapp-inbox/${fileName}`;
      fs.writeFileSync(fullPath, buf);

      const record = {
        receivedAt: new Date().toISOString(),
        chatTitle: String(body.chatTitle || "Message yourself (+20 11 46132295 (You))").slice(0, 160),
        isSelfChat: Boolean(body.isSelfChat),
        messageClass: String(body.messageClass || "message-out").slice(0, 40),
        caption: String(body.caption || "").slice(0, 1000),
        source: String(body.source || "whatsapp-web").slice(0, 60),
        mimeType,
        bytes: buf.length,
        width: Number(body.width || 0),
        height: Number(body.height || 0),
        fileName,
        relativePath,
        url: `/uploads/whatsapp-inbox/${fileName}?t=${Date.now()}`,
        filePath: fullPath,
        imageBase64: rawBase64,
      };

      fs.writeFileSync(META_PATH, JSON.stringify(record, null, 2), "utf8");

      return res.status(200).json({
        ok: true,
        saved: true,
        url: record.url,
        fileName,
        relativePath,
        bytes: buf.length,
        mimeType,
        chatTitle: record.chatTitle,
        messageClass: record.messageClass,
        caption: record.caption,
        receivedAt: record.receivedAt,
      });
    }

    return res.status(405).json({ ok: false, error: "Method not allowed" });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err?.message || "WhatsApp intake error" });
  }
}
