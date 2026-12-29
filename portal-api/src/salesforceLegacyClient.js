import {
  PortalProxyError,
  createOAuthHelpers,
  genericMessageForStatus,
} from "./salesforceOAuth.js";
import {
  clearLegacySession,
  getLegacySession,
  saveLegacySession,
} from "./legacySessionStore.js";

const NOT_ON_LEGACY =
  "This action requires the Salesforce portal/v1 API. Deploy Portal API v1 or contact support.";

/**
 * Adapts PortalAuthAPI (POST /services/apexrest/portal/?reqtype=…).
 * Session restore uses server-side cache from login (Apex has no GET dashboard).
 */
export function createLegacySalesforceClient(config, fetchImpl = globalThis.fetch) {
  const oauth = createOAuthHelpers(config, fetchImpl);

  function assertConfigured() {
    if (!config.sf.legacyPortalBaseUrl || !config.sf.tokenUrl) {
      throw new PortalProxyError(
        "Portal API is not configured on the server.",
        503
      );
    }
  }

  async function legacyPost(reqType, body) {
    assertConfigured();
    const url = `${config.sf.legacyPortalBaseUrl}/?reqtype=${encodeURIComponent(reqType)}`;

    const doFetch = async (token) => {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body || {}),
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

    if (res.ok && raw?.success === true) {
      return raw;
    }

    const status = res.status >= 400 ? res.status : 500;
    const message =
      (raw && typeof raw === "object" && raw.message) ||
      genericMessageForStatus(status);

    throw new PortalProxyError(
      reqType === "verifyLogin" && status === 401
        ? "Invalid username or password."
        : message,
      status
    );
  }

  function candidateOr401(portalToken) {
    const row = getLegacySession(portalToken);
    if (!row) {
      throw new PortalProxyError(
        "Your session has expired. Please sign in again.",
        401
      );
    }
    return row.candidate;
  }

  function notSupported() {
    throw new PortalProxyError(NOT_ON_LEGACY, 503);
  }

  return {
    login: async (username, password) => {
      const raw = await legacyPost("verifyLogin", { username, password });
      if (!raw.sessionToken) {
        throw new PortalProxyError(
          "Login succeeded but no session was returned from Salesforce.",
          500
        );
      }
      const result = {
        sessionToken: raw.sessionToken,
        expiresAt: raw.expiresAt,
        candidate: raw.candidate || {},
      };
      saveLegacySession(result.sessionToken, {
        candidate: result.candidate,
        expiresAt: result.expiresAt,
      });
      return result;
    },
    forgot: async (username) => {
      const raw = await legacyPost("forgetpassword", { username });
      return { message: raw.message };
    },
    logout: async (portalToken) => {
      clearLegacySession(portalToken);
      return {};
    },
    getDashboard: async (portalToken) => candidateOr401(portalToken),
    getAnnouncements: async (portalToken) => ({
      announcements: candidateOr401(portalToken).announcements || [],
    }),
    getCalendar: async (portalToken) => ({
      batchCalendar: candidateOr401(portalToken).batchCalendar || {},
    }),
    getAssignments: async (portalToken) => ({
      assignments: candidateOr401(portalToken).assignments || [],
    }),
    getAttendance: async (portalToken) => ({
      attendance: candidateOr401(portalToken).attendance || {},
    }),
    getJourney: async (portalToken) => ({
      journey: candidateOr401(portalToken).journey || {},
    }),
    getCertificate: async (portalToken) => ({
      certificate: candidateOr401(portalToken).certificate || {},
    }),
    submitAssignment: notSupported,
    completeTopic: notSupported,
  };
}