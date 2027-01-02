import {
  getPortalTokenFromRequest,
  setPortalSessionCookie,
  clearPortalSessionCookie,
} from "../cookies.js";
import { checkLoginRateLimit } from "../rateLimit.js";
import { PortalProxyError } from "../salesforceClient.js";
import { portalLog, portalLogWarn, redactPortalJsonForLog } from "../portalLog.js";
import { isCrossOriginPortalRequest } from "../portalCors.js";

const MAX_SUBMIT_BYTES = 3 * 1024 * 1024;

export function createPortalRouter(sf) {
  return async function portalRouter(req, res, pathname) {
    const started = Date.now();
    const logResult = (status, extra) => {
      portalLog(req.method, pathname, "→", status, `${Date.now() - started}ms`, extra || "");
    };
    portalLog("incoming", req.method, pathname);
    try {
      if (pathname === "/api/portal/health" && req.method === "GET") {
        logResult(200, "ok");
        return sendJson(res, 200, {
          success: true,
          data: { status: "ok", service: "tbf-portal-api" },
        });
      }
      if (pathname === "/api/portal/auth/login" && req.method === "POST") {
        return handleLogin(req, res, sf, logResult);
      }
      if (pathname === "/api/portal/auth/forgot" && req.method === "POST") {
        return handleForgot(req, res, sf);
      }
      if (pathname === "/api/portal/auth/logout" && req.method === "POST") {
        return handleLogout(req, res, sf);
      }

      const portalToken = getPortalTokenFromRequest(req);
      if (!portalToken) {
        logResult(401, "no cookie");
        return sendJson(res, 401, {
          success: false,
          message: "Your session has expired. Please sign in again.",
        });
      }

      if (pathname === "/api/portal/dashboard" && req.method === "GET") {
        const data = await sf.getDashboard(portalToken);
        logResult(200);
        return sendJson(res, 200, { success: true, data });
      }
      if (pathname === "/api/portal/announcements" && req.method === "GET") {
        const data = await sf.getAnnouncements(portalToken);
        return sendJson(res, 200, { success: true, data });
      }
      if (pathname === "/api/portal/calendar" && req.method === "GET") {
        const data = await sf.getCalendar(portalToken);
        return sendJson(res, 200, { success: true, data });
      }
      if (pathname === "/api/portal/assignments" && req.method === "GET") {
        const data = await sf.getAssignments(portalToken);
        return sendJson(res, 200, { success: true, data });
      }
      if (pathname === "/api/portal/attendance" && req.method === "GET") {
        const data = await sf.getAttendance(portalToken);
        return sendJson(res, 200, { success: true, data });
      }
      if (pathname === "/api/portal/journey" && req.method === "GET") {
        const data = await sf.getJourney(portalToken);
        return sendJson(res, 200, { success: true, data });
      }
      if (pathname === "/api/portal/certificate" && req.method === "GET") {
        const data = await sf.getCertificate(portalToken);
        return sendJson(res, 200, { success: true, data });
      }

      const submitMatch = pathname.match(
        /^\/api\/portal\/assignments\/([^/]+)\/submit$/
      );
      if (submitMatch && req.method === "POST") {
        const body = await readJsonBody(req);
        validateSubmitBody(body);
        const data = await sf.submitAssignment(
          portalToken,
          decodeURIComponent(submitMatch[1]),
          body
        );
        return sendJson(res, 200, { success: true, data });
      }

      const topicMatch = pathname.match(
        /^\/api\/portal\/progress\/topics\/([^/]+)\/complete$/
      );
      if (topicMatch && req.method === "POST") {
        const data = await sf.completeTopic(
          portalToken,
          decodeURIComponent(topicMatch[1])
        );
        return sendJson(res, 200, { success: true, data });
      }

      logResult(404);
      sendJson(res, 404, { success: false, message: "Not found." });
    } catch (err) {
      if (err instanceof PortalProxyError) {
        portalLogWarn(pathname, "Salesforce/proxy error", err.status, err.message);
        if (err.status === 401 && pathname !== "/api/portal/auth/login") {
          clearPortalSessionCookie(res);
        }
        logResult(err.status, err.message);
        return sendJson(res, err.status, {
          success: false,
          message: err.message,
        });
      }
      portalLogWarn(pathname, "Unhandled error", err);
      logResult(500);
      sendJson(res, 500, {
        success: false,
        message: "Something went wrong. Please try again in a moment.",
      });
    }
  };
}

