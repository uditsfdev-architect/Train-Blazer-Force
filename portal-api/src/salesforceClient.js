import {
  PortalProxyError,
  createOAuthHelpers,
  genericMessageForStatus,
} from "./salesforceOAuth.js";
import { portalLog, redactPortalJsonForLog } from "./portalLog.js";

export { PortalProxyError } from "./salesforceOAuth.js";

export function createSalesforceClient(config, fetchImpl = globalThis.fetch) {
  const oauth = createOAuthHelpers(config, fetchImpl);

  function assertConfigured() {
    if (!config.sf.portalBaseUrl || !config.sf.tokenUrl) {
      throw new PortalProxyError(
        "Portal API is not configured on the server.",
        503
      );
    }
  }

  async function portalRequest(method, path, { portalToken, body } = {}) {
    assertConfigured();
    const url = `${config.sf.portalBaseUrl}/${path.replace(/^\//, "")}`;

    const doFetch = async (token) => {
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      };
      if (portalToken) {
        headers["X-Portal-Token"] = portalToken;
      }
      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      const res = await fetchImpl(url, {
        method,
        headers,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(oauth.requestTimeoutMs),
      });
      const raw = await oauth.readJsonSafe(res);
      return { res, raw };
    };

    let token = await oauth.getAccessToken();
    let { res, raw } = await doFetch(token);

    if (oauth.isSalesforceTokenRejected(res.status, raw)) {
      oauth.clearAccessToken();
      token = await oauth.refreshAccessToken();
      ({ res, raw } = await doFetch(token));
    }

    portalLog("← SF portal/v1 response", {
      method,
      path,
      status: res.status,
      body: redactPortalJsonForLog(raw),
    });

    if (res.ok && raw?.success === true) {
      return raw.data;
    }

    const message =
      (raw && typeof raw === "object" && !Array.isArray(raw) && raw.message) ||
      genericMessageForStatus(res.status);

    throw new PortalProxyError(message, res.status);
  }

  return {
    login: (username, password) =>
      portalRequest("POST", "auth/login", {
        body: { username, password },
      }),
    forgot: (username) =>
      portalRequest("POST", "auth/forgot", { body: { username } }),
    logout: (portalToken) =>
      portalRequest("POST", "auth/logout", { portalToken }),
    getDashboard: (portalToken) =>
      portalRequest("GET", "dashboard", { portalToken }),
    getAnnouncements: (portalToken) =>
      portalRequest("GET", "announcements", { portalToken }),
    getCalendar: (portalToken) =>
      portalRequest("GET", "calendar", { portalToken }),
    getAssignments: (portalToken) =>
      portalRequest("GET", "assignments", { portalToken }),
    getAttendance: (portalToken) =>
      portalRequest("GET", "attendance", { portalToken }),
    getJourney: (portalToken) =>
      portalRequest("GET", "journey", { portalToken }),
    getCertificate: (portalToken) =>
      portalRequest("GET", "certificate", { portalToken }),
    submitAssignment: (portalToken, assignmentId, payload) =>
      portalRequest("POST", `assignments/${encodeURIComponent(assignmentId)}/submit`, {
        portalToken,
        body: payload,
      }),
    completeTopic: (portalToken, topicKey) =>
      portalRequest(
        "POST",
        `progress/topics/${encodeURIComponent(topicKey)}/complete`,
        { portalToken }
      ),
  };
}