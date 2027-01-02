/** Server logs for live portal debugging (never log passwords or tokens). */
export function portalLog(...args) {
  const off = process.env.PORTAL_DEBUG === "0" || process.env.PORTAL_DEBUG === "false";
  if (off) return;
  console.log("[portal-api]", ...args);
}

export function portalLogWarn(...args) {
  const off = process.env.PORTAL_DEBUG === "0" || process.env.PORTAL_DEBUG === "false";
  if (off) return;
  console.warn("[portal-api]", ...args);
}

/** Redact secrets before logging REST JSON payloads. */
export function redactPortalJsonForLog(payload) {
  if (!payload || typeof payload !== "object") return payload;
  const out = structuredClone(payload);
  if (out.data && typeof out.data === "object" && out.data.sessionToken) {
    out.data = { ...out.data, sessionToken: "[redacted]" };
  }
  return out;
}