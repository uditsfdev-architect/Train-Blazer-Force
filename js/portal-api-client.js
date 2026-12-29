/* Browser client — calls /api/portal only (never Salesforce). */
(function (global) {
  "use strict";

  function portalLog(level, message, detail) {
    if (global.TBF_CONFIG && global.TBF_CONFIG.portalDebug === false) return;
    const prefix = "[TBF Portal API]";
    const payload = detail !== undefined ? [message, detail] : [message];
    if (level === "error") console.error(prefix, ...payload);
    else if (level === "warn") console.warn(prefix, ...payload);
    else console.log(prefix, ...payload);
  }

  function apiPrefix() {
    const meta = document.querySelector('meta[name="tbf-portal-api-base"]');
    const fromMeta = meta?.getAttribute("content")?.trim();
    if (fromMeta) return fromMeta.replace(/\/$/, "");
    const fromConfig = global.TBF_CONFIG?.portalApiBase;
    if (fromConfig) return String(fromConfig).replace(/\/$/, "");
    return "/api/portal";
  }

  function salesforcePortalHint() {
    const my = global.TBF_CONFIG?.salesforceMyDomain || "your-org.my.salesforce.com";
    return `${my}/services/apexrest/portal/v1`;
  }

  function isHtmlPortal404(response, json) {
    return (
      response.status === 404 &&
      (!json || json.success === undefined) &&
      (response.headers.get("server") || "").toLowerCase().includes("github")
    );
  }

  class PortalApiError extends Error {
    constructor(message, status, body) {
      super(message);
      this.name = "PortalApiError";
      this.status = status;
      this.body = body;
    }
  }

  async function request(method, path, body) {
    const url = `${apiPrefix()}${path}`;
    const init = {
      method,
      credentials: "include",
      headers: { Accept: "application/json" },
    };
    if (body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    const logBody =
      body && path.indexOf("/auth/login") !== -1
        ? { username: body.username, password: "[redacted]" }
        : body;

    portalLog("info", "→ request", { method, url, body: logBody });

    let response;
    try {
      response = await fetch(url, init);
    } catch (networkErr) {
      portalLog("error", "Network failure", { url, error: String(networkErr) });
      throw new PortalApiError(
        "Unable to reach the live portal API. Check that /api/portal is proxied to portal-api (deploy/README.md).",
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
      "← response",
      {
        method,
        url,
        status: response.status,
        server: response.headers.get("server") || null,
        success: json.success,
        message: json.message,
      }
    );

    if (!response.ok || json.success === false) {
      let message = json.message || "Request failed.";
      if (isHtmlPortal404(response, json)) {
        portalLog("error", "GitHub Pages 404 — portal API not proxied", {
          hint: salesforcePortalHint(),
        });
        message =
          "Live portal API is not reachable. Proxy /api/portal on trainblazerforce.com to portal-api (see deploy/README.md). Salesforce REST: " +
          salesforcePortalHint();
      }
      throw new PortalApiError(message, response.status, json);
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
    login: (username, password) =>
      request("POST", "/auth/login", { username, password }),
    forgot: (username) => request("POST", "/auth/forgot", { username }),
    logout: () => request("POST", "/auth/logout"),
    getDashboard: () => request("GET", "/dashboard"),
    getAnnouncements: () => request("GET", "/announcements"),
    getCalendar: () => request("GET", "/calendar"),
    getAssignments: () => request("GET", "/assignments"),
    getAttendance: () => request("GET", "/attendance"),
    getJourney: () => request("GET", "/journey"),
    getCertificate: () => request("GET", "/certificate"),
    submitAssignment: (assignmentId, payload) =>
      request("POST", `/assignments/${encodeURIComponent(assignmentId)}/submit`, payload),
    completeTopic: (topicKey) =>
      request("POST", `/progress/topics/${encodeURIComponent(topicKey)}/complete`),
    displayName,
    sessionFromCandidate,
    _apiPrefix: apiPrefix,
  };
})(typeof window !== "undefined" ? window : globalThis);