function required(name, value) {
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

export function loadConfig() {
  const sfInstance = process.env.SF_INSTANCE_URL?.replace(/\/$/, "") || "";
  const portalApiStyle = (
    process.env.SF_PORTAL_API_STYLE || "v1"
  ).toLowerCase();
  return {
    port: Number(process.env.PORT || 8787),
    nodeEnv: process.env.NODE_ENV || "development",
    staticRoot: process.env.STATIC_ROOT || "..",
    cookieName: process.env.PORTAL_SESSION_COOKIE_NAME || "tbf_portal_session",
    cookieSecure: process.env.NODE_ENV === "production",
    portalApiStyle,
    sf: {
      instanceUrl: sfInstance,
      legacyPortalBaseUrl: sfInstance
        ? `${sfInstance}/services/apexrest/portal`
        : "",
      portalBaseUrl: sfInstance
        ? `${sfInstance}/services/apexrest/portal/v1`
        : "",
      tokenUrl: process.env.SF_TOKEN_URL || "",
      clientId: process.env.SF_CLIENT_ID || "",
      clientSecret: process.env.SF_CLIENT_SECRET || "",
      grantType: process.env.SF_OAUTH_GRANT_TYPE || "client_credentials",
      integrationUsername: process.env.SF_INTEGRATION_USERNAME || "",
      /** For password grant: often `password` + security token (no space), unless IP is relaxed. */
      integrationPassword: buildIntegrationPassword(),
    },
  };
}

function buildIntegrationPassword() {
  const password = process.env.SF_INTEGRATION_PASSWORD || "";
  const token = process.env.SF_SECURITY_TOKEN || "";
  if (!token) return password;
  if (password.endsWith(token)) return password;
  return password + token;
}