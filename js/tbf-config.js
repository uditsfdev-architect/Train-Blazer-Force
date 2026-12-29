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

  /**
   * GitHub Pages cannot proxy /api/portal. After deploying portal-api on Render,
   * paste your service URL here (must include /api/portal).
   * Example: https://tbf-portal-api.onrender.com/api/portal
   */
  var LIVE_PORTAL_API_BASE = "https://tbf-portal-api.onrender.com/api/portal";

  var portalApiBase =
    isLivePortal && LIVE_PORTAL_API_BASE ? LIVE_PORTAL_API_BASE : "/api/portal";

  global.TBF_CONFIG = {
    environment: isLivePortal ? "live" : "non-live",
    portalDebug: true,
    publicSiteOrigin: PUBLIC_SITE,
    salesforceMyDomain: SF_MY_DOMAIN,
    salesforceExperienceSite: SF_SITE,
    salesforcePortalRestV1: SF_MY_DOMAIN + "/services/apexrest/portal/v1",
    salesforceGuestRestBase: SF_SITE + "/services/apexrest",
    livePortalApiBase: LIVE_PORTAL_API_BASE,
    portalApiBase: portalApiBase,
  };

  if (global.TBF_CONFIG.portalDebug && isLivePortal) {
    console.log("[TBF Portal] Live config", {
      host: host,
      portalApiBase: global.TBF_CONFIG.portalApiBase,
      salesforcePortalRestV1: global.TBF_CONFIG.salesforcePortalRestV1,
    });
  }
})(typeof window !== "undefined" ? window : globalThis);