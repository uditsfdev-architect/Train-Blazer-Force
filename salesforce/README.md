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
| **Candidate portal (browser)** | `https://…salesforce-sites.com/services/apexrest/portal/v1/*` — `PortalRestResource` via `js/portal-api-client.js` |
| Homepage guest REST | `https://…salesforce-sites.com/services/apexrest/register`, etc. (`js/custom.js`) |
| Optional `portal-api` (OAuth) | `https://…my.salesforce.com/services/apexrest/portal/v1/*` if you use Connected App + Node |

Live portal calls **`PortalRestResource` v1** on the Experience Cloud site (no Connected App). Authenticated requests send **`X-Portal-Token`**. Responses use `{ success, data }`.

Guest site profile must allow Apex class **`PortalRestResource`**, and CORS must allow `https://trainblazerforce.com`.