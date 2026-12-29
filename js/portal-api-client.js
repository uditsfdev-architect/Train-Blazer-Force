/* Browser client — calls /api/portal only (never Salesforce). */
(function (global) {
  "use strict";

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
    const init = {
      method,
      credentials: "include",
      headers: { Accept: "application/json" },
    };
    if (body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(`${apiPrefix()}${path}`, init);
    } catch {
      throw new PortalApiError(
        "Unable to reach the portal server. Start portal-api or check your connection.",
        0
      );
    }

    let json = {};
    try {
      json = await response.json();
    } catch {
      json = {};
    }

    if (!response.ok || json.success === false) {
      let message = json.message || "Request failed.";
      if (isHtmlPortal404(response, json)) {
        message =
          "Portal API is not reachable on trainblazerforce.com. GitHub Pages cannot run Node — proxy /api/portal to portal-api (deploy/README.md). Salesforce REST lives at " +
          salesforcePortalHint() +
          " and is reached via that proxy, not directly from the browser.";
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
  };
})(typeof window !== "undefined" ? window : globalThis);