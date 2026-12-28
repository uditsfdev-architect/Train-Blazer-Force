const REQUEST_TIMEOUT_MS = 15_000;

export function createSalesforceClient(config, fetchImpl = globalThis.fetch) {
  let accessToken = null;
  let accessTokenExpiresAt = 0;

  function assertConfigured() {
    if (!config.sf.portalBaseUrl || !config.sf.tokenUrl) {
      throw new PortalProxyError(
        "Portal API is not configured on the server.",
        503
      );
    }
  }

  async function refreshAccessToken() {
    const { sf } = config;
    const body = new URLSearchParams();
    body.set("grant_type", sf.grantType);
    body.set("client_id", sf.clientId);
    body.set("client_secret", sf.clientSecret);
    if (sf.grantType === "password") {
      body.set("username", sf.integrationUsername);
      body.set("password", sf.integrationPassword);
    }

    const res = await fetchImpl(sf.tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const raw = await readJsonSafe(res);
    if (!res.ok || !raw.access_token) {
      const sfError = raw.error ? String(raw.error) : "oauth_failed";
      const sfDesc = raw.error_description
        ? String(raw.error_description)
        : `HTTP ${res.status}`;
      console.error(
        "[portal-api] Salesforce OAuth token failed:",
        sfError,
        "-",
        sfDesc
      );
      if (sfError === "invalid_grant") {
        console.error(
          "[portal-api] Fix: verify SF_INTEGRATION_USERNAME / SF_INTEGRATION_PASSWORD in .env, " +
            "Connected App allows username-password flow, and password includes security token if required."
        );
      }
      throw new PortalProxyError(
        "Unable to connect to Salesforce. Please try again later or contact support.",
        503
      );
    }

    accessToken = raw.access_token;
    const expiresIn = Number(raw.expires_in) || 3600;
    accessTokenExpiresAt = Date.now() + expiresIn * 1000 - 60_000;
    return accessToken;
  }

  async function getAccessToken() {
    if (accessToken && Date.now() < accessTokenExpiresAt) {
      return accessToken;
    }
    return refreshAccessToken();
  }

  function isSalesforceTokenRejected(status, raw) {
    return status === 401 && Array.isArray(raw);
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
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const raw = await readJsonSafe(res);
      return { res, raw };
    };

    let token = await getAccessToken();
    let { res, raw } = await doFetch(token);

    if (isSalesforceTokenRejected(res.status, raw)) {
      accessToken = null;
      token = await refreshAccessToken();
      ({ res, raw } = await doFetch(token));
    }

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

export class PortalProxyError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = "PortalProxyError";
    this.status = status;
  }
}

async function readJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function genericMessageForStatus(status) {
  switch (status) {
    case 400:
      return "Please check your input and try again.";
    case 401:
      return "Your session has expired. Please sign in again.";
    case 403:
      return "Your batch has not been assigned yet.";
    case 404:
      return "The requested item was not found.";
    case 409:
      return "This assignment has already been graded.";
    case 413:
      return "Uploaded files are too large (maximum 3 MB total).";
    case 429:
      return "Too many attempts. Try again in 15 minutes.";
    default:
      return "Something went wrong. Please try again in a moment.";
  }
}