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
  var host =
    typeof global.location !== "undefined" && global.location.hostname
      ? global.location.hostname
      : "";
  var isLivePortal =
    host === "trainblazerforce.com" || host === "www.trainblazerforce.com";

  global.TBF_CONFIG = {
    environment: isLivePortal ? "live" : "non-live",
    /** Verbose browser console logs for live portal testing (DevTools → Console). */
    portalDebug: true,
    publicSiteOrigin: PUBLIC_SITE,
    salesforceMyDomain: SF_MY_DOMAIN,
    salesforceExperienceSite: SF_SITE,
    salesforcePortalRestV1: SF_MY_DOMAIN + "/services/apexrest/portal/v1",
    salesforceGuestRestBase: SF_SITE + "/services/apexrest",
    /** Same-origin on trainblazerforce.com — requires /api/portal proxy to portal-api. */
    portalApiBase: "/api/portal",
  };

  if (global.TBF_CONFIG.portalDebug && isLivePortal) {
    console.log("[TBF Portal] Live config", {
      host: host,
      portalApiBase: global.TBF_CONFIG.portalApiBase,
      salesforcePortalRestV1: global.TBF_CONFIG.salesforcePortalRestV1,
    });
  }
})(typeof window !== "undefined" ? window : globalThis);