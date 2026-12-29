/**
 * Cloudflare Worker — keep GitHub Pages for static files, proxy portal API on the same origin.
 *
 * Route: trainblazerforce.com/api/portal/*
 * Secret / variable: PORTAL_API_ORIGIN (e.g. https://tbf-portal-api.onrender.com)
 *
 * Without this (or similar reverse proxy), GitHub Pages returns 404 for /api/portal/*.
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/portal")) {
      return fetch(request);
    }

    const origin = (env.PORTAL_API_ORIGIN || "").replace(/\/$/, "");
    if (!origin) {
      return new Response(
        JSON.stringify({
          success: false,
          message: "Portal API origin is not configured on the worker.",
        }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }

    const target = new URL(url.pathname + url.search, origin + "/");
    const proxied = new Request(target.toString(), request);
    return fetch(proxied);
  },
};