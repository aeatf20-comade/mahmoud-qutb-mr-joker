// Pure prompt-intent classifier for the command-center router.
// Loaded as a classic script by command-center.html (window.CcIntent) and
// imported for side effects by Node regression tests (globalThis.CcIntent).
// Routing must depend on clear intent (build verb + project type + optional
// name), never on one exact phrasing.
(function (root) {
  "use strict";

  const TYPE_WORDS = "(?:مشروع|تطبيق|موقع|نظام|منصة|متجر|أداة|لعبة|صفحة|project|app|website|webapp|site)";
  const NAME_ADJ = "(?:جديد|جديدة|بسيط|خاص|صغير|صغيرة|مصغر|مصغّر|مخصص|مخصّص)";
  const NAME_PREP = "(?:باسمه|باسمها|باسم|اسمه|اسمها|اسم)";
  const BUILD_VERBS = "(?:ابنِ|ابني|ابن|أنشئ|انشئ|اصنع|اعمل|اعملي|ابنِلي|ابنيلي|اعمللي|build|create|make)";
  // English tokens that look like slugs but are not project names
  const FILLERS = "(?:for|about|with|that|which|to|the|a|an|my|our|your|nice|great|simple|new|small|fast|modern|responsive|clean|elegant)";

  const DESIGN_RE = /(?:تصميمات|أفكار شكل|افكار شكل|اعملي تصميم|اعمل لي تصميم|صمملي|صمم لي|5d|3d|خماسي الأبعاد|(?:عرض|اعرض|وريني|أرني)[^"\n]{0,40}تصميم)/i;
  // Export must be the leading verb — "تصدير" inside a build description is not an export request
  // (\b does not work after Arabic letters, so use an explicit lookahead)
  const EXPORT_RE = /^(?:صدّر|صدر|تصدير|نزّل نسخة|نزل نسخة|حمّل نسخة|حمل نسخة|حمّل المشروع|حمل المشروع|export|download)(?=$|[\s:：،,])/i;
  const SLUG_RE = /^[a-z][a-z0-9_-]{1,40}/i;
  const FILLER_TOKEN_RE = new RegExp("^(?:" + FILLERS + ")$", "i");

  const VERB_RE = new RegExp("^" + BUILD_VERBS + "(?=$|[\\s:：،,])", "i");
  const LEAD_RE = /^(?:لي|لـ|a|an|the)(?=\s|$)/i;
  const TYPE_RE = new RegExp("^" + TYPE_WORDS + "(?=$|[\\s:：،,])", "i");
  const MOD_RE = new RegExp("^(?:" + NAME_ADJ + "|" + NAME_PREP + ")(?=$|[\\s:：،,])", "i");
  // "inside an existing project" markers — a build verb followed by these is an
  // edit of an existing project, never a new build. The existing entity must be
  // the target (right after the preposition), not part of a feature description:
  // "في صفحة واحدة" or "فيه سلة" describe the new project, so they must not match.
  const INSIDE_ENTITY_RE = new RegExp(
    "(?:^|[\\s،,.])(?:في|داخل|جوّه|جوه|فيه|فيها|فيهم|in|inside|within|into)\\s+(?:ال)?(?:" + TYPE_WORDS + "|[a-z][a-z0-9_-]{1,40})",
    "i"
  );
  // After the verb's direct object is the new project's type word, "فيه/فيها/فيهم"
  // reads as a relative pronoun ("that has") and an indefinite entity is a
  // feature, not an existing target: only a named slug or a definite (الـ) entity
  // counts as edit-inside-existing here.
  const TYPE_BRANCH_INSIDE_RE = new RegExp(
    "(?:^|[\\s،,.])(?:في|داخل|جوّه|جوه|in|inside|within|into)\\s+(?:[a-z][a-z0-9_-]{1,40}|ال" + TYPE_WORDS + ")",
    "i"
  );
  // bare فيه/فيها/فيهم only refers to the current project when it is the first
  // token after the build verb ("ابنِ فيه قائمة"); mid-sentence it is a relative
  // pronoun describing the new project ("ابنِ حاجة فيها بحث")
  const BARE_INSIDE_RE = /^(?:فيه|فيها|فيهم)(?=$|[\s،,.:])/i;
  // after a direct slug: "create a section in the website" is an edit, not a build
  const AFTER_SLUG_INSIDE_RE = new RegExp(
    "^\\s*(?:(?:in|inside|within|into)\\s+(?:the\\s+)?|(?:في|داخل|جوّه|جوه)\\s+)(?:[a-z][a-z0-9_-]{1,40}|ال" + TYPE_WORDS + ")",
    "i"
  );

  function classifyCommandIntent(prompt) {
    const s = String(prompt || "").replace(/\s+/g, " ").trim();
    if (!s) return null;

    if (DESIGN_RE.test(s)) return { kind: "design" };
    if (EXPORT_RE.test(s)) return { kind: "export" };

    const bm = s.match(VERB_RE);
    if (!bm) return null;
    let rest = s.slice(bm[0].length).trim();

    const lead = rest.match(LEAD_RE);
    if (lead) rest = rest.slice(lead[0].length).trim();

    const typeHit = rest.match(TYPE_RE);
    if (typeHit) {
      rest = rest.slice(typeHit[0].length).trim();
      let mod;
      do {
        mod = rest.match(MOD_RE);
        if (mod) rest = rest.slice(mod[0].length).trim();
      } while (mod);
      const slug = rest.match(SLUG_RE);
      if (slug && !FILLER_TOKEN_RE.test(slug[0])) {
        return { kind: "build", slug: slug[0].toLowerCase() };
      }
      if (TYPE_BRANCH_INSIDE_RE.test(rest)) return { kind: "ambiguous-edit" };
      return { kind: "build-needs-name" };
    }

    const direct = rest.match(SLUG_RE);
    if (direct && !FILLER_TOKEN_RE.test(direct[0])) {
      const after = rest.slice(direct[0].length);
      if (AFTER_SLUG_INSIDE_RE.test(after)) return { kind: "ambiguous-edit" };
      return { kind: "build", slug: direct[0].toLowerCase() };
    }

    if (INSIDE_ENTITY_RE.test(rest) || BARE_INSIDE_RE.test(rest)) return { kind: "ambiguous-edit" };
    return null;
  }

  root.CcIntent = { classifyCommandIntent };
})(typeof globalThis !== "undefined" ? globalThis : this);
