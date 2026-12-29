import http from "node:http";
import path from "node:path";
import fs from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { loadEnvFile } from "./loadEnv.js";
import { loadConfig } from "./config.js";
import { createSalesforceClientForConfig } from "./createSalesforceClientForConfig.js";
import { createPortalRouter } from "./routes/portal.js";
import { applyPortalCors } from "./portalCors.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function warnIfSalesforceNotConfigured(config) {
  const { sf } = config;
  const missing = [];
  if (!sf.instanceUrl) missing.push("SF_INSTANCE_URL");
  if (!sf.tokenUrl) missing.push("SF_TOKEN_URL");
  if (!sf.clientId) missing.push("SF_CLIENT_ID");
  if (!sf.clientSecret) missing.push("SF_CLIENT_SECRET");
  if (sf.grantType === "password") {
    if (!sf.integrationUsername) missing.push("SF_INTEGRATION_USERNAME");
    if (!sf.integrationPassword) missing.push("SF_INTEGRATION_PASSWORD");
  }
  if (missing.length === 0) return;

  console.warn(
    "\n[portal-api] Salesforce is not fully configured. Missing:",
    missing.join(", ")
  );
  console.warn(
    "[portal-api] Copy portal-api/.env.example to portal-api/.env and set values, then restart.\n"
  );
}

async function main() {
  const envFile = loadEnvFile();
  if (!envFile.loaded) {
    console.warn(
      `[portal-api] No .env file at ${envFile.path} — using process environment only.`
    );
    console.warn(
      "[portal-api] Run: cp .env.example .env  (from the portal-api folder)\n"
    );
  } else {
    console.log(`[portal-api] Loaded ${envFile.path}`);
  }

  const config = loadConfig();
  warnIfSalesforceNotConfigured(config);
  console.log(
    `[portal-api] Salesforce portal style: ${config.portalApiStyle} (${config.portalApiStyle === "v1" ? config.sf.portalBaseUrl : config.sf.legacyPortalBaseUrl})`
  );
  const sf = createSalesforceClientForConfig(config);
  const portalRouter = createPortalRouter(sf);
  const staticRoot = path.resolve(__dirname, "..", config.staticRoot);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
    const pathname = url.pathname;

    res.setHeader("X-Content-Type-Options", "nosniff");

    if (pathname.startsWith("/api/portal")) {
      applyPortalCors(req, res);
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }
      try {
        await portalRouter(req, res, pathname);
      } catch (err) {
        console.error("[portal-api] Unhandled route error:", err);
        if (!res.writableEnded) {
          res.statusCode = 500;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.end(
            JSON.stringify({
              success: false,
              message: "Something went wrong. Please try again in a moment.",
            })
          );
        }
      }
      return;
    }

    if (req.method !== "GET" && req.method !== "HEAD") {
      res.writeHead(405);
      res.end();
      return;
    }

    await serveStatic(req, res, staticRoot, pathname);
  });

  server.listen(config.port, () => {
    console.log(
      `TBF portal API listening on http://localhost:${config.port} (static: ${staticRoot})`
    );
  });
}

async function serveStatic(req, res, root, pathname) {
  let rel = pathname === "/" ? "/index.html" : pathname;
  if (rel.endsWith("/")) rel += "index.html";
  const filePath = path.normalize(path.join(root, rel));
  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    res.end();
    return;
  }
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error("not file");
    if (req.method === "HEAD") {
      res.writeHead(200);
      res.end();
      return;
    }
    const data = await fs.readFile(filePath);
    res.writeHead(200, { "Content-Type": contentType(filePath) });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end("Not found");
  }
}

function contentType(filePath) {
  if (filePath.endsWith(".html")) return "text/html; charset=utf-8";
  if (filePath.endsWith(".js")) return "application/javascript; charset=utf-8";
  if (filePath.endsWith(".css")) return "text/css; charset=utf-8";
  if (filePath.endsWith(".png")) return "image/png";
  if (filePath.endsWith(".json")) return "application/json; charset=utf-8";
  return "application/octet-stream";
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});