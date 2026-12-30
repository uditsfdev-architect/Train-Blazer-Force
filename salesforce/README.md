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
| **Portal login (browser, guest REST)** | `POST https://…salesforce-sites.com/services/apexrest/portal/?reqtype=verifyLogin` via `js/portal-api-client.js` |
| Homepage guest REST | `https://…salesforce-sites.com/services/apexrest/register`, etc. (`js/custom.js`) |
| Portal v1 (server / integration user only) | `https://…my.salesforce.com/services/apexrest/portal/v1/*` — used by optional `portal-api` Node proxy |

The live login portal calls **`PortalAuthAPI`** on the Experience Cloud site (no Connected App), same pattern as registration. After login, dashboard data comes from the **`candidate`** JSON returned on `verifyLogin` (stored in the browser session).

Ensure the **Experience Cloud site guest profile** can access Apex class `PortalAuthAPI` (and CORS allows `https://trainblazerforce.com`).