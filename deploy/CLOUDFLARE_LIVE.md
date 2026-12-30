# Live portal without Render (Cloudflare Worker + GitHub Pages)

GitHub Pages serves the site. A **Cloudflare Worker** on `/api/portal/*` talks to Salesforce (OAuth secrets stay on Cloudflare, not in the browser).

Requirements:

- Domain **trainblazerforce.com** DNS on **Cloudflare** (orange cloud OK; origin can stay GitHub Pages for HTML).

## One-time setup (terminal, not Render)

From the repo:

```bash
cd deploy
npm install
npx wrangler login
```

Set Salesforce secrets (paste values from `portal-api/.env` when prompted):

```bash
npx wrangler secret put SF_INSTANCE_URL
npx wrangler secret put SF_TOKEN_URL
npx wrangler secret put SF_CLIENT_ID
npx wrangler secret put SF_CLIENT_SECRET
```

Deploy:

```bash
npm run deploy
```

## Verify

Open: **https://trainblazerforce.com/api/portal/health**  
Expected: `{"success":true,"data":{"status":"ok","service":"tbf-portal-worker"}}`

Then hard-refresh **https://trainblazerforce.com/loginportal/** — the red banner should disappear.

## GitHub Pages origin

In Cloudflare → **DNS**, your `trainblazerforce.com` records should point at GitHub Pages as today. The Worker **route** only intercepts `/api/portal*`.

## Optional: run portal-api at home / VPS instead

If you host Node yourself (no Cloudflare Workers), set `LIVE_PORTAL_API_BASE` in `js/tbf-config.js` to your HTTPS API URL, or use same-origin `/api/portal` behind your reverse proxy.

Local dev: `cd portal-api && npm start` → http://localhost:8787/loginportal/