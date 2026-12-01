import { BasePortalAdapter } from "../base-adapter";
import type { PortalCapabilities, PortalPropertyPayload } from "../types";
import { mapJustdialProperty, normalizeJustdialLead } from "./mapper";

export class JustdialAdapter extends BasePortalAdapter {
  readonly code = "justdial" as const;
  readonly name = "Justdial";
  readonly strategy = "csv_export" as const;
  readonly capabilities: PortalCapabilities = {
    connect: true,
    validateProperty: true,
    publishProperty: true, // authorized CSV / manual workflow only
    updateProperty: false,
    removeProperty: false,
    normalizeLead: true,
    webhookLeads: false,
    apiLeads: false,
    emailLeads: true,
  };

  mapProperty(property: PortalPropertyPayload) {
    return mapJustdialProperty(property);
  }

  normalizeLead(payload: Record<string, unknown>) {
    return normalizeJustdialLead(payload);
  }
}
