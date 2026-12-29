const REQUEST_TIMEOUT_MS = 15_000;

export class PortalProxyError extends Error {
  constructor(message, status = 500) {
    super(message);
    this.name = "PortalProxyError";
    this.status = status;
  }
}

export function genericMessageForStatus(status) {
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

export async function readJsonSafe(res) {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

export function createOAuthHelpers(config, fetchImpl) {
  let accessToken = null;
  let accessTokenExpiresAt = 0;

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

  function clearAccessToken() {
    accessToken = null;
    accessTokenExpiresAt = 0;
  }

  return {
    requestTimeoutMs: REQUEST_TIMEOUT_MS,
    getAccessToken,
    refreshAccessToken,
    clearAccessToken,
    isSalesforceTokenRejected,
    readJsonSafe,
  };
}