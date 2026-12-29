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

| Layer | Repo path | Host |
|-------|-----------|------|
| Marketing / login UI | `/`, `/loginportal/` | GitHub Pages (`trainblazerforce.com`) |
| Browser → API | `js/portal-api-client.js` | `/api/portal/*` on **same origin** |
| Node proxy | `portal-api/` | Render (prod) or `localhost:8787` (dev) |
| Salesforce REST | `salesforce/force-app/.../PortalRestResource.cls` | `{my-domain}.my.salesforce.com/services/apexrest/portal/v1` |

`portal-api` uses **My Domain** (`…my.salesforce.com`), not the Experience Cloud `…salesforce-sites.com` URL.

Public registration on the homepage still calls legacy guest REST on the site URL (`js/custom.js`); the **signed-in portal** goes through `portal-api` → v1 Apex.