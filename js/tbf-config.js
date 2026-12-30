/**
 * Train Blazer Force — public URLs.
 *
 * Candidate portal: direct PortalRestResource v1 on Experience Cloud (guest REST).
 *   https://…salesforce-sites.com/services/apexrest/portal/v1/*
 *
 * Registration: …/services/apexrest/register (js/custom.js).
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
    portalTransport: "salesforce-v1-direct",
    portalDebug: true,
    publicSiteOrigin: PUBLIC_SITE,
    salesforceMyDomain: SF_MY_DOMAIN,
    salesforceExperienceSite: SF_SITE,
    /** Browser → PortalRestResource (no Connected App). */
    salesforcePortalV1Base: SF_SITE + "/services/apexrest/portal/v1",
    salesforceGuestRestBase: SF_SITE + "/services/apexrest",
  };

  if (global.TBF_CONFIG.portalDebug && isLivePortal) {
    console.log("[TBF Portal] Live config", {
      host: host,
      salesforcePortalV1Base: global.TBF_CONFIG.salesforcePortalV1Base,
    });
  }
})(typeof window !== "undefined" ? window : globalThis);