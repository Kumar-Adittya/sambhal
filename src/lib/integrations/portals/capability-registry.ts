import type { PortalCode } from "./types";
import { PORTAL_CODES } from "./types";

/** Phase 5 capability keys — separate from boolean adapter feature flags. */
export const CAPABILITY_KEYS = [
  "property_publish",
  "property_update",
  "property_delist",
  "lead_webhook",
  "lead_api",
  "lead_email",
  "xml_feed",
  "csv_export",
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];

export type CapabilitySupport = "supported" | "unsupported" | "unknown";

export type CapabilityApproval = "not_required" | "pending" | "approved" | "rejected" | "unknown";

export type CapabilityRecord = {
  key: CapabilityKey;
  status: CapabilitySupport;
  verification_source: string;
  approval_status: CapabilityApproval;
  last_verified_at: string | null;
  required_credentials: string[];
  documentation_url: string | null;
  notes: string;
};

export type PortalCapabilityMatrix = {
  portal_code: PortalCode;
  display_name: string;
  adapter_class: "placeholder" | "production";
  production_ready: false; // never true without verified live API testing
  capabilities: CapabilityRecord[];
};

/**
 * Honest capability matrix.
 * Status is based on partner documentation availability known to Sambhal — not mock tests.
 * No portal is marked production_ready here.
 */
const MATRIX: Record<PortalCode, Omit<PortalCapabilityMatrix, "portal_code">> = {
  "99acres": {
    display_name: "99acres",
    adapter_class: "placeholder",
    production_ready: false,
    capabilities: [
      cap("property_publish", "unknown", "Partner XML/feed programs exist commercially; no official public API docs in-repo.", "pending", ["feed_username", "feed_password", "account_id"], "https://www.99acres.com", "Authorized XML feed when partner-approved."),
      cap("property_update", "unknown", "Same as publish via feed refresh.", "pending", ["feed_username", "feed_password"], "https://www.99acres.com", "Depends on partner feed contract."),
      cap("property_delist", "unknown", "Partner-dependent feed/API.", "pending", ["feed_username", "feed_password"], null, "Unknown without partner docs."),
      cap("lead_webhook", "supported", "Sambhaal webhook receiver implemented; partner signature scheme TBD.", "pending", ["webhook_secret"], null, "Inbound path /api/webhooks/portals/99acres — partner must push."),
      cap("lead_api", "unsupported", "No public lead pull API documented for Sambhaal integration.", "not_required", [], null, "Use webhook or email."),
      cap("lead_email", "supported", "Authorized email/API ingest fallback in Sambhaal.", "not_required", ["account_slug"], null, "POST /api/portal/leads/ingest"),
      cap("xml_feed", "supported", "Sambhaal generates authorized XML export locally; partner upload required.", "pending", ["feed_username", "feed_password"], null, "Export ≠ live publication."),
      cap("csv_export", "supported", "Sambhaal CSV export available for manual workflows.", "not_required", [], null, "Authorized manual upload."),
    ],
  },
  housing: {
    display_name: "Housing.com",
    adapter_class: "placeholder",
    production_ready: false,
    capabilities: [
      cap("property_publish", "unknown", "Broker/developer API rumored; no official docs verified in Sambhaal.", "pending", ["client_id", "client_secret", "api_key"], "https://housing.com", "Placeholder adapter only."),
      cap("property_update", "unknown", "Same as publish.", "pending", ["client_id", "client_secret"], "https://housing.com", ""),
      cap("property_delist", "unknown", "Same as publish.", "pending", ["client_id", "client_secret"], null, ""),
      cap("lead_webhook", "supported", "Sambhaal webhook receiver ready; partner push + signature pending.", "pending", ["webhook_secret", "client_id"], null, "/api/webhooks/portals/housing"),
      cap("lead_api", "unknown", "Partner API may support lead pull — unverified.", "pending", ["client_id", "client_secret"], null, "Polling stub only until docs exist."),
      cap("lead_email", "unsupported", "Not the primary Housing channel in Sambhaal catalog.", "not_required", [], null, ""),
      cap("xml_feed", "unsupported", "Housing strategy is REST-oriented in Sambhaal catalog.", "not_required", [], null, ""),
      cap("csv_export", "supported", "Mapped export for manual fallback.", "not_required", [], null, ""),
    ],
  },
  magicbricks: {
    display_name: "Magicbricks",
    adapter_class: "placeholder",
    production_ready: false,
    capabilities: [
      cap("property_publish", "unknown", "Channel partner programs; official API docs not verified in-repo.", "pending", ["api_key", "client_id", "client_secret", "account_id"], "https://www.magicbricks.com", "Placeholder adapter."),
      cap("property_update", "unknown", "Partner-dependent.", "pending", ["api_key", "client_secret"], "https://www.magicbricks.com", ""),
      cap("property_delist", "unknown", "Partner-dependent.", "pending", ["api_key"], null, ""),
      cap("lead_webhook", "supported", "Sambhaal webhook path implemented.", "pending", ["webhook_secret"], null, "/api/webhooks/portals/magicbricks"),
      cap("lead_api", "unknown", "Unverified partner lead API.", "pending", ["api_key"], null, ""),
      cap("lead_email", "supported", "Email ingest fallback.", "not_required", [], null, ""),
      cap("xml_feed", "unsupported", "REST-oriented catalog strategy.", "not_required", [], null, ""),
      cap("csv_export", "supported", "Manual export fallback.", "not_required", [], null, ""),
    ],
  },
  justdial: {
    display_name: "Justdial",
    adapter_class: "placeholder",
    production_ready: false,
    capabilities: [
      cap("property_publish", "unsupported", "No open publish API assumed; CSV/manual workflows.", "not_required", [], "https://www.justdial.com", "Use CSV export + partner tools."),
      cap("property_update", "unsupported", "CSV/manual only.", "not_required", [], null, ""),
      cap("property_delist", "unsupported", "Manual.", "not_required", [], null, ""),
      cap("lead_webhook", "unsupported", "Justdial webhook not assumed; email/API ingest used.", "not_required", [], null, "Webhook route returns 405."),
      cap("lead_api", "unknown", "Partner lead API undocumented here.", "pending", ["api_key"], null, ""),
      cap("lead_email", "supported", "Primary inbound channel in Sambhaal.", "not_required", [], null, "channel=email ingest"),
      cap("xml_feed", "unsupported", "CSV strategy.", "not_required", [], null, ""),
      cap("csv_export", "supported", "Authorized CSV generation in Sambhaal.", "pending", ["account_label"], "https://www.justdial.com", "Partner upload still required."),
    ],
  },
  nobroker: {
    display_name: "NoBroker",
    adapter_class: "placeholder",
    production_ready: false,
    capabilities: [
      cap("property_publish", "unknown", "Manual/authorized by default; API access not verified.", "pending", ["api_key", "account_id"], "https://www.nobroker.in", "Placeholder adapter."),
      cap("property_update", "unknown", "Unverified.", "pending", ["api_key"], null, ""),
      cap("property_delist", "unknown", "Unverified.", "pending", ["api_key"], null, ""),
      cap("lead_webhook", "supported", "Sambhaal webhook receiver ready.", "pending", ["webhook_secret"], null, "/api/webhooks/portals/nobroker"),
      cap("lead_api", "unsupported", "Not assumed in catalog.", "not_required", [], null, ""),
      cap("lead_email", "supported", "Email ingest fallback.", "not_required", [], null, ""),
      cap("xml_feed", "unsupported", "Manual strategy.", "not_required", [], null, ""),
      cap("csv_export", "supported", "Mapped export fallback.", "not_required", [], null, ""),
    ],
  },
};

