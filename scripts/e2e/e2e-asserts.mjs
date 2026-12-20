// Shared assertion logic for the model-serving e2e — imported by both the
// e2e script and the Node regression tests so the invariant is testable.
// The configured model must have been ATTEMPTED: either it served, or it is
// listed inside the recorded "فالباك من" fallback segment. Upstream flakiness
// is legal; the configured model never being tried is not.
export function configuredModelAttempted(text, configuredModel, servingLabel) {
  const t = String(text || "");
  if (t.includes(`الموديل الفعلي: ${servingLabel}`)) return true;
  const fbIdx = t.indexOf("فالباك من");
  if (fbIdx === -1) return false;
  const fbSeg = t.slice(fbIdx, fbIdx + 500);
  return fbSeg.includes(`gemini:${configuredModel}`);
}
