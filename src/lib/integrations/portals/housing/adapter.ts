import { BasePortalAdapter } from "../base-adapter";
import type { PortalCapabilities, PortalPropertyPayload } from "../types";
import { mapHousingProperty, normalizeHousingLead } from "./mapper";

export class HousingAdapter extends BasePortalAdapter {
  readonly code = "housing" as const;
  readonly name = "Housing.com";
  readonly strategy = "rest_api" as const;
  readonly capabilities: PortalCapabilities = {
    connect: true,
    validateProperty: true,
    publishProperty: true,
    updateProperty: true,
    removeProperty: true,
    normalizeLead: true,
    webhookLeads: true,
    apiLeads: true,
    emailLeads: false,
  };

  mapProperty(property: PortalPropertyPayload) {
    return mapHousingProperty(property);
  }

  normalizeLead(payload: Record<string, unknown>) {
    return normalizeHousingLead(payload);
  }
}
