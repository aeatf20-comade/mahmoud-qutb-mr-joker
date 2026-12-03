// ============================================================================
// 🃏 Vercel Serverless API Route: POST/GET /api/joker-voice
// محرك الصوت المصري الطبيعي 100% والمجاني 100% لمستر جوكر
// Primary: Gemini 3.8 Free Tier Studio Egyptian Voice (ar-eg-concierge-6)
// Fallback: Microsoft Edge Free Egyptian Male Neural Voice (ar-EG-ShakirNeural) مع إعادة محاولة مضمونة
// ============================================================================
import crypto from "node:crypto";
import WebSocket from "ws";

const TRUSTED_CLIENT_TOKEN = "6A5AA1D4EAFF4E9FB37E23D68491D6F4";
const CHROMIUM_FULL_VERSION = "143.0.3650.75";
const CHROMIUM_MAJOR_VERSION = "143";
const SEC_MS_GEC_VERSION = `2-${CHROMIUM_FULL_VERSION}`;
const WIN_EPOCH = 11644473600;

const SHA256_INITIAL = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];
const SHA256_STATE = [
  0xfd9fbea2, 0x91243ce7, 0xbe499094, 0xcd2e1e0a,
  0x6c006f49, 0x04bd35ab, 0xfeb0a7e4, 0x03effbd2,
];
const SHA256_SCHEDULE = [
  0xeb24bf9e, 0x1558691f, 0xa0c09ee2, 0x0cfa32ba,
  0xa622ee8c, 0xd1dd9491, 0xc0dd25a0, 0xf9e70ab6,
  0xf0c31573, 0x7058ce4e, 0x7188e606, 0x00e5ab33,
  0xd258b060, 0x72766564,
];
const SHA256_ROUND_CONSTANTS = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];
const SHA256_ADJUSTMENT = 0xc9dc06a7;
const SHA256_BLOCK_CONSTANTS = [
  ...SHA256_ROUND_CONSTANTS.slice(0, 14),
  SHA256_ADJUSTMENT,
  ...SHA256_ROUND_CONSTANTS.slice(15),
];
const SHA256_SIGMA0_ADJUSTMENT = 0x059c0b80;
const SHA256_SIGMA1_ADJUSTMENT = 0x000b92c0;

const CS64_COEFFICIENTS = [
  [0xe82e91b1, 0xb32700d0],
  [0x44de24c6, 0x88dff51d],
  [0x3beb65bc, 0x29514038],
  [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5],
  [0x314ef5d5, 0x26e55f3c],
  [0xe92491b1, 0x607801c6],
  [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da],
  [0xda79fa60, 0x207cc464],
  [0xbed20560, 0x3c3c74f3],
  [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1],
  [0xcb49e3c6, 0xc5626167],
];
const CS64_FACTOR = 0x82893933;
const CS64_ADJUSTMENT0 = 0xf2f90b1a;
const CS64_ADJUSTMENT1 = 0x0b1a0000;

const u32 = (v) => v >>> 0;
const mul32 = (a, b) => Math.imul(a >>> 0, b >>> 0) >>> 0;
const add32 = (...vals) => {
  let s = 0;
  for (const v of vals) s = (s + (v >>> 0)) >>> 0;
  return s >>> 0;
};
const rotr = (v, n) => (((v >>> 0) >>> n) | ((v >>> 0) << (32 - n))) >>> 0;
const rol16 = (v) => (((v >>> 0) << 16) | ((v >>> 0) >>> 16)) >>> 0;
const sigma0 = (v) => (rotr(v, 7) ^ rotr(v, 18) ^ ((v >>> 0) >>> 3)) >>> 0;
const sigma1 = (v) => (rotr(v, 17) ^ rotr(v, 19) ^ ((v >>> 0) >>> 10)) >>> 0;

