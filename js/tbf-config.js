/**
 * Train Blazer Force — public URLs (edit here when domains change).
 *
 * Candidate portal (login, dashboard): browser → same-origin /api/portal → portal-api
 * adds OAuth → Salesforce My Domain REST /services/apexrest/portal/v1/*
 *
 * Homepage registration: browser → Experience Cloud site guest REST (no OAuth secret).
 */
(function (global) {
  "use strict";

  var SF_MY_DOMAIN = "https://d2v000001uzk4eao-dev-ed.my.salesforce.com";
  var SF_SITE = "https://d2v000001uzk4eao-dev-ed.my.salesforce-sites.com";
  var PUBLIC_SITE = "https://trainblazerforce.com";

  global.TBF_CONFIG = {
    publicSiteOrigin: PUBLIC_SITE,
    salesforceMyDomain: SF_MY_DOMAIN,
    salesforceExperienceSite: SF_SITE,
    /** Portal v1 Apex REST (called by portal-api with Connected App OAuth, not from browser). */
    salesforcePortalRestV1: SF_MY_DOMAIN + "/services/apexrest/portal/v1",
    /** Guest Apex REST on Experience Cloud (homepage forms). */
    salesforceGuestRestBase: SF_SITE + "/services/apexrest",
    /**
     * Browser portal API. On trainblazerforce.com this must be proxied to portal-api
     * (see deploy/README.md). Local dev: use http://localhost:8787/loginportal/
     */
    portalApiBase: "/api/portal",
  };
})(typeof window !== "undefined" ? window : globalThis);