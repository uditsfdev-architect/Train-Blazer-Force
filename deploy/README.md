# Deploying the candidate portal API (fix `/api/portal` 404 on GitHub Pages)

The static site on **GitHub Pages** (`trainblazerforce.com`) cannot run `portal-api`. Browser calls to `/api/portal/*` hit GitHub’s 404 page unless you proxy them to a Node host.

## Recommended: GitHub Pages + Cloudflare Worker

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

Use [`render.yaml`](../render.yaml) in the repo root: connect the repo in Render, add env vars from `portal-api/.env.example`, deploy.