function sha256Rounds(state, words, firstRound = 0) {
  let [a, b, c, d, e, f, g, h] = state.map(u32);
  const constants = firstRound === 14 ? SHA256_BLOCK_CONSTANTS : SHA256_ROUND_CONSTANTS;
  for (let i = firstRound; i < 64; i++) {
    const s1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
    const ch = (g ^ (e & (f ^ g))) >>> 0;
    const t1 = add32(h, s1, ch, constants[i], words[i]);
    const s0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
    const maj = ((a & b) | (c & (a | b))) >>> 0;
    const t2 = add32(s0, maj);
    h = g;
    g = f;
    f = e;
    e = add32(d, t1);
    d = c;
    c = b;
    b = a;
    a = add32(t1, t2);
  }
  return [a, b, c, d, e, f, g, h];
}

function expandSha256Schedule(words, firstWord = 16) {
  for (let i = firstWord; i < 64; i++) {
    words[i] = add32(sigma1(words[i - 2]), words[i - 7], sigma0(words[i - 15]), words[i - 16]);
  }
}

function sha256Init(data7) {
  const words = new Array(14).fill(0);
  words.push(((data7[0] << 16) | (data7[1] << 8) | data7[2]) >>> 0);
  words.push(((data7[3] << 24) | (data7[4] << 16) | (data7[5] << 8) | data7[6]) >>> 0);
  for (let i = 16; i < 30; i++) {
    let val = SHA256_SCHEDULE[i - 16] >>> 0;
    if (i - 2 >= 14) {
      const s1 = sigma1(words[i - 2]);
      val = add32(val, i === 16 ? (s1 ^ SHA256_SIGMA1_ADJUSTMENT) >>> 0 : s1);
    }
    if (i - 7 >= 14) val = add32(val, words[i - 7]);
    if (i - 15 >= 14) {
      const s0 = sigma0(words[i - 15]);
      val = add32(val, i === 29 ? (s0 ^ SHA256_SIGMA0_ADJUSTMENT) >>> 0 : s0);
    }
    words.push(val);
  }
  words.push(
    add32(
      sigma1(words[28]),
      words[23],
      sigma0(words[15]),
      words[14],
      (SHA256_ADJUSTMENT - SHA256_ROUND_CONSTANTS[14]) >>> 0
    )
  );
  expandSha256Schedule(words, 31);
  const working = sha256Rounds(SHA256_STATE, words, 14);
  return SHA256_INITIAL.map((x, idx) => add32(x, working[idx]));
}

function sha256Digest(dataBuf) {
  const length = 57 + dataBuf.length;
  const tail = dataBuf.subarray(7);
  const padZeroCount = (((55 - length) % 64) + 64) % 64;
  const padded = Buffer.alloc(tail.length + 1 + padZeroCount + 8);
  tail.copy(padded, 0);
  padded[tail.length] = 0x80;
  padded.writeBigUInt64BE(BigInt(length * 8), padded.length - 8);

  let state = sha256Init(dataBuf.subarray(0, 7));
  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = new Array(16);
    for (let i = 0; i < 16; i++) {
      words[i] = padded.readUInt32BE(offset + i * 4);
    }
    expandSha256Schedule(words, 16);
    const working = sha256Rounds(state, words, 0);
    state = state.map((x, idx) => add32(x, working[idx]));
  }
  const out = Buffer.alloc(32);
  for (let i = 0; i < 8; i++) out.writeUInt32BE(state[i], i * 4);
  return out;
}

function wordsLe4Even(buf) {
  const rem = (4 - (buf.length % 4)) % 4;
  const padded = rem ? Buffer.concat([buf, Buffer.alloc(rem)]) : buf;
  const words = [];
  for (let i = 0; i < padded.length; i += 4) {
    words.push(padded.readUInt32LE(i));
  }
  if (words.length % 2 === 1) words.push(0);
  return words;
}

