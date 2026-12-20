// Pure edit-target guard for the command-center router.
// Loaded as a classic script by command-center.html (window.CcEditTargetGuard) and
// imported for side effects by Node regression tests (globalThis.CcEditTargetGuard).
// A request that clearly names a project other than the active one must not be
// rejected outright nor executed silently: the UI asks the user to pick a target.
(function (root) {
  "use strict";

  const ALIASES = [
    ["main-website", ["الموقع الرئيسي", "الصفحة الرئيسية", "main-website", "لاندينج", "landing", "بورتفوليو", "portfolio"]],
    ["movie-night", ["movie night", "movie-night", "موفي نايت", "موفي نيت"]],
    ["mr-speak", ["mr. speak", "mr speak", "مستر سبيك", "مستر اسبيك"]],
    ["aqar-crm-pro", ["عقارات", "aqar"]],
    ["car-service-landing", ["صيانة سيارات", "ورشة سيارات"]],
  ];
  const MAIN_WEBSITE_FILE_RE = /(?:^|[^a-z0-9-])(?:landing|index|command-center|crm|meeting)\.html(?:[^a-z0-9-]|$)/;
  const PATH_RE = /projects\/([a-z0-9][a-z0-9-]*)/;
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const bounded = (k) => new RegExp(`(?:^|[^a-z0-9-])${esc(k)}(?:[^a-z0-9-]|$)`);

  function normalizeProjects(knownProjects) {
    const out = [];
    const seen = new Set();
    for (const item of Array.isArray(knownProjects) ? knownProjects : []) {
      let slug = "";
      let name = "";
      if (typeof item === "string") {
        slug = item.toLowerCase();
        name = item;
      } else if (item && item.slug) {
        slug = String(item.slug).toLowerCase();
        name = String(item.name || item.slug);
      }
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      out.push({ slug, name });
    }
    if (!seen.has("main-website")) out.push({ slug: "main-website", name: "main-website" });
    return out;
  }

  function detectMentionedProjectSlug(promptText, knownProjects) {
    const projects = normalizeProjects(knownProjects);
    const slugs = projects.map((p) => p.slug);
    const raw = String(promptText || "").toLowerCase();
    if (!raw.trim()) return null;

    const pathHit = raw.match(PATH_RE);
    if (pathHit && slugs.includes(pathHit[1])) return pathHit[1];

    if (MAIN_WEBSITE_FILE_RE.test(raw)) return "main-website";

    for (const s of slugs.slice().sort((a, b) => b.length - a.length)) {
      if (bounded(s).test(raw)) return s;
    }

    for (const [slug, keys] of ALIASES) {
      if (slugs.includes(slug) && keys.some((k) => bounded(String(k).toLowerCase()).test(raw))) return slug;
    }

    for (const p of projects) {
      const name = p.name.toLowerCase();
      if (name && name !== p.slug && name.length >= 4 && bounded(name).test(raw)) return p.slug;
    }
    return null;
  }

  function decideEditTargetGate(promptText, activeSlug, knownProjects) {
    const active = String(activeSlug || "main-website").toLowerCase();
    const mentioned = detectMentionedProjectSlug(promptText, knownProjects);
    if (mentioned && mentioned !== active) {
      return {
        status: "choice",
        activeSlug: active,
        mentionedSlug: mentioned,
        message: `🎯 الطلب يخص (${mentioned}) بينما المشروع النشط حالياً (${active}). اختر المشروع المطلوب تعديله:`,
      };
    }
    return { status: "proceed", slug: active, mentionedSlug: mentioned || active };
  }

  root.CcEditTargetGuard = { detectMentionedProjectSlug, decideEditTargetGate };
})(typeof globalThis !== "undefined" ? globalThis : this);
