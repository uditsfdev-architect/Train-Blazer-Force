/**
 * Cloudflare Worker — full portal API (OAuth + Salesforce portal/v1).
 * Route: trainblazerforce.com/api/portal/*
 * GitHub Pages serves static files; this worker handles /api/portal only.
 *
 * Secrets (wrangler secret put): SF_INSTANCE_URL, SF_TOKEN_URL, SF_CLIENT_ID, SF_CLIENT_SECRET
 */
const ALLOWED_ORIGINS = [
  "https://trainblazerforce.com",
  "https://www.trainblazerforce.com",
];

let cachedOAuth = { token: "", expiresAt: 0 };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/portal")) {
      return fetch(request);
    }

    const corsOrigin = resolveCorsOrigin(request);
    if (request.method === "OPTIONS") {
      return withCors(new Response(null, { status: 204 }), corsOrigin);
    }

    try {
      const response = await handlePortal(request, url, env);
      return withCors(response, corsOrigin);
    } catch (err) {
      console.error("[tbf-portal-worker]", err);
      return withCors(jsonResponse(500, { success: false, message: "Something went wrong." }), corsOrigin);
    }
  },
};

function resolveCorsOrigin(request) {
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED_ORIGINS.includes(origin)) return origin;
  return null;
}

function withCors(response, origin) {
  if (!origin) return response;
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Credentials", "true");
  headers.set("Access-Control-Allow-Headers", "Content-Type, Accept, X-Portal-Token");
  headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  headers.set("Vary", "Origin");
  return new Response(response.body, { status: response.status, headers });
}

async function handlePortal(request, url, env) {
  const path = url.pathname;

  try {
    return await routePortal(request, path, env);
  } catch (err) {
    const status = err.status && err.status >= 400 ? err.status : 500;
    return jsonResponse(status, {
      success: false,
      message: err.message || "Something went wrong. Please try again.",
    });
  }
}

async function routePortal(request, path, env) {
  if (path === "/api/portal/health" && request.method === "GET") {
    return jsonResponse(200, {
      success: true,
      data: { status: "ok", service: "tbf-portal-worker" },
    });
  }

  if (path === "/api/portal/auth/login" && request.method === "POST") {
    const body = await request.json();
    const username = String(body.username || "").trim();
    const password = String(body.password || "");
    if (!username || !password) {
      return jsonResponse(400, {
        success: false,
        message: "Username and password are required.",
      });
    }
    const data = await sfPortalRequest(env, "POST", "auth/login", {
      body: { username, password },
    });
    const payload = {
      candidate: data.candidate,
      expiresAt: data.expiresAt,
      sessionToken: data.sessionToken,
    };
    const headers = { "Content-Type": "application/json; charset=utf-8" };
    if (data.sessionToken && data.expiresAt) {
      headers["Set-Cookie"] = buildSessionCookie(data.sessionToken, data.expiresAt);
    }
    return new Response(JSON.stringify({ success: true, data: payload }), {
      status: 200,
      headers,
    });
  }

  if (path === "/api/portal/auth/forgot" && request.method === "POST") {
    const body = await request.json();
    const data = await sfPortalRequest(env, "POST", "auth/forgot", {
      body: { username: String(body.username || "").trim() },
    });
    return jsonResponse(200, { success: true, data: data || {} });
  }

  if (path === "/api/portal/auth/logout" && request.method === "POST") {
    const token = portalToken(request);
    if (token) {
      try {
        await sfPortalRequest(env, "POST", "auth/logout", { portalToken: token });
      } catch (_) {}
    }
    return jsonResponse(
      200,
      { success: true, data: {} },
      { "Set-Cookie": clearSessionCookie() }
    );
  }

  const portalTokenVal = portalToken(request);
  if (!portalTokenVal) {
    return jsonResponse(401, {
      success: false,
      message: "Your session has expired. Please sign in again.",
    });
  }

  const routes = {
    GET: {
      "/api/portal/dashboard": "dashboard",
      "/api/portal/announcements": "announcements",
      "/api/portal/calendar": "calendar",
      "/api/portal/assignments": "assignments",
      "/api/portal/attendance": "attendance",
      "/api/portal/journey": "journey",
      "/api/portal/certificate": "certificate",
    },
  };

  if (request.method === "GET" && routes.GET[path]) {
    const data = await sfPortalRequest(env, "GET", routes.GET[path], {
      portalToken: portalTokenVal,
    });
    return jsonResponse(200, { success: true, data });
  }

  const submitMatch = path.match(/^\/api\/portal\/assignments\/([^/]+)\/submit$/);
  if (submitMatch && request.method === "POST") {
    const body = await request.json();
    const data = await sfPortalRequest(
      env,
      "POST",
      `assignments/${decodeURIComponent(submitMatch[1])}/submit`,
      { portalToken: portalTokenVal, body }
    );
    return jsonResponse(200, { success: true, data });
  }

  const topicMatch = path.match(/^\/api\/portal\/progress\/topics\/([^/]+)\/complete$/);
  if (topicMatch && request.method === "POST") {
    const data = await sfPortalRequest(
      env,
      "POST",
      `progress/topics/${decodeURIComponent(topicMatch[1])}/complete`,
      { portalToken: portalTokenVal }
    );
    return jsonResponse(200, { success: true, data });
  }

  return jsonResponse(404, { success: false, message: "Not found." });
}

function portalToken(request) {
  const cookie = request.headers.get("Cookie") || "";
  const match = cookie.match(/(?:^|;\s*)tbf_portal_session=([^;]+)/);
  if (match) return decodeURIComponent(match[1]);
  return request.headers.get("X-Portal-Token") || "";
}

function buildSessionCookie(token, expiresAt) {
  const exp = expiresAt ? new Date(expiresAt) : new Date(Date.now() + 8 * 3600 * 1000);
  return `tbf_portal_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Secure; Expires=${exp.toUTCString()}`;
}

function clearSessionCookie() {
  return "tbf_portal_session=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0";
}

async function getOAuthToken(env) {
  if (cachedOAuth.token && Date.now() < cachedOAuth.expiresAt) {
    return cachedOAuth.token;
  }
  const body = new URLSearchParams();
  body.set("grant_type", env.SF_OAUTH_GRANT_TYPE || "client_credentials");
  body.set("client_id", env.SF_CLIENT_ID);
  body.set("client_secret", env.SF_CLIENT_SECRET);

  const res = await fetch(env.SF_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const raw = await res.json();
  if (!res.ok || !raw.access_token) {
    throw new Error("Salesforce OAuth failed");
  }
  cachedOAuth.token = raw.access_token;
  cachedOAuth.expiresAt = Date.now() + (Number(raw.expires_in) || 3600) * 1000 - 60000;
  return cachedOAuth.token;
}

async function sfPortalRequest(env, method, sfPath, { portalToken, body } = {}) {
  const instance = (env.SF_INSTANCE_URL || "").replace(/\/$/, "");
  const url = `${instance}/services/apexrest/portal/v1/${sfPath.replace(/^\//, "")}`;
  const token = await getOAuthToken(env);

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/json",
  };
  if (portalToken) headers["X-Portal-Token"] = portalToken;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const raw = await res.json().catch(() => ({}));

  if (res.ok && raw?.success === true) return raw.data;

  const message =
    (raw && typeof raw === "object" && raw.message) ||
    "Something went wrong. Please try again.";
  const status = res.status >= 400 ? res.status : 502;
  const err = new Error(message);
  err.status = status;
  throw err;
}

function jsonResponse(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...extraHeaders,
    },
  });
}