function cs64Digest(dataBuf, digestBuf) {
  const keyA = (digestBuf.readUInt32LE(0) | 1) >>> 0;
  const keyB = (digestBuf.readUInt32LE(4) | 1) >>> 0;
  const factors = [mul32(keyA, CS64_FACTOR), mul32(keyB, CS64_FACTOR)];
  const terms = CS64_COEFFICIENTS.map(([coeff], idx) => mul32(coeff, factors[idx % 2]));
  const offsets = CS64_COEFFICIENTS.map(([, off]) => off >>> 0);

  const inputWords = wordsLe4Even(Buffer.concat([Buffer.from([0]), dataBuf]));
  for (let idx = 0; idx < inputWords.length; idx++) {
    const word = inputWords[idx];
    let term = mul32(word, idx % 2 === 0 ? keyA : keyB);
    let offset = mul32(rol16(word), idx % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (idx === 0) {
      term = add32(term, mul32(CS64_ADJUSTMENT0, factors[0]));
      offset = add32(offset, CS64_ADJUSTMENT1);
    }
    terms.push(term);
    offsets.push(offset);
  }

  let swapAcc = 0,
    swapLast = 0,
    state = 0,
    acc = 0;
  for (let idx = 0; idx < terms.length; idx += 2) {
    const x = terms[idx],
      y = terms[idx + 1];
    let t = rol16(add32(offsets[idx], x));
    let q = mul32(t, 0x76f50f34);
    swapAcc = add32(swapAcc, add32(mul32(rol16(q), 0xc3efea97), q));

    t = rol16(add32(offsets[idx + 1], y));
    q = mul32(t, 0x1881ce3c);
    swapLast = add32(mul32(rol16(q), 0x35bd1ec9), q);
    swapAcc = add32(swapAcc, swapLast);

    state = add32(mul32(state, keyA), x);
    state = mul32(rol16(state), 0xcf98b111);
    state = mul32(rol16(state), 0x87085b9f);
    state = mul32(rol16(state), 0x12ceb96d);
    state = mul32(rol16(state), 0x257e1d83);
    acc = add32(acc, state);

    t = add32(mul32(state, keyB), y);
    t = mul32(rol16(t), 0xa27416f5);
    t = mul32(rol16(t), 0xd38396ff);
    state = mul32(rol16(mul32(rol16(t), 0x7c932b89)), 0xbfa49f69);
    acc = add32(acc, state);
  }
  const out = Buffer.alloc(8);
  out.writeUInt32LE((swapLast ^ state) >>> 0, 0);
  out.writeUInt32LE((swapAcc ^ acc) >>> 0, 4);
  return out.toString("hex").toUpperCase();
}

export function generateSecMsGecV2(unixSeconds) {
  let ticks = Math.floor(unixSeconds) + WIN_EPOCH;
  ticks -= ticks % 300;
  const ticks100ns = BigInt(ticks) * 10000000n;
  const strToHash = Buffer.from(`${ticks100ns.toString()}${TRUSTED_CLIENT_TOKEN}`, "ascii");
  const digest = sha256Digest(strToHash);
  const cs64 = cs64Digest(strToHash, digest);
  return `${cs64}-${digest.toString("hex").toUpperCase()}`;
}

// تحويل كل الكلمات الإنجليزية والرموز إلى نطق مصري طبيعي 100% بدون تكسير
const EN_TO_AR_MAP = [
  [/Mahmoud Qutb Systems/gi, "منظومة البشمهندس محمود قطب"],
  [/Mahmoud Qutb/gi, "البشمهندس محمود قطب"],
  [/Mr\.?\s*Joker/gi, "مستر جوكر"],
  [/Google Meet/gi, "جوجل ميت"],
  [/Live Boardroom/gi, "قاعة الاجتماع الحية"],
  [/SQL Schema/gi, "قواعد بيانات إس كيو إل"],
  [/Schema/gi, "سكيما"],
  [/PostgreSQL/gi, "بوستجريس"],
  [/MySQL/gi, "ماي إس كيو إل"],
  [/SQL/gi, "إس كيو إل"],
  [/RLS/gi, "صلاحيات الأمان"],
  [/Supabase/gi, "سوبابيز"],
  [/Vercel/gi, "فيرسل"],
  [/GitHub/gi, "جيت هاب"],
  [/Gemini/gi, "جيميني"],
  [/CRM/gi, "سي آر إم"],
  [/ERP/gi, "إي آر بي"],
  [/POS/gi, "كاشير ونقاط بيع"],
  [/SaaS/gi, "ساس"],
  [/APIs?/gi, "إيه بي آي"],
  [/PDF/gi, "بي دي إف"],
  [/ROI/gi, "العائد على الاستثمار"],
  [/MRR/gi, "الإيراد الشهري المتكرر"],
  [/ARR/gi, "الإيراد السنوي المتكرر"],
  [/CAC/gi, "تكلفة اكتساب العميل"],
  [/CLV/gi, "قيمة العميل"],
  [/AOV/gi, "متوسط قيمة الطلب"],
  [/KPIs?/gi, "مؤشرات الأداء"],
  [/Webhooks?/gi, "ويب هوك"],
  [/WebSockets?/gi, "ويب سوكيت"],
  [/HTML5?/gi, "إتش تي إم إل"],
  [/CSS3?/gi, "سي إس إس"],
  [/JavaScript|JS\b/gi, "جافاسكريبت"],
  [/TypeScript|TS\b/gi, "تايب سكريبت"],
  [/Node\.?js/gi, "نود جي إس"],
  [/React Native/gi, "ريأكت نيتيف"],
  [/React/gi, "ريأكت"],
  [/Next\.?js/gi, "نكست جي إس"],
  [/Flutter/gi, "فلاتر"],
  [/Python/gi, "بايثون"],
  [/Docker/gi, "دوكر"],
  [/WhatsApp/gi, "واتساب"],
  [/Dashboard/gi, "الداشبورد"],
  [/Landing Page/gi, "لاندينج بيج"],
  [/Frontend/gi, "الفرونت إند"],
  [/Backend/gi, "الباك إند"],
  [/Database/gi, "قاعدة البيانات"],
  [/Server/gi, "السيرفر"],
  [/Mobile/gi, "الموبايل"],
  [/Android/gi, "أندرويد"],
  [/iOS/gi, "آيفون"],
  [/Windows/gi, "ويندوز"],
  [/Zoom/gi, "زوم"],
  [/Meeting/gi, "ميتينج"],
  [/Live/gi, "لايف"],
  [/Online/gi, "أونلاين"],
  [/Offline/gi, "أوفلاين"],
  [/ESP32/gi, "إي إس بي 32"],
  [/ESP8266/gi, "إي إس بي 8266"],
  [/Arduino/gi, "أردوينو"],
  [/Raspberry Pi/gi, "راسبيري باي"],
  [/MQTT/gi, "إم كيو تي تي"],
  [/IoT/gi, "إنترنت الأشياء"],
  [/PCB/gi, "بي سي بي"],
  [/PLC/gi, "بي إل سي"],
  [/EGP/gi, "جنيه مصري"],
  [/USD/gi, "دولار"],
  [/\bAI\b/gi, "الذكاء الاصطناعي"],
  [/\bOK\b/gi, "تمام"],
  [/HEALTHY/gi, "سليم مية في المية"],
  [/CRITICAL/gi, "حرج"],
];

function transliterateRemainingLatinToArabic(str) {
  const letterMap = {
    a: "ا", b: "ب", c: "ك", d: "د", e: "ي", f: "ف", g: "ج", h: "ه",
    i: "ي", j: "ج", k: "ك", l: "ل", m: "م", n: "ن", o: "و", p: "ب",
    q: "ك", r: "ر", s: "س", t: "ت", u: "و", v: "ف", w: "و", x: "كس",
    y: "ي", z: "ز",
  };
  return str.replace(/[a-zA-Z]+/g, (word) => {
    if (word.length <= 2) return word.toLowerCase().split("").map((ch) => letterMap[ch] || "").join("");
    return word
      .toLowerCase()
      .replace(/tion/g, "شن")
      .replace(/sh/g, "ش")
      .replace(/ch/g, "تش")
      .replace(/ph/g, "ف")
      .replace(/th/g, "ث")
      .replace(/oo/g, "و")
      .replace(/ee/g, "ي")
      .split("")
      .map((ch) => (letterMap[ch] !== undefined ? letterMap[ch] : ch))
      .join("");
  });
}

function normalizeEgyptianArabicForSpeech(rawText) {
  let text = String(rawText || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^\u0600-\u06FFa-zA-Z0-9\s.,،؟!%+-]/g, " ");

  for (const [regex, replacement] of EN_TO_AR_MAP) {
    text = text.replace(regex, ` ${replacement} `);
  }

  text = transliterateRemainingLatinToArabic(text)
    .replace(/%/g, " في المية ")
    .replace(/ج\.م/g, " جنيه مصري ")
    .replace(/\s+/g, " ")
    .trim();

  return text.slice(0, 620);
}

