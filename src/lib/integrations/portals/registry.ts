import type { PortalAdapter } from "./interface";
import type { PortalCatalogEntry, PortalCode } from "./types";
import { NinetyNineAcresAdapter } from "./ninety-nine-acres/adapter";
import { HousingAdapter } from "./housing/adapter";
import { MagicbricksAdapter } from "./magicbricks/adapter";
import { JustdialAdapter } from "./justdial/adapter";
import { NobrokerAdapter } from "./nobroker/adapter";

const adapters: Record<PortalCode, PortalAdapter> = {
  "99acres": new NinetyNineAcresAdapter(),
  housing: new HousingAdapter(),
  magicbricks: new MagicbricksAdapter(),
  justdial: new JustdialAdapter(),
  nobroker: new NobrokerAdapter(),
};

const catalogMeta: Record<
  PortalCode,
  Pick<PortalCatalogEntry, "website" | "setupInstructions" | "apiAvailabilityNote">
> = {
  "99acres": {
    website: "https://www.99acres.com",
    setupInstructions: [
      "Request an authorized XML / partner feed from 99acres business support.",
      "Store feed credentials in Sambhaal (encrypted). Demo Mode works without credentials.",
      "Lead webhooks use a shared secret header: x-sambhal-portal-secret.",
    ],
    apiAvailabilityNote:
      "No unrestricted public publishing API. Uses authorized XML feed + webhook/email lead ingest.",
  },
  housing: {
    website: "https://housing.com",
    setupInstructions: [
      "Apply for Housing.com broker / developer API access.",
      "Paste client id/secret once approved. Until then use Demo Mode.",
      "Configure webhook URL: /api/webhooks/portals/housing",
    ],
    apiAvailabilityNote:
      "Official REST partner APIs when approved. Demo adapters simulate mapping only.",
  },
  magicbricks: {
    website: "https://www.magicbricks.com",
    setupInstructions: [
      "Request Magicbricks channel partner credentials.",
      "Enable lead push to Sambhaal webhook after approval.",
      "Publishing stays Pending Approval until partner status is live.",
    ],
    apiAvailabilityNote:
      "Partner REST + email lead fallbacks. Live publish is never faked as successful.",
  },
  justdial: {
    website: "https://www.justdial.com",
    setupInstructions: [
      "Justdial typically uses authorized CSV / manual listing workflows.",
      "Export mapped CSV from Distribution, then upload via Justdial partner tools.",
      "Inbound enquiries can be forwarded by email/webhook payload to Sambhaal.",
    ],
    apiAvailabilityNote:
      "No open public publish API assumed. CSV/manual strategy with email lead ingest.",
  },
  nobroker: {
    website: "https://www.nobroker.in",
    setupInstructions: [
      "Connect NoBroker owner/broker workspace credentials when available.",
      "Use manual checklist + mapped payload until API access is granted.",
      "Webhook path: /api/webhooks/portals/nobroker",
    ],
    apiAvailabilityNote:
      "Manual/authorized workflows by default. Demo Mode simulates local queue only.",
  },
};

export function getPortalAdapter(code: PortalCode): PortalAdapter {
  return adapters[code];
}

export function listPortalAdapters(): PortalAdapter[] {
  return Object.values(adapters);
}

export function getPortalCatalog(): PortalCatalogEntry[] {
  return listPortalAdapters().map((adapter) => ({
    code: adapter.code,
    name: adapter.name,
    website: catalogMeta[adapter.code].website,
    defaultStrategy: adapter.strategy,
    capabilities: adapter.capabilities,
    setupInstructions: catalogMeta[adapter.code].setupInstructions,
    apiAvailabilityNote: catalogMeta[adapter.code].apiAvailabilityNote,
  }));
}
