/* Browser client — calls /api/portal only (never Salesforce). */
(function (global) {
  "use strict";

  const API_PREFIX = "/api/portal";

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
      response = await fetch(`${API_PREFIX}${path}`, init);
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
      throw new PortalApiError(
        json.message || "Request failed.",
        response.status,
        json
      );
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