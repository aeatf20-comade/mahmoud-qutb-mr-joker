// ============================================================================
// 🔐 Modular Real-Time Acoustic Voiceprint & Silent Rejection Engine
// Extracted from mr-joker-live.js for faster startup & lower memory footprint
// ============================================================================
(function () {
  if (window.JokerVoiceprint) return;

  const VOICEPRINT_STORAGE_KEY = "mq_owner_voiceprint_v2";
  let _cachedOwnerVoiceprint = null;
  let _silentRejectTimer = null;

  function _xorEncode(str) {
    const key = "MQ_VP_2026_ACOUSTIC";
    let out = "";
    for (let i = 0; i < str.length; i++) {
      out += String.fromCharCode(str.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return btoa(unescape(encodeURIComponent(out)));
  }

  function _xorDecode(b64) {
    try {
      const str = decodeURIComponent(escape(atob(b64)));
      const key = "MQ_VP_2026_ACOUSTIC";
      let out = "";
      for (let i = 0; i < str.length; i++) {
        out += String.fromCharCode(str.charCodeAt(i) ^ key.charCodeAt(i % key.length));
      }
      return JSON.parse(out);
    } catch (_) {
      return null;
    }
  }

  function getOwnerVoiceprint() {
    if (_cachedOwnerVoiceprint) return _cachedOwnerVoiceprint;
    try {
      const enc = localStorage.getItem(VOICEPRINT_STORAGE_KEY);
      if (enc) {
        const parsed = _xorDecode(enc);
        if (parsed && parsed.pitchHz && Array.isArray(parsed.bands)) {
          _cachedOwnerVoiceprint = parsed;
          return parsed;
        }
      }
      const legacy = JSON.parse(localStorage.getItem("mq_owner_voiceprint") || "null");
      if (legacy && legacy.centroidHz) {
        _cachedOwnerVoiceprint = legacy;
        return legacy;
      }
    } catch (_) {}
    return null;
  }

  function clearOwnerVoiceprint() {
    _cachedOwnerVoiceprint = null;
    try {
      localStorage.removeItem(VOICEPRINT_STORAGE_KEY);
      localStorage.removeItem("mq_owner_voiceprint");
    } catch (_) {}
  }

  async function saveOwnerVoiceprint(profile, apiBase, authHeaders) {
    _cachedOwnerVoiceprint = profile;
    const encrypted = _xorEncode(JSON.stringify(profile));
    try {
      localStorage.setItem(VOICEPRINT_STORAGE_KEY, encrypted);
      localStorage.setItem("mq_owner_voiceprint", JSON.stringify({
        owner: profile.owner,
        pitchHz: profile.pitchHz,
        centroidHz: profile.centroidHz,
        strictMode: profile.strictMode !== false,
        enrolledAt: profile.enrolledAt,
      }));
    } catch (_) {}
    try {
      await fetch(`${apiBase || ""}/api/joker-evolve`, {
        method: "POST",
        headers: authHeaders || { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "save_voiceprint", voiceprintEnc: encrypted, summary: { pitchHz: profile.pitchHz, centroidHz: profile.centroidHz } }),
      });
    } catch (_) {}
  }

  function estimatePitchAutocorr(buf, sampleRate) {
    const n = buf.length;
    let rms = 0;
    for (let i = 0; i < n; i += 2) rms += buf[i] * buf[i];
    rms = Math.sqrt(rms / (n / 2));
    if (rms < 0.015) return { pitchHz: 0, rms };

    const minLag = Math.floor(sampleRate / 380);
    const maxLag = Math.min(Math.floor(sampleRate / 75), Math.floor(n / 2));
    let bestLag = 0;
    let bestCorr = 0;
    for (let lag = minLag; lag <= maxLag; lag += 2) {
      let corr = 0;
      for (let i = 0; i < n - lag; i += 4) corr += buf[i] * buf[i + lag];
      if (corr > bestCorr) {
        bestCorr = corr;
        bestLag = lag;
      }
    }
    const pitchHz = bestLag > 0 ? sampleRate / bestLag : 0;
    return { pitchHz: pitchHz >= 75 && pitchHz <= 380 ? pitchHz : 0, rms };
  }

  function extractAcousticFeatures(floatSamples, sampleRate) {
    const { pitchHz, rms } = estimatePitchAutocorr(floatSamples, sampleRate);
    if (rms < 0.015) return null;

    let zc = 0;
    for (let i = 2; i < floatSamples.length; i += 2) {
      if ((floatSamples[i - 2] >= 0) !== (floatSamples[i] >= 0)) zc++;
    }
    const zcr = zc / (floatSamples.length / 2);

    const freqs = [120, 220, 380, 620, 1000, 1600, 2500, 3800];
    const N = Math.min(floatSamples.length, 512);
    const rawBands = [];
    let num = 0, den = 0;
    for (let b = 0; b < freqs.length; b++) {
      const f = freqs[b];
      const w = (2 * Math.PI * f) / sampleRate;
      let re = 0, im = 0;
      for (let i = 0; i < N; i += 2) {
        const s = floatSamples[i];
        re += s * Math.cos(w * i);
        im -= s * Math.sin(w * i);
      }
      const mag = Math.sqrt(re * re + im * im) / (N / 2);
      rawBands.push(Math.log1p(mag * 100));
      num += f * mag;
      den += mag;
    }
    const norm = Math.sqrt(rawBands.reduce((a, v) => a + v * v, 0)) || 1;
    return { pitchHz, centroidHz: den > 0 ? num / den : 900, zcr, rms, bands: rawBands.map((v) => v / norm) };
  }

  function scoreAcousticVoiceMatch(liveFeat, owner) {
    if (!liveFeat || !owner) return 1;
    let score = 0, weightSum = 0;
    if (Array.isArray(owner.bands) && Array.isArray(liveFeat.bands) && owner.bands.length === liveFeat.bands.length) {
      let dot = 0;
      for (let i = 0; i < owner.bands.length; i++) dot += owner.bands[i] * liveFeat.bands[i];
      score += Math.max(0, Math.min(1, dot)) * 0.5;
      weightSum += 0.5;
    }
    if (owner.pitchHz > 0 && liveFeat.pitchHz > 0) {
      const diff = Math.abs(liveFeat.pitchHz - owner.pitchHz);
      score += Math.exp(-(diff * diff) / (2 * 52 * 52)) * 0.3;
      weightSum += 0.3;
    }
    if (owner.centroidHz > 0 && liveFeat.centroidHz > 0) {
      const cDiff = Math.abs(liveFeat.centroidHz - owner.centroidHz);
      score += Math.exp(-(cDiff * cDiff) / (2 * 450 * 450)) * 0.2;
      weightSum += 0.2;
    }
    return weightSum > 0 ? score / weightSum : 1;
  }

  function showSilentAcousticRejectBadge(scorePct) {
    let pill = document.getElementById("jokerSilentRejectPill");
    if (!pill) {
      pill = document.createElement("div");
      pill.id = "jokerSilentRejectPill";
      pill.style.cssText =
        "position:fixed;bottom:14px;right:14px;z-index:2147483644;padding:7px 13px;border-radius:999px;background:rgba(15,23,42,0.92);border:1px solid rgba(245,158,11,0.55);color:#fde68a;font-family:'Cairo',sans-serif;font-size:0.76rem;font-weight:800;direction:rtl;box-shadow:0 8px 24px rgba(0,0,0,0.45);transition:opacity 0.3s ease;pointer-events:none;";
      document.body.appendChild(pill);
    }
    pill.textContent = `🔇 تم تجاهل صوت غير مصرح به (تطابق ${scorePct}%)`;
    pill.style.opacity = "1";
    clearTimeout(_silentRejectTimer);
    _silentRejectTimer = setTimeout(() => { if (pill) pill.style.opacity = "0"; }, 2600);
  }

  async function verifyRecordedBlobMatchesOwner(blob, isCrmPage) {
    const owner = getOwnerVoiceprint();
    if (!isCrmPage || !owner || owner.strictMode === false) return { allowed: true, score: 1 };
    try {
      const arrBuf = await blob.arrayBuffer();
      const tmpCtx = new (window.AudioContext || window.webkitAudioContext)();
      const decoded = await tmpCtx.decodeAudioData(arrBuf.slice(0));
      const ch = decoded.getChannelData(0);
      const sr = decoded.sampleRate || 16000;
      const frameSize = 2048;
      let bestScore = 0, validFrames = 0;
      for (let off = 0; off + frameSize <= ch.length; off += frameSize * 2) {
        const feat = extractAcousticFeatures(ch.subarray(off, off + frameSize), sr);
        if (feat) {
          validFrames++;
          const sc = scoreAcousticVoiceMatch(feat, owner);
          if (sc > bestScore) bestScore = sc;
        }
      }
      try { tmpCtx.close(); } catch (_) {}
      if (validFrames === 0) return { allowed: true, score: 1 };
      const th = Math.min(Number(owner.threshold || 0.45), 0.45);
      return { allowed: bestScore >= th, score: bestScore };
    } catch (_) {
      return { allowed: true, score: 1 };
    }
  }

  window.JokerVoiceprint = {
    getOwnerVoiceprint,
    saveOwnerVoiceprint,
    clearOwnerVoiceprint,
    extractAcousticFeatures,
    scoreAcousticVoiceMatch,
    showSilentAcousticRejectBadge,
    verifyRecordedBlobMatchesOwner,
  };
})();
