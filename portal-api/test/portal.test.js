import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createPortalRouter } from "../src/routes/portal.js";
import {
  resetLoginRateLimitForTests,
} from "../src/rateLimit.js";

function createMockSf(overrides = {}) {
  return {
    login: async () => ({
      sessionToken: "a".repeat(64),
      expiresAt: "2026-12-28T18:30:00Z",
      candidate: { id: "c1", firstName: "Test" },
    }),
    forgot: async () => ({
      message:
        "If the account exists, password assistance instructions will be sent.",
    }),
    logout: async () => ({}),
    getDashboard: async () => ({ id: "c1", journey: { topics: [] } }),
    getAssignments: async () => ({ assignments: [] }),
    submitAssignment: async () => ({
      submissionId: "s1",
      status: "submitted",
    }),
    completeTopic: async () => ({ journey: { percentComplete: 10 } }),
    ...overrides,
  };
}

function mockReq({ method, body, cookie, headers = {} }) {
  const req = new EventEmitter();
  req.method = method;
  req.headers = { ...headers };
  if (cookie) {
    req.headers.cookie = `tbf_portal_session=${cookie}`;
  }
  req.socket = { remoteAddress: "10.0.0.1" };
  queueMicrotask(() => {
    if (body !== undefined) {
      req.emit("data", JSON.stringify(body));
    }
    req.emit("end");
  });
  return req;
}

function mockRes() {
  return {
    statusCode: 0,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
    end(payload) {
      this.body = payload;
    },
  };
}

async function route(router, pathname, req) {
  const res = mockRes();
  await router(req, res, pathname);
  return {
    status: res.statusCode,
    json: res.body ? JSON.parse(res.body) : {},
    headers: res.headers,
  };
}

beforeEach(() => {
  resetLoginRateLimitForTests();
  process.env.PORTAL_SESSION_COOKIE_NAME = "tbf_portal_session";
  process.env.NODE_ENV = "test";
});

test("cross-origin login returns sessionToken in JSON", async () => {
  process.env.PORTAL_CORS_ORIGINS = "https://trainblazerforce.com";
  const router = createPortalRouter(createMockSf());
  const result = await route(
    router,
    "/api/portal/auth/login",
    mockReq({
      method: "POST",
      body: { username: "a@b.com", password: "secret" },
      headers: {
        origin: "https://trainblazerforce.com",
        host: "tbf-portal-api.onrender.com",
      },
    })
  );
  assert.equal(result.status, 200);
  assert.ok(result.json.data.sessionToken);
});

test("login success sets HttpOnly cookie and omits sessionToken from JSON", async () => {
  const router = createPortalRouter(createMockSf());
  const result = await route(
    router,
    "/api/portal/auth/login",
    mockReq({
      method: "POST",
      body: { username: "a@b.com", password: "secret" },
    })
  );
  assert.equal(result.status, 200);
  assert.equal(result.json.success, true);
  assert.ok(result.json.data.candidate);
  assert.equal(result.json.data.sessionToken, undefined);
  assert.match(String(result.headers["Set-Cookie"]), /HttpOnly/);
  assert.match(String(result.headers["Set-Cookie"]), /tbf_portal_session=/);
});

test("login wrong password returns 401", async () => {
  const { PortalProxyError } = await import("../src/salesforceClient.js");
  const router = createPortalRouter(
    createMockSf({
      login: async () => {
        throw new PortalProxyError("bad", 401);
      },
    })
  );
  const result = await route(
    router,
    "/api/portal/auth/login",
    mockReq({
      method: "POST",
      body: { username: "a@b.com", password: "wrong" },
    })
  );
  assert.equal(result.status, 401);
  assert.match(result.json.message, /Invalid username or password/i);
});

test("dashboard accepts X-Portal-Token header", async () => {
  const router = createPortalRouter(createMockSf());
  const result = await route(
    router,
    "/api/portal/dashboard",
    mockReq({
      method: "GET",
      headers: { "x-portal-token": "b".repeat(64) },
    })
  );
  assert.equal(result.status, 200);
});

test("dashboard without cookie returns 401", async () => {
  const router = createPortalRouter(createMockSf());
  const result = await route(
    router,
    "/api/portal/dashboard",
    mockReq({ method: "GET" })
  );
  assert.equal(result.status, 401);
});

test("submit assignment returns 409 when graded", async () => {
  const { PortalProxyError } = await import("../src/salesforceClient.js");
  const router = createPortalRouter(
    createMockSf({
      submitAssignment: async () => {
        throw new PortalProxyError(
          "This assignment has already been graded.",
          409
        );
      },
    })
  );
  const result = await route(
    router,
    "/api/portal/assignments/a1/submit",
    mockReq({
      method: "POST",
      cookie: "tok",
      body: { submissionText: "answer" },
    })
  );
  assert.equal(result.status, 409);
});

test("expired portal token clears cookie on 401", async () => {
  const { PortalProxyError } = await import("../src/salesforceClient.js");
  const router = createPortalRouter(
    createMockSf({
      getDashboard: async () => {
        throw new PortalProxyError("expired", 401);
      },
    })
  );
  const result = await route(
    router,
    "/api/portal/dashboard",
    mockReq({ method: "GET", cookie: "expiredtok" })
  );
  assert.equal(result.status, 401);
  assert.match(String(result.headers["Set-Cookie"] || ""), /Max-Age=0|Expires=/);
});

test("empty dashboard loads with valid cookie", async () => {
  const router = createPortalRouter(
    createMockSf({
      getDashboard: async () => ({
        id: "c1",
        announcements: [],
        assignments: [],
        journey: { topics: [], percentComplete: 0 },
      }),
    })
  );
  const result = await route(
    router,
    "/api/portal/dashboard",
    mockReq({ method: "GET", cookie: "valid" })
  );
  assert.equal(result.status, 200);
  assert.deepEqual(result.json.data.journey.topics, []);
});