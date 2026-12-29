#!/usr/bin/env node
/**
 * Quick smoke check: portal-api up, Salesforce OAuth, v1 REST reachable.
 * Run from repo root: npm run verify:local
 * Requires portal-api/.env (see portal-api/.env.example).
 */
import { loadEnvFile } from "../portal-api/src/loadEnv.js";
import { loadConfig } from "../portal-api/src/config.js";
import { createOAuthHelpers } from "../portal-api/src/salesforceOAuth.js";

loadEnvFile();
const config = loadConfig();
const port = config.port;
const base = `http://127.0.0.1:${port}`;

let failed = false;
function ok(msg) {
  console.log("✓", msg);
}
function bad(msg) {
  console.error("✗", msg);
  failed = true;
}

try {
  const r = await fetch(`${base}/loginportal/`);
  if (r.ok) ok(`portal-api serves static site (${base}/loginportal/)`);
  else bad(`portal-api static returned HTTP ${r.status} — run: npm run dev`);
} catch {
  bad(`Cannot reach portal-api on ${base} — run: npm run dev`);
}

const { sf } = config;
if (!sf.instanceUrl || !sf.clientId) {
  bad("Missing SF_* vars in portal-api/.env");
} else {
  try {
    const oauth = createOAuthHelpers(config, fetch);
    await oauth.getAccessToken();
    ok("Salesforce OAuth token");
    const r = await fetch(`${sf.portalBaseUrl}/dashboard`, {
      headers: {
        Authorization: `Bearer ${await oauth.getAccessToken()}`,
        Accept: "application/json",
      },
    });
    const text = await r.text();
    if (r.status === 401 && text.includes("session")) {
      ok("Portal v1 REST is deployed (dashboard expects X-Portal-Token)");
    } else if (r.status === 404) {
      bad("Portal v1 REST not found — deploy salesforce/: npm run sf:deploy");
    } else {
      ok(`Portal v1 REST responded HTTP ${r.status}`);
    }
  } catch (e) {
    bad(`Salesforce check failed: ${e.message}`);
  }
}

console.log(
  "\nProduction: trainblazerforce.com still needs portal-api on Render + Cloudflare proxy — see deploy/README.md"
);
process.exit(failed ? 1 : 0);