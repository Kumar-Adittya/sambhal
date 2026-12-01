import type { PortalCapabilities, PortalCode, PortalStrategy } from "./types";

export type PortalSeedCatalog = {
  code: PortalCode;
  name: string;
  strategy: PortalStrategy;
  capabilities: PortalCapabilities;
  setupNotes: string;
};

export const PORTAL_SEED_CATALOG: PortalSeedCatalog[] = [
  {
    code: "99acres",
    name: "99acres",
    strategy: "xml_feed",
    capabilities: {
      connect: true,
      validateProperty: true,
      publishProperty: true,
      updateProperty: true,
      removeProperty: true,
      normalizeLead: true,
      webhookLeads: true,
      apiLeads: false,
      emailLeads: true,
    },
    setupNotes:
      "Request authorized XML/partner feed. Demo Mode works without credentials. Webhook: /api/webhooks/portals/99acres",
  },
  {
    code: "housing",
    name: "Housing.com",
    strategy: "rest_api",
    capabilities: {
      connect: true,
      validateProperty: true,
      publishProperty: true,
      updateProperty: true,
      removeProperty: true,
      normalizeLead: true,
      webhookLeads: true,
      apiLeads: true,
      emailLeads: false,
    },
    setupNotes:
      "Apply for Housing.com broker API access. Webhook: /api/webhooks/portals/housing",
  },
  {
    code: "magicbricks",
    name: "Magicbricks",
    strategy: "rest_api",
    capabilities: {
      connect: true,
      validateProperty: true,
      publishProperty: true,
      updateProperty: true,
      removeProperty: true,
      normalizeLead: true,
      webhookLeads: true,
      apiLeads: true,
      emailLeads: true,
    },
    setupNotes:
      "Request Magicbricks channel partner credentials. Live publish stays pending until approved.",
  },
  {
    code: "justdial",
    name: "Justdial",
    strategy: "csv_export",
    capabilities: {
      connect: true,
      validateProperty: true,
      publishProperty: true,
      updateProperty: false,
      removeProperty: false,
      normalizeLead: true,
      webhookLeads: false,
      apiLeads: false,
      emailLeads: true,
    },
    setupNotes:
      "Use authorized CSV/manual workflows. Export mapped CSV from Distribution.",
  },
  {
    code: "nobroker",
    name: "NoBroker",
    strategy: "manual",
    capabilities: {
      connect: true,
      validateProperty: true,
      publishProperty: true,
      updateProperty: true,
      removeProperty: true,
      normalizeLead: true,
      webhookLeads: true,
      apiLeads: false,
      emailLeads: true,
    },
    setupNotes:
      "Manual/authorized workflows by default. Webhook: /api/webhooks/portals/nobroker",
  },
];
