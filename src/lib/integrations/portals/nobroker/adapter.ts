import { BasePortalAdapter } from "../base-adapter";
import type { PortalCapabilities, PortalPropertyPayload } from "../types";
import { mapNobrokerProperty, normalizeNobrokerLead } from "./mapper";

export class NobrokerAdapter extends BasePortalAdapter {
  readonly code = "nobroker" as const;
  readonly name = "NoBroker";
  readonly strategy = "manual" as const;
  readonly capabilities: PortalCapabilities = {
    connect: true,
    validateProperty: true,
    publishProperty: true, // manual workflow with preview/export
    updateProperty: true,
    removeProperty: true,
    normalizeLead: true,
    webhookLeads: true,
    apiLeads: false,
    emailLeads: true,
  };

  mapProperty(property: PortalPropertyPayload) {
    return mapNobrokerProperty(property);
  }

  normalizeLead(payload: Record<string, unknown>) {
    return normalizeNobrokerLead(payload);
  }
}
