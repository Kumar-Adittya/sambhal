export const PORTAL_CODES = [
  "99acres",
  "housing",
  "magicbricks",
  "justdial",
  "nobroker",
] as const;

export type PortalCode = (typeof PORTAL_CODES)[number];

export type PortalMode = "demo" | "live";

export type PortalConnectionStatus =
  | "demo_mode"
  | "not_connected"
  | "awaiting_credentials"
  | "pending_approval"
  | "testing"
  | "connected"
  | "partially_connected"
  | "error";

export type PortalPublishStatus =
  | "draft"
  | "validation_failed"
  | "queued"
  | "processing"
  | "awaiting_approval"
  | "published"
  | "rejected"
  | "failed"
  | "expired"
  | "delisted"
  /** Demo-only terminal status — never represents a live portal publication. */
  | "demo_simulated";

export type PortalPublishJobStatus =
  | "queued"
  | "processing"
  | "completed"
  | "failed"
  | "cancelled";

export type PortalPublishJobAction = "publish" | "update" | "delist" | "retry";

export type PortalStrategy = "rest_api" | "xml_feed" | "csv_export" | "manual";

export type PortalCapabilities = {
  connect: boolean;
  validateProperty: boolean;
  publishProperty: boolean;
  updateProperty: boolean;
  removeProperty: boolean;
  normalizeLead: boolean;
  webhookLeads: boolean;
  apiLeads: boolean;
  emailLeads: boolean;
};

export type PortalFieldIssue = {
  field: string;
  message: string;
  severity: "error" | "warning";
};

export type PortalDealerContact = {
  businessName?: string | null;
  ownerName?: string | null;
  email?: string | null;
  phone?: string | null;
  whatsapp?: string | null;
};

export type PortalPropertyPayload = {
  listingId: string;
  propertyCode: string;
  title: string;
  propertyType: string;
  listingType: string;
  category: string;
  city: string;
  locality: string;
  address?: string | null;
  price: number;
  negotiable: boolean;
  bhk?: number | null;
  bathrooms?: number | null;
  area?: number | null;
  areaUnit?: string | null;
  furnishing?: string | null;
  description?: string | null;
  images?: string[] | null;
  amenities?: string[] | null;
  availability: string;
  /** Optional — not every portal supports dealer contact fields. */
  dealerContact?: PortalDealerContact | null;
};

export type PortalLeadInput = {
  externalLeadId: string;
  name: string;
  mobile: string;
  email?: string | null;
  message?: string | null;
  intent?: string | null;
  preferredLocation?: string | null;
  budgetMax?: number | null;
  externalListingId?: string | null;
  raw: Record<string, unknown>;
};

export type PortalConnectResult = {
  ok: boolean;
  status: PortalConnectionStatus;
  mode: PortalMode;
  accountLabel?: string;
  apiAvailable: boolean;
  canPublish: boolean;
  canSyncLeads: boolean;
  message: string;
  demo: boolean;
};

export type PortalValidateResult = {
  ok: boolean;
  issues: PortalFieldIssue[];
  preview: Record<string, unknown>;
};

export type PortalPublishResult = {
  ok: boolean;
  demo: boolean;
  status: PortalPublishStatus;
  externalListingId?: string;
  message: string;
  responseMeta?: Record<string, unknown>;
};

export type PortalCatalogEntry = {
  code: PortalCode;
  name: string;
  website: string;
  defaultStrategy: PortalStrategy;
  capabilities: PortalCapabilities;
  setupInstructions: string[];
  apiAvailabilityNote: string;
};

export const PORTAL_SOURCE_VALUES = [
  "website",
  "qr",
  "whatsapp",
  "99acres",
  "housing",
  "magicbricks",
  "justdial",
  "nobroker",
] as const;

export type LeadAttributionSource = (typeof PORTAL_SOURCE_VALUES)[number] | string;

export function isPortalCode(value: string): value is PortalCode {
  return (PORTAL_CODES as readonly string[]).includes(value);
}

export function portalDisplayStatus(status: PortalConnectionStatus, mode: PortalMode): string {
  if (mode === "demo" && status === "demo_mode") return "Demo Mode";
  switch (status) {
    case "demo_mode":
      return "Demo Mode";
    case "not_connected":
      return "Not Configured";
    case "awaiting_credentials":
      return "Credentials Required";
    case "pending_approval":
      return "Awaiting Approval";
    case "testing":
      return "Testing";
    case "connected":
      return "Connected";
    case "partially_connected":
      return "Partially Connected";
    case "error":
      return "Failed";
    default:
      return status;
  }
}

export function publishDisplayStatus(status: PortalPublishStatus | string): string {
  switch (status) {
    case "draft":
      return "Draft";
    case "validation_failed":
      return "Validation Failed";
    case "queued":
      return "Queued";
    case "processing":
      return "Processing";
    case "awaiting_approval":
      return "Awaiting Approval";
    case "published":
      return "Published";
    case "rejected":
      return "Rejected";
    case "failed":
      return "Failed";
    case "expired":
      return "Expired";
    case "delisted":
      return "Delisted";
    case "demo_simulated":
      return "DEMO · Simulated";
    // Legacy aliases from Phase 1 adapters / older rows
    case "publishing_pending":
    case "update_pending":
      return "Awaiting Approval";
    case "delist_pending":
      return "Processing";
    default:
      return String(status);
  }
}