const EDGE_PROSODY = {
  executive: { rate: "+2%", pitch: "-2Hz" },
  advisor: { rate: "-2%", pitch: "-3Hz" },
  friendly: { rate: "+4%", pitch: "+1Hz" },
  senior: { rate: "-4%", pitch: "-5Hz" },
  fast: { rate: "+6%", pitch: "-1Hz" },
};

export async function synthesizeEgyptianMaleVoice(text, voice = "ar-EG-ShakirNeural", preset = "executive") {
  const cleanText = normalizeEgyptianArabicForSpeech(text);
  if (!cleanText) return Buffer.alloc(0);

  const prosody = EDGE_PROSODY[preset] || EDGE_PROSODY.executive;
  const unixSeconds = Math.floor(Date.now() / 1000);
  const secMsGec = generateSecMsGecV2(unixSeconds);
  const connId = crypto.randomUUID().replace(/-/g, "");
  const reqId = crypto.randomUUID().replace(/-/g, "");
  const muid = crypto.randomBytes(16).toString("hex").toUpperCase();

  const wsUrl =
    `wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1` +
    `?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}` +
    `&ConnectionId=${connId}` +
    `&Sec-MS-GEC=${secMsGec}` +
    `&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;

  return new Promise((resolve, reject) => {
    const audioChunks = [];
    const ws = new WebSocket(wsUrl, {
      headers: {
        Pragma: "no-cache",
        "Cache-Control": "no-cache",
        Origin: "chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold",
        "User-Agent": `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_MAJOR_VERSION}.0.0.0 Safari/537.36 Edg/${CHROMIUM_MAJOR_VERSION}.0.0.0`,
        "Accept-Language": "ar-EG,ar;q=0.9,en;q=0.8",
        Cookie: `muid=${muid};`,
      },
    });

    const timeout = setTimeout(() => {
      try { ws.close(); } catch (_) {}
      if (audioChunks.length > 0) resolve(Buffer.concat(audioChunks));
      else reject(new Error("Egyptian TTS synthesis timed out"));
    }, 5000);

    ws.on("open", () => {
      const configMsg =
        `X-Timestamp:${new Date().toUTCString()}\r\n` +
        `Content-Type:application/json; charset=utf-8\r\n` +
        `Path:speech.config\r\n\r\n` +
        JSON.stringify({
          context: {
            synthesis: {
              audio: {
                metadataoptions: { sentenceBoundaryEnabled: "false", wordBoundaryEnabled: "false" },
                outputFormat: "audio-24khz-96kbitrate-mono-mp3",
              },
            },
          },
        });
      ws.send(configMsg);

      const escapedText = cleanText
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

      const ssml =
        `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='${voice.slice(0, 5)}'>` +
        `<voice name='${voice}'>` +
        `<prosody pitch='${prosody.pitch}' rate='${prosody.rate}' volume='+0%'>${escapedText}</prosody>` +
        `</voice></speak>`;

      const ssmlMsg =
        `X-RequestId:${reqId}\r\n` +
        `Content-Type:application/ssml+xml\r\n` +
        `X-Timestamp:${new Date().toUTCString()}Z\r\n` +
        `Path:ssml\r\n\r\n` +
        ssml;
      ws.send(ssmlMsg);
    });

    ws.on("message", (data, isBinary) => {
      if (isBinary) {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        if (buf.length > 2) {
          const headerLen = buf.readUInt16BE(0);
          if (buf.length > headerLen + 2) {
            const audioPart = buf.subarray(headerLen + 2);
            audioChunks.push(audioPart);
          }
        }
      } else {
        const textMsg = data.toString("utf8");
        if (textMsg.includes("Path:turn.end")) {
          clearTimeout(timeout);
          try { ws.close(); } catch (_) {}
          resolve(Buffer.concat(audioChunks));
        }
      }
    });

    ws.on("error", (err) => {
      clearTimeout(timeout);
      reject(err);
    });

    ws.on("close", () => {
      clearTimeout(timeout);
      if (audioChunks.length > 0) resolve(Buffer.concat(audioChunks));
      else reject(new Error("WebSocket closed before audio received"));
    });
  });
}

// كل النبرات تستخدم الصوت المصري الرجالي الرسمي المُتحقق منه (ar-eg-concierge-6) على Gemini 3.8 Free Tier
// مع توجيه أداء بشري مصري قاهري طبيعي 100% لكل نبرة بدون سقوط لأي لهجة غير مصرية!
const GEMINI_EGYPTIAN_VOICE_ID = "ar-eg-concierge-6";

const GEMINI_PRESET_DIRECTIONS = {
  executive: "natural authentic Cairene Egyptian male voice, confident senior software engineer talking to his partner, warm human intonation, smooth conversational rhythm",
  advisor: "authentic Egyptian Arabic male voice, wise and calm technical consultant, clear articulation, reassuring human conversational tone",
  friendly: "natural friendly Egyptian male colleague voice, upbeat, warm, approachable everyday Cairo accent, lively natural pacing",
  senior: "deep composed authentic Egyptian male principal architect voice, steady unhurried cadence, mature human warmth",
};

const GEMINI_STYLE_MODIFIERS = {
  warm: "warm, genuine, natural human pauses, zero robotic cadence",
  calm: "calm, relaxed, deep, steady conversational flow",
  energetic: "energetic, enthusiastic, crisp and brisk natural Egyptian delivery",
};

async function synthesizeGeminiStudioVoice(text, voiceKey = "executive", styleKey = "warm") {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;

  const cleanText = normalizeEgyptianArabicForSpeech(text);
  if (!cleanText) return null;

  const voiceId = GEMINI_EGYPTIAN_VOICE_ID;
  const presetDir = GEMINI_PRESET_DIRECTIONS[voiceKey] || GEMINI_PRESET_DIRECTIONS.executive;
  const styleMod = GEMINI_STYLE_MODIFIERS[styleKey] || GEMINI_STYLE_MODIFIERS.warm;
  const combinedStyle = `${presetDir}; ${styleMod}`;

  // 100% Free Tier Gemini 3.8 TTS models (low-latency lite primary, studio flash secondary) مع مهلة صارمة 11 ثانية
  const freeTtsModels = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts"];
  const ttsDeadline = Date.now() + 11000;

  for (const modelName of freeTtsModels) {
    const remainingMs = ttsDeadline - Date.now();
    if (remainingMs < 1500) break;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(6500, remainingMs));
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelName,
          input: [
            {
              type: "user_input",
              content: [
                {
                  type: "text",
                  text: cleanText,
                  annotations: [{ type: "speech_metadata", style: combinedStyle }],
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [{ voice: voiceId }],
          },
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;

      const json = await res.json();
      let audioBlock = null;
      for (const step of json?.steps || []) {
        if (step?.type === "model_output") {
          for (const c of step?.content || []) {
            if (c?.type === "audio" && c?.data) audioBlock = c;
          }
        }
      }
      if (!audioBlock?.data) continue;
      const buf = Buffer.from(audioBlock.data, "base64");
      if (buf.length < 500) continue;
      return { buffer: buf, mime: audioBlock.mime_type || "audio/wav", voiceId, modelName };
    } catch (_) {
      clearTimeout(timer);
    }
  }
  return null;
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    const body =
      req.method === "POST"
        ? typeof req.body === "string"
          ? JSON.parse(req.body || "{}")
          : req.body || {}
        : req.query || {};

    if (req.method === "GET" && body.health === "1") {
      return res.status(200).json({
        ok: true,
        tier: "100% Free Tier",
        primaryModel: "gemini-3.8-flash-lite-tts",
        secondaryModel: "gemini-3.8-flash-tts",
        egyptianVoice: GEMINI_EGYPTIAN_VOICE_ID,
        edgeFallback: "ar-EG-ShakirNeural",
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
      });
    }

    const text = String(body.text || "أهلاً يا بشمهندس محمود، أنا مستر جوكر معاك وجاهز للتنفيذ").trim();
    const voicePreset = String(body.preset || body.voice || "executive").trim();
    const stylePreset = String(body.style || "warm").trim();

    // 1) Primary (Free Tier): Gemini 3.8 Studio Egyptian Male Voice (100% طبيعي مصري)
    if (voicePreset !== "fast") {
      const studio = await synthesizeGeminiStudioVoice(text, voicePreset, stylePreset);
      if (studio?.buffer) {
        res.setHeader("Content-Type", studio.mime);
        res.setHeader("Cache-Control", "public, max-age=3600");
        res.setHeader("X-Voice-Model", `${studio.modelName}/${studio.voiceId}`);
        res.setHeader("X-Voice-Tier", "free");
        return res.status(200).send(studio.buffer);
      }
    }

    // 2) Free Egyptian Edge Neural fallback: إعادة محاولة سريعة ومضمونة على ar-EG-ShakirNeural
    const edgeAttempts = [
      { voice: "ar-EG-ShakirNeural", delay: 0 },
      { voice: "ar-EG-ShakirNeural", delay: 180 },
      { voice: "ar-SA-HamedNeural", delay: 0 },
    ];

    for (const attempt of edgeAttempts) {
      try {
        if (attempt.delay) await new Promise((r) => setTimeout(r, attempt.delay));
        const mp3Buffer = await synthesizeEgyptianMaleVoice(text, attempt.voice, voicePreset);
        if (mp3Buffer && mp3Buffer.length > 200) {
          res.setHeader("Content-Type", "audio/mpeg");
          res.setHeader("Cache-Control", "public, max-age=3600");
          res.setHeader("X-Voice-Model", attempt.voice);
          res.setHeader("X-Voice-Tier", "free");
          return res.status(200).send(mp3Buffer);
        }
      } catch (_) {}
    }
    throw new Error("Empty audio buffer across Egyptian male voices");
  } catch (err) {
    // Graceful free Arabic MP3 fallback when datacenter IPs are blocked from Bing Edge TTS WebSocket
    try {
      const body =
        req.method === "POST"
          ? typeof req.body === "string"
            ? JSON.parse(req.body || "{}")
            : req.body || {}
          : req.query || {};
      const fallbackText = normalizeEgyptianArabicForSpeech(
        String(body.text || "أهلاً بحضرتك، معاك مستر جوكر من منظومة المهندس محمود قطب")
      ).slice(0, 190);
      const ttsUrl =
        "https://translate.google.com/translate_tts?ie=UTF-8&tl=ar&client=tw-ob&q=" +
        encodeURIComponent(fallbackText);
      const gRes = await fetch(ttsUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36",
          Referer: "https://translate.google.com/",
        },
      });
      if (gRes.ok) {
        const arrBuf = await gRes.arrayBuffer();
        const buf = Buffer.from(arrBuf);
        if (buf.length > 200) {
          res.setHeader("Content-Type", "audio/mpeg");
          res.setHeader("Cache-Control", "public, max-age=1800");
          res.setHeader("X-Voice-Fallback", "google-ar-free");
          res.setHeader("X-Voice-Tier", "free");
          return res.status(200).send(buf);
        }
      }
    } catch (_) {}
    return res.status(500).json({ ok: false, error: err?.message || "Egyptian TTS error" });
  }
}
