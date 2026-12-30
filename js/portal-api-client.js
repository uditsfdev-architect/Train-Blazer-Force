/* Direct Salesforce guest REST on Experience Cloud (same pattern as registration). */
(function (global) {
  "use strict";

  const SESSION_TOKEN_KEY = "tbf_portal_session_token";
  const SESSION_EXPIRES_KEY = "tbf_portal_session_expires";
  const CANDIDATE_KEY = "tbf_portal_candidate";

  function portalLog(level, message, detail) {
    if (global.TBF_CONFIG && global.TBF_CONFIG.portalDebug === false) return;
    const prefix = "[TBF Portal API]";
    const payload = detail !== undefined ? [message, detail] : [message];
    if (level === "error") console.error(prefix, ...payload);
    else if (level === "warn") console.warn(prefix, ...payload);
    else console.log(prefix, ...payload);
  }

  function portalLegacyBase() {
    const base =
      global.TBF_CONFIG?.salesforceGuestRestBase ||
      "https://d2v000001uzk4eao-dev-ed.my.salesforce-sites.com/services/apexrest";
    return base.replace(/\/$/, "") + "/portal";
  }

  function legacyUrl(reqtype) {
    return `${portalLegacyBase()}/?reqtype=${encodeURIComponent(reqtype)}`;
  }

  class PortalApiError extends Error {
    constructor(message, status = 500, body) {
      super(message);
      this.name = "PortalApiError";
      this.status = status;
      this.body = body;
    }
  }

  function clearStoredSession() {
    try {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
      sessionStorage.removeItem(SESSION_EXPIRES_KEY);
      sessionStorage.removeItem(CANDIDATE_KEY);
    } catch (_) {}
  }

  function saveStoredSession(raw) {
    if (!raw?.sessionToken || !raw?.candidate) return;
    try {
      sessionStorage.setItem(SESSION_TOKEN_KEY, raw.sessionToken);
      if (raw.expiresAt) sessionStorage.setItem(SESSION_EXPIRES_KEY, raw.expiresAt);
      sessionStorage.setItem(CANDIDATE_KEY, JSON.stringify(raw.candidate));
    } catch (_) {}
  }

  function getStoredCandidate() {
    try {
      const exp = sessionStorage.getItem(SESSION_EXPIRES_KEY);
      if (exp && Date.now() > Date.parse(exp)) {
        clearStoredSession();
        throw new PortalApiError(
          "Your session has expired. Please sign in again.",
          401
        );
      }
      const raw = sessionStorage.getItem(CANDIDATE_KEY);
      if (!raw) {
        throw new PortalApiError(
          "Your session has expired. Please sign in again.",
          401
        );
      }
      return JSON.parse(raw);
    } catch (err) {
      if (err instanceof PortalApiError) throw err;
      throw new PortalApiError(
        "Your session has expired. Please sign in again.",
        401
      );
    }
  }

  async function legacyPost(reqtype, body) {
    const url = legacyUrl(reqtype);
    portalLog("info", "→ Salesforce guest REST", {
      reqtype,
      url,
      body:
        reqtype === "verifyLogin"
          ? { username: body?.username, password: "[redacted]" }
          : body,
    });

    let response;
    try {
      response = await fetch(url, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body || {}),
      });
    } catch (networkErr) {
      portalLog("error", "Network failure", { url, error: String(networkErr) });
      throw new PortalApiError(
        "Unable to reach the Salesforce portal. Check your connection or CORS on the Experience Cloud site.",
        0
      );
    }

    let json = {};
    try {
      json = await response.json();
    } catch {
      json = {};
    }

    portalLog(json.success ? "info" : "warn", "← Salesforce", {
      reqtype,
      status: response.status,
      success: json.success,
      message: json.message,
    });

    if (!response.ok || json.success !== true) {
      const message = json.message || "Request failed.";
      const status =
        reqtype === "verifyLogin" && response.status === 401
          ? 401
          : response.status >= 400
            ? response.status
            : 401;
      throw new PortalApiError(
        reqtype === "verifyLogin" ? message || "Invalid username or password." : message,
        status,
        json
      );
    }

    return json;
  }

  function notOnGuestApi() {
    throw new PortalApiError(
      "This action requires the portal v1 API on the server. Direct site login supports view-only data from your sign-in.",
      503
    );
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
      const raw = await legacyPost("verifyLogin", { username, password });
      if (!raw.sessionToken) {
        throw new PortalApiError(
          "Login succeeded but no session was returned from Salesforce.",
          500
        );
      }
      saveStoredSession(raw);
      return { candidate: raw.candidate, expiresAt: raw.expiresAt };
    },

    forgot: async (username) => {
      const raw = await legacyPost("forgetpassword", { username });
      return { message: raw.message };
    },

    logout: async () => {
      clearStoredSession();
      return {};
    },

    getDashboard: async () => getStoredCandidate(),

    getAnnouncements: async () => {
      const c = getStoredCandidate();
      return { announcements: c.announcements || [] };
    },

    getCalendar: async () => {
      const c = getStoredCandidate();
      return { batchCalendar: c.batchCalendar || {} };
    },

    getAssignments: async () => {
      const c = getStoredCandidate();
      return { assignments: c.assignments || [] };
    },

    getAttendance: async () => {
      const c = getStoredCandidate();
      return { attendance: c.attendance || {} };
    },

    getJourney: async () => {
      const c = getStoredCandidate();
      return { journey: c.journey || {} };
    },

    getCertificate: async () => {
      const c = getStoredCandidate();
      return { certificate: c.certificate || {} };
    },

    submitAssignment: notOnGuestApi,
    completeTopic: notOnGuestApi,

    displayName,
    sessionFromCandidate,
    _apiPrefix: () => portalLegacyBase(),
    _isCrossOriginApi: () => true,
    _isDirectSalesforce: () => true,
    clearStoredSession,
  };
})(typeof window !== "undefined" ? window : globalThis);