function cap(
  key: CapabilityKey,
  status: CapabilitySupport,
  verification_source: string,
  approval_status: CapabilityApproval,
  required_credentials: string[],
  documentation_url: string | null,
  notes: string,
): CapabilityRecord {
  return {
    key,
    status,
    verification_source,
    approval_status,
    last_verified_at: null, // never set from mock tests
    required_credentials,
    documentation_url,
    notes,
  };
}

export function getPortalCapabilityMatrix(code: PortalCode): PortalCapabilityMatrix {
  return { portal_code: code, ...MATRIX[code] };
}

export function listPortalCapabilityMatrices(): PortalCapabilityMatrix[] {
  return PORTAL_CODES.map(getPortalCapabilityMatrix);
}

export function requiredCredentialsForPortal(code: PortalCode): string[] {
  const set = new Set<string>();
  for (const c of getPortalCapabilityMatrix(code).capabilities) {
    if (c.status === "unsupported") continue;
    for (const k of c.required_credentials) set.add(k);
  }
  return [...set];
}

export function summarizeCapabilitySupport(code: PortalCode) {
  const caps = getPortalCapabilityMatrix(code).capabilities;
  return {
    supported: caps.filter((c) => c.status === "supported").map((c) => c.key),
    unsupported: caps.filter((c) => c.status === "unsupported").map((c) => c.key),
    unknown: caps.filter((c) => c.status === "unknown").map((c) => c.key),
    pending_approvals: caps
      .filter((c) => c.approval_status === "pending")
      .map((c) => c.key),
  };
}
