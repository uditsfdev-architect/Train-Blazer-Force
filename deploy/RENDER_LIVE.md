# Fix live portal CORS / “Failed to fetch” on trainblazerforce.com

If the browser console shows **CORS blocked** or **Failed to fetch** when calling  
`https://tbf-portal-api.onrender.com/api/portal/...`, the portal-api **Web Service is not running on Render** yet.

Render’s placeholder response has **no `Access-Control-Allow-Origin` header**, so Chrome reports a CORS error even though the real fix is **deploy the service**.

**Fastest path:** [Deploy Blueprint on Render](https://dashboard.render.com/blueprint/new?repo=https://github.com/uditsfdev-architect/Train-Blazer-Force) → when prompted, add the `SF_*` environment variables from your `portal-api/.env` → wait for **Live**.

## Quick check

Open in a new tab:

**https://tbf-portal-api.onrender.com/api/portal/health**

| What you see | Meaning |
|--------------|---------|
| `{"success":true,"data":{"status":"ok",...}}` | API is live — retry login portal |
| `Not Found` / blank + `x-render-routing: no-server` | **Not deployed** — follow steps below |

## Deploy portal-api on Render (one time)

1. Go to [Render Dashboard](https://dashboard.render.com/) and sign in with GitHub.
2. **New +** → **Web Service** (or **Blueprint** if you prefer `render.yaml`).
3. Connect repository **`uditsfdev-architect/Train-Blazer-Force`**.
4. Settings:
   - **Name:** `tbf-portal-api` (must match `js/tbf-config.js` URL)
   - **Root directory:** `portal-api`
   - **Build:** `npm install`
   - **Start:** `npm start`
   - **Instance:** Free is fine (cold starts ~30s)
5. **Environment** → add variables (copy from your local `portal-api/.env`):

   - `SF_INSTANCE_URL` = `https://d2v000001uzk4eao-dev-ed.my.salesforce.com`
   - `SF_TOKEN_URL` = `…/services/oauth2/token`
   - `SF_CLIENT_ID`, `SF_CLIENT_SECRET`
   - `SF_OAUTH_GRANT_TYPE` = `client_credentials`
   - `SF_PORTAL_API_STYLE` = `v1`
   - `NODE_ENV` = `production`
   - `PORTAL_DEBUG` = `1`
   - `PORTAL_CORS_ORIGINS` = `https://trainblazerforce.com,https://www.trainblazerforce.com`
   - `STATIC_ROOT` = `..`

6. **Create Web Service** and wait until status is **Live**.
7. Confirm health URL returns JSON (step above).
8. Test login: https://trainblazerforce.com/loginportal/ (hard refresh).

If Render gives a **different hostname** (e.g. `https://tbf-portal-api-xxxx.onrender.com`), update `LIVE_PORTAL_API_BASE` in `js/tbf-config.js`, commit, and push so GitHub Pages picks up the new URL.

## Temporary test without Render (ngrok)

If `portal-api` is already running locally (`npm run dev` on port 8787):

```bash
npx ngrok http 8787
```

1. Copy the `https://….ngrok-free.app` URL.
2. Set `LIVE_PORTAL_API_BASE` in `js/tbf-config.js` to `https://YOUR-SUBDOMAIN.ngrok-free.app/api/portal`, commit, push.
3. Add the ngrok origin to `PORTAL_CORS_ORIGINS` in `portal-api/.env` and restart (or add to Render later).

This is for **testing only** — use Render for production.

## After deploy — expected console

```text
[TBF Portal API] → request  url: "https://tbf-portal-api.onrender.com/api/portal/dashboard"
[TBF Portal API] ← response status: 401   (before login — normal)
```