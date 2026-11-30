import { BasePortalAdapter } from "../base-adapter";
import type { PortalCapabilities, PortalPropertyPayload } from "../types";
import { mapMagicbricksProperty, normalizeMagicbricksLead } from "./mapper";

export class MagicbricksAdapter extends BasePortalAdapter {
  readonly code = "magicbricks" as const;
  readonly name = "Magicbricks";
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
    emailLeads: true,
  };

  mapProperty(property: PortalPropertyPayload) {
    return mapMagicbricksProperty(property);
  }

  normalizeLead(payload: Record<string, unknown>) {
    return normalizeMagicbricksLead(payload);
  }
}
