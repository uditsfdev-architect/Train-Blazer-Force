# Deploying the candidate portal API (fix `/api/portal` 404 on GitHub Pages)

This repo holds **three** pieces in one git project:

| Path | Role |
|------|------|
| Repo root (`*.html`, `js/`, `loginportal/`) | Public site (GitHub Pages) |
| `portal-api/` | Node proxy: browser → Salesforce OAuth + `/portal/v1` |
| `salesforce/` | Apex source deployed to your org (`npm run sf:deploy`) |

The static site on **GitHub Pages** (`trainblazerforce.com`) cannot run `portal-api`. Browser calls to `/api/portal/*` hit GitHub’s 404 page unless you proxy them to a Node host.

## Recommended for live: GitHub Pages + Cloudflare Worker (no Render)

See **[CLOUDFLARE_LIVE.md](./CLOUDFLARE_LIVE.md)** — deploy `/api/portal` via `wrangler` CLI.

## Alternative: GitHub Pages + Render

GitHub Pages cannot serve `/api/portal`. The live login portal calls **portal-api on Render** directly (CORS + `X-Portal-Token` session).

1. Deploy `portal-api` on [Render](https://dashboard.render.com/) from this repo (`render.yaml`).
2. Add **all** `SF_*` env vars from `portal-api/.env.example` in the Render dashboard.
3. Copy the service URL into `js/tbf-config.js` → `LIVE_PORTAL_API_BASE`  
   (`https://YOUR-SERVICE.onrender.com/api/portal`), commit, push — GitHub Pages updates the login portal.
4. Test: https://trainblazerforce.com/loginportal/ → Console should show requests to Render, not `/api/portal` on GitHub.

## Optional: GitHub Pages + Cloudflare Worker (same-origin `/api/portal`)

1. Deploy `portal-api` (see [Render](#render-one-click) below).
2. In Cloudflare, add a Worker using [`cloudflare-portal-api-proxy.js`](./cloudflare-portal-api-proxy.js).
3. Set worker variable **`PORTAL_API_ORIGIN`** to your API base URL (no trailing slash), e.g. `https://tbf-portal-api.onrender.com`.
4. Add a route: `trainblazerforce.com/api/portal/*` → this worker.
5. Keep DNS for `trainblazerforce.com` on GitHub Pages as today.

Cookies stay **same-origin** (`trainblazerforce.com`), so HttpOnly session cookies work.

## Alternative: serve everything from `portal-api`

Point `trainblazerforce.com` DNS at the Node host instead of GitHub Pages. `portal-api` serves both `/api/portal` and the static site (`STATIC_ROOT=..`).

## Local development

```bash
cd portal-api
cp .env.example .env   # fill Salesforce values
npm start
```

Open **http://localhost:8787/loginportal/** (not the GitHub Pages URL).

## Render (one-click)

1. Open [Render Dashboard](https://dashboard.render.com/) → **New** → **Blueprint** (or Web Service from Git).
2. Connect repo `uditsfdev-architect/Train-Blazer-Force` and use [`render.yaml`](../render.yaml).
3. In the service **Environment**, add (copy values from your local `portal-api/.env`, never commit them):

   | Key | Notes |
   |-----|--------|
   | `SF_INSTANCE_URL` | `…my.salesforce.com` |
   | `SF_TOKEN_URL` | `…/services/oauth2/token` |
   | `SF_CLIENT_ID` / `SF_CLIENT_SECRET` | Connected App |
   | `SF_OAUTH_GRANT_TYPE` | `client_credentials` |
   | `SF_PORTAL_API_STYLE` | `v1` |
   | `PORTAL_SESSION_COOKIE_NAME` | `tbf_portal_session` |

4. Deploy; note the public URL (e.g. `https://tbf-portal-api.onrender.com`).

## Cloudflare Worker (same-origin `/api/portal`)

Requires `trainblazerforce.com` DNS on Cloudflare (orange cloud OK with GitHub Pages as origin for non-API paths, or use Worker route only).

```bash
cd deploy
npm install
npx wrangler login
npx wrangler secret put PORTAL_API_ORIGIN   # paste Render URL, no trailing slash
npm run deploy
```

In Cloudflare → **Workers** → your worker → **Triggers** → add route:  
`trainblazerforce.com/api/portal/*`

Verify:

```bash
curl -sI https://trainblazerforce.com/api/portal/dashboard | head -5
# Expect 401 JSON from portal-api, not GitHub 404 HTML
```