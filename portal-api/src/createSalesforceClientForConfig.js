import { loadConfig } from "./config.js";
import { createSalesforceClient } from "./salesforceClient.js";
import { createLegacySalesforceClient } from "./salesforceLegacyClient.js";

export function createSalesforceClientForConfig(config = loadConfig(), fetchImpl) {
  const style = (config.portalApiStyle || "v1").toLowerCase();
  if (style === "v1") {
    return fetchImpl
      ? createSalesforceClient(config, fetchImpl)
      : createSalesforceClient(config);
  }
  return fetchImpl
    ? createLegacySalesforceClient(config, fetchImpl)
    : createLegacySalesforceClient(config);
}