async function handleLogin(req, res, sf, logResult) {
  const ip = req.socket?.remoteAddress || "";
  if (!checkLoginRateLimit(ip)) {
    logResult?.(429, "rate limited");
    return sendJson(res, 429, {
      success: false,
      message: "Too many attempts. Try again in 15 minutes.",
    });
  }

  const body = await readJsonBody(req);
  const username = String(body.username || "").trim();
  const password = String(body.password || "");

  if (!username || !password) {
    logResult?.(400, "missing fields");
    return sendJson(res, 400, {
      success: false,
      message: "Username and password are required.",
    });
  }

  portalLog("auth/login attempt", username);
  let data;
  try {
    data = await sf.login(username, password);
  } catch (err) {
    if (err instanceof PortalProxyError && err.status === 401) {
      logResult?.(401, "invalid credentials");
      return sendJson(res, 401, {
        success: false,
        message: "Invalid username or password.",
      });
    }
    if (err instanceof PortalProxyError && err.status === 429) {
      logResult?.(429, "SF locked");
      return sendJson(res, 429, {
        success: false,
        message: "Too many attempts. Try again in 15 minutes.",
      });
    }
    if (err instanceof PortalProxyError && err.status === 503) {
      logResult?.(503, err.message);
      return sendJson(res, 503, {
        success: false,
        message: err.message,
      });
    }
    throw err;
  }

  portalLog("auth/login ok", username);
  setPortalSessionCookie(res, data.sessionToken, data.expiresAt);
  const payload = {
    candidate: data.candidate,
    expiresAt: data.expiresAt,
  };
  if (isCrossOriginPortalRequest(req)) {
    payload.sessionToken = data.sessionToken;
    logResult?.(200, "cross-origin token in body");
  } else {
    logResult?.(200, "cookie set");
  }
  return sendJson(res, 200, {
    success: true,
    data: payload,
  });
}

async function handleForgot(req, res, sf) {
  const body = await readJsonBody(req);
  const username = String(body.username || "").trim();
  if (!username) {
    return sendJson(res, 400, {
      success: false,
      message: "Username is required.",
    });
  }
  const data = await sf.forgot(username);
  return sendJson(res, 200, {
    success: true,
    data: data || {},
    message: data?.message,
  });
}

async function handleLogout(req, res, sf) {
  const portalToken = getPortalTokenFromRequest(req);
  if (portalToken) {
    try {
      await sf.logout(portalToken);
    } catch {
      /* still clear local cookie */
    }
  }
  clearPortalSessionCookie(res);
  return sendJson(res, 200, { success: true, data: {} });
}

function validateSubmitBody(body) {
  const link = body.submissionLink ? String(body.submissionLink).trim() : "";
  const text = body.submissionText ? String(body.submissionText).trim() : "";
  const files = Array.isArray(body.files) ? body.files : [];

  if (!link && !text && files.length === 0) {
    throw new PortalProxyError(
      "Add a link, written answer, or at least one file.",
      400
    );
  }
  if (link && !/^https?:\/\//i.test(link)) {
    throw new PortalProxyError(
      "Submission link must start with http:// or https://",
      400
    );
  }
  if (files.length > 3) {
    throw new PortalProxyError("Maximum 3 files allowed.", 400);
  }

  let totalBytes = 0;
  for (const file of files) {
    const b64 = String(file.base64 || "");
    totalBytes += Math.floor((b64.length * 3) / 4);
  }
  if (totalBytes > MAX_SUBMIT_BYTES) {
    throw new PortalProxyError(
      "Uploaded files are too large (maximum 3 MB total).",
      413
    );
  }
}

function sendJson(res, status, payload) {
  portalLog("← /api/portal response", {
    status,
    body: redactPortalJsonForLog(payload),
  });
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 6 * 1024 * 1024) {
        reject(new PortalProxyError("Request body too large.", 413));
        req.destroy();
      }
    });
    req.on("end", () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new PortalProxyError("Invalid JSON body.", 400));
      }
    });
    req.on("error", reject);
  });
}