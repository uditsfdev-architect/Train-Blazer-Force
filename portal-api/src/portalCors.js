import { loadConfig } from "./config.js";

const DEFAULT_ORIGINS = [
  "https://trainblazerforce.com",
  "https://www.trainblazerforce.com",
];

export function getAllowedCorsOrigins() {
  const raw = process.env.PORTAL_CORS_ORIGINS || "";
  const fromEnv = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return fromEnv.length > 0 ? fromEnv : DEFAULT_ORIGINS;
}

export function resolveCorsOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return null;
  const allowed = getAllowedCorsOrigins();
  if (allowed.includes(origin)) return origin;
  return null;
}

export function applyPortalCors(req, res) {
  const origin = resolveCorsOrigin(req);
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Accept, X-Portal-Token"
    );
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Vary", "Origin");
  }
}

export function isCrossOriginPortalRequest(req) {
  const origin = resolveCorsOrigin(req);
  if (!origin) return false;
  const host = (req.headers.host || "").split(":")[0];
  try {
    const { hostname } = new URL(origin);
    return hostname !== host;
  } catch {
    return false;
  }
}