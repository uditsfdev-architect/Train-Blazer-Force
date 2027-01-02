/* Direct Salesforce PortalRestResource v1 on Experience Cloud (guest REST, no Connected App). */
(function (global) {
  "use strict";

  const SESSION_TOKEN_KEY = "tbf_portal_session_token";
  const SESSION_EXPIRES_KEY = "tbf_portal_session_expires";

  function portalLog(level, message, detail) {
    if (global.TBF_CONFIG && global.TBF_CONFIG.portalDebug === false) return;
    const prefix = "[TBF Portal API]";
    const payload = detail !== undefined ? [message, detail] : [message];
    if (level === "error") console.error(prefix, ...payload);
    else if (level === "warn") console.warn(prefix, ...payload);
    else console.log(prefix, ...payload);
  }

  function redactResponseForLog(path, json) {
    if (!json || typeof json !== "object") return json;
    const out = { ...json };
    if (path.startsWith("/auth/login") && out.data && typeof out.data === "object") {
      out.data = { ...out.data };
      if (out.data.sessionToken) out.data.sessionToken = "[redacted]";
    }
    return out;
  }

  function portalV1Base() {
    if (global.TBF_CONFIG?.salesforcePortalV1Base) {
      return String(global.TBF_CONFIG.salesforcePortalV1Base).replace(/\/$/, "");
    }
    const site =
      global.TBF_CONFIG?.salesforceExperienceSite ||
      "https://d2v000001uzk4eao-dev-ed.my.salesforce-sites.com";
    return site.replace(/\/$/, "") + "/services/apexrest/portal/v1";
  }

  class PortalApiError extends Error {
    constructor(message, status = 500, body) {
      super(message);
      this.name = "PortalApiError";
      this.status = status;
      this.body = body;
    }
  }

  function getStoredSessionToken() {
    try {
      const exp = sessionStorage.getItem(SESSION_EXPIRES_KEY);
      if (exp && Date.now() > Date.parse(exp)) {
        clearStoredSession();
        return "";
      }
      return sessionStorage.getItem(SESSION_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function saveStoredSession(token, expiresAt) {
    if (!token) return;
    try {
      sessionStorage.setItem(SESSION_TOKEN_KEY, token);
      if (expiresAt) sessionStorage.setItem(SESSION_EXPIRES_KEY, expiresAt);
    } catch (_) {}
  }

  function clearStoredSession() {
    try {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(SESSION_EXPIRES_KEY);
    } catch (_) {}
  }

  async function portalRequest(method, path, { body, sendSession } = {}) {
    const rel = path.replace(/^\//, "");
    const url = `${portalV1Base()}/${rel}`;
    const headers = { Accept: "application/json" };

    const needsSession =
      sendSession !== false &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/forgot");

    const sessionToken = getStoredSessionToken();
    if (needsSession) {
      if (!sessionToken) {
        throw new PortalApiError(
          "Your session has expired. Please sign in again.",
          401
        );
      }
      headers["X-Portal-Token"] = sessionToken;
    }

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const logBody =
      path === "/auth/login" && body
        ? { username: body.username, password: "[redacted]" }
        : body;

    portalLog("info", "→ portal/v1", {
      method,
      url,
      hasSession: Boolean(headers["X-Portal-Token"]),
      body: logBody,
    });

    let response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch (networkErr) {
      portalLog("error", "Network failure", { url, error: String(networkErr) });
      throw new PortalApiError(
        "Unable to reach Salesforce portal v1. Check CORS on the Experience Cloud site.",
        0
      );
    }

    let json = {};
    try {
      json = await response.json();
    } catch {
      json = {};
    }

    portalLog(
      response.ok && json.success !== false ? "info" : "warn",
      "← portal/v1 response",
      {
        method,
        path,
        url,
        status: response.status,
        ok: response.ok,
        body: redactResponseForLog(path, json),
      }
    );

    if (!response.ok || json.success === false) {
      const message = json.message || "Request failed.";
      const status = response.status >= 400 ? response.status : 400;
      if (
        path === "/auth/login" &&
        (status === 401 || message.toLowerCase().includes("invalid"))
      ) {
        throw new PortalApiError(
          message || "Invalid username or password.",
          401,
          json
        );
      }
      throw new PortalApiError(message, status, json);
    }

    return json.data;
  }

  function displayName(candidate) {
    if (!candidate) return "Candidate";
    const first = String(candidate.firstName || "").trim();
    const last = String(candidate.lastName || "").trim();
    const full = [first, last].filter(Boolean).join(" ");
    return full || String(candidate.email || "Candidate");
  }

  function sessionFromCandidate(candidate) {
    return {
      candidate,
      firstName: candidate?.firstName || "",
      lastName: candidate?.lastName || "",
      email: candidate?.email || "",
      fullName: displayName(candidate),
    };
  }

  global.TBFPortalApi = {
    PortalApiError,

    login: async (username, password) => {
      const data = await portalRequest("POST", "/auth/login", {
        body: { username, password },
        sendSession: false,
      });
      if (data?.sessionToken) {
        saveStoredSession(data.sessionToken, data.expiresAt);
      }
      return {
        candidate: data?.candidate,
        expiresAt: data?.expiresAt,
      };
    },

    forgot: (username) =>
      portalRequest("POST", "/auth/forgot", {
        body: { username },
        sendSession: false,
      }),

    logout: async () => {
      try {
        await portalRequest("POST", "/auth/logout", {});
      } catch (_) {}
      clearStoredSession();
      return {};
    },

    getDashboard: () => portalRequest("GET", "/dashboard"),
    getAnnouncements: () => portalRequest("GET", "/announcements"),
    getCalendar: () => portalRequest("GET", "/calendar"),
    getAssignments: () => portalRequest("GET", "/assignments"),
    getAttendance: () => portalRequest("GET", "/attendance"),
    getJourney: () => portalRequest("GET", "/journey"),
    getCertificate: () => portalRequest("GET", "/certificate"),

    submitAssignment: (assignmentId, payload) =>
      portalRequest("POST", `/assignments/${encodeURIComponent(assignmentId)}/submit`, {
        body: payload,
      }),

    completeTopic: (topicKey) =>
      portalRequest(
        "POST",
        `/progress/topics/${encodeURIComponent(topicKey)}/complete`,
        {}
      ),

    displayName,
    sessionFromCandidate,
    _apiPrefix: portalV1Base,
    _isCrossOriginApi: () => true,
    _isDirectSalesforce: () => true,
    clearStoredSession,
  };
})(typeof window !== "undefined" ? window : globalThis);