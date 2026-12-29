# Salesforce org (`uddeveloper`)

Source for the candidate portal REST API (`PortalRestResource` at `/services/apexrest/portal/v1/*`). This folder is the **Salesforce DX** project; the static site and `portal-api` live at the repo root.

## Prerequisites

- [Salesforce CLI](https://developer.salesforce.com/tools/salesforcecli) (`sf`)
- Authenticated org (local alias **`uddeveloper`** → `uddeveloper@gmail.com`, org `00D2v000001UZK4EAO`)

```bash
sf org login web --alias uddeveloper --instance-url https://login.salesforce.com
```

## Common commands (run from `salesforce/`)

```bash
# Deploy portal Apex to the org after edits
sf project deploy start --target-org uddeveloper

# Run portal tests in the org
sf apex run test --target-org uddeveloper --tests PortalApiTest --result-format human --synchronous

# Pull latest portal classes from the org
sf project retrieve start --target-org uddeveloper \
  --metadata ApexClass:PortalRestResource ApexClass:PortalAuthAPI ApexClass:PortalAuthService \
  ApexClass:PortalActionService ApexClass:PortalQueryService \
  ApexClass:PortalCandidateJsonBuilder ApexClass:PortalException ApexClass:PortalApiTest
```

## How this connects to the website

| Layer | URL |
|-------|-----|
| Public site | `https://trainblazerforce.com/` |
| Candidate login UI | `https://trainblazerforce.com/loginportal/` |
| Browser portal API | `https://trainblazerforce.com/api/portal/*` (must proxy to Node — see `deploy/README.md`) |
| Portal Apex REST (v1) | `https://d2v000001uzk4eao-dev-ed.my.salesforce.com/services/apexrest/portal/v1/*` |
| Homepage guest REST | `https://d2v000001uzk4eao-dev-ed.my.salesforce-sites.com/services/apexrest/*` |

**Why not call My Domain REST directly from the browser?** Every v1 call requires a **Connected App OAuth** access token on the server (`portal-api` + `SF_CLIENT_SECRET` in `.env`). The browser on GitHub Pages cannot hold that secret. `js/tbf-config.js` documents both domains; `portal-api/.env` already points `SF_INSTANCE_URL` at your My Domain.

Public registration uses **guest REST** on the Experience Cloud site (`js/custom.js`). The **signed-in portal** uses `portal-api` → OAuth → v1 Apex on My Domain.