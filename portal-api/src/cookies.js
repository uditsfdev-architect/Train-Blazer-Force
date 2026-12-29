import { loadConfig } from "./config.js";

export function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const [rawKey, ...rest] = part.trim().split("=");
    if (!rawKey) continue;
    out[rawKey] = decodeURIComponent(rest.join("="));
  }
  return out;
}

export function getPortalTokenFromRequest(req) {
  const config = loadConfig();
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[config.cookieName]) return cookies[config.cookieName];

  const headers = req.headers || {};
  const token =
    headers["x-portal-token"] ||
    headers["X-Portal-Token"] ||
    headers["X-PORTAL-TOKEN"];
  return token ? String(token).trim() : "";
}

export function setPortalSessionCookie(res, sessionToken, expiresAt) {
  const config = loadConfig();
  const expires = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 8 * 3600 * 1000);
  const parts = [
    `${config.cookieName}=${encodeURIComponent(sessionToken)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Expires=${expires.toUTCString()}`,
  ];
  if (config.cookieSecure) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

export function clearPortalSessionCookie(res) {
  const config = loadConfig();
  const parts = [
    `${config.cookieName}=`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    "Max-Age=0",
  ];
  if (config.cookieSecure) {
    parts.push("Secure");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}