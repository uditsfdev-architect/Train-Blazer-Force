/**
 * Train Blazer Force — public URLs.
 *
 * Candidate portal: direct guest REST on Experience Cloud (like registration).
 *   POST …/salesforce-sites.com/services/apexrest/portal/?reqtype=verifyLogin
 *
 * Homepage registration: same host, paths /register, /checkEmail, /websiteData.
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
    /** Browser calls Salesforce site REST directly (no Connected App / Node proxy). */
    portalTransport: "salesforce-sites-direct",
    portalDebug: true,
    publicSiteOrigin: PUBLIC_SITE,
    salesforceMyDomain: SF_MY_DOMAIN,
    salesforceExperienceSite: SF_SITE,
    salesforcePortalRestV1: SF_MY_DOMAIN + "/services/apexrest/portal/v1",
    salesforceGuestRestBase: SF_SITE + "/services/apexrest",
    salesforcePortalLegacy: SF_SITE + "/services/apexrest/portal",
    portalApiBase: null,
  };

  if (global.TBF_CONFIG.portalDebug && isLivePortal) {
    console.log("[TBF Portal] Live config", {
      host: host,
      portalTransport: global.TBF_CONFIG.portalTransport,
      salesforcePortalLegacy: global.TBF_CONFIG.salesforcePortalLegacy,
    });
  }
})(typeof window !== "undefined" ? window : globalThis);