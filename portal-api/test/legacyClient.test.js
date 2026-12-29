import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createLegacySalesforceClient } from "../src/salesforceLegacyClient.js";
import { resetLegacySessionsForTests } from "../src/legacySessionStore.js";

const config = {
  sf: {
    legacyPortalBaseUrl: "https://example.my.salesforce.com/services/apexrest/portal",
    tokenUrl: "https://example.my.salesforce.com/services/oauth2/token",
    grantType: "client_credentials",
    clientId: "id",
    clientSecret: "secret",
  },
};

beforeEach(() => {
  resetLegacySessionsForTests();
});

test("legacy login stores session and getDashboard returns candidate", async () => {
  let calls = 0;
  const fetchImpl = async (url, init) => {
    calls += 1;
    if (url.includes("/oauth2/token")) {
      return {
        ok: true,
        status: 200,
        text: async () => JSON.stringify({ access_token: "sf", expires_in: 3600 }),
      };
    }
    assert.match(url, /reqtype=verifyLogin/);
    assert.equal(init.method, "POST");
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          success: true,
          message: "Login successful.",
          action: "verifyLogin",
          sessionToken: "tok123",
          expiresAt: "2099-01-01T00:00:00Z",
          candidate: { id: "c1", firstName: "Asha", journey: { percentComplete: 0 } },
        }),
    };
  };

  const sf = createLegacySalesforceClient(config, fetchImpl);
  const login = await sf.login("a@b.com", "pass");
  assert.equal(login.sessionToken, "tok123");
  assert.equal(calls, 2);

  const dashboard = await sf.getDashboard("tok123");
  assert.equal(dashboard.id, "c1");
  assert.equal(calls, 2);
});

test("legacy getDashboard without session returns 401", async () => {
  const sf = createLegacySalesforceClient(config, async () => ({
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ access_token: "sf", expires_in: 3600 }),
  }));
  await assert.rejects(
    () => sf.getDashboard("missing"),
    (err) => err.status === 401
  );
});