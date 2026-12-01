import { BasePortalAdapter } from "../base-adapter";
import type { PortalCapabilities } from "../types";
import type { PortalPropertyPayload } from "../types";
import { mapNinetyNineAcresProperty, normalizeNinetyNineAcresLead } from "./mapper";

export class NinetyNineAcresAdapter extends BasePortalAdapter {
  readonly code = "99acres" as const;
  readonly name = "99acres";
  readonly strategy = "xml_feed" as const;
  readonly capabilities: PortalCapabilities = {
    connect: true,
    validateProperty: true,
    publishProperty: true,
    updateProperty: true,
    removeProperty: true,
    normalizeLead: true,
    webhookLeads: true,
    apiLeads: false,
    emailLeads: true,
  };

  mapProperty(property: PortalPropertyPayload) {
    return mapNinetyNineAcresProperty(property);
  }

  normalizeLead(payload: Record<string, unknown>) {
    return normalizeNinetyNineAcresLead(payload);
  }
}
