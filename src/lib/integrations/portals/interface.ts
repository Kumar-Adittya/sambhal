import type {
  PortalCapabilities,
  PortalCode,
  PortalConnectResult,
  PortalLeadInput,
  PortalPropertyPayload,
  PortalPublishResult,
  PortalStrategy,
  PortalValidateResult,
} from "./types";

export type PortalAdapterContext = {
  accountId: string;
  portalCode: PortalCode;
  mode: "demo" | "live";
  credentials?: Record<string, string>;
  config?: Record<string, unknown>;
};

export interface PortalAdapter {
  readonly code: PortalCode;
  readonly name: string;
  readonly strategy: PortalStrategy;
  readonly capabilities: PortalCapabilities;

  connect(ctx: PortalAdapterContext): Promise<PortalConnectResult>;
  validateProperty(
    ctx: PortalAdapterContext,
    property: PortalPropertyPayload,
  ): Promise<PortalValidateResult>;
  publishProperty(
    ctx: PortalAdapterContext,
    property: PortalPropertyPayload,
  ): Promise<PortalPublishResult>;
  updateProperty(
    ctx: PortalAdapterContext,
    property: PortalPropertyPayload,
    externalListingId: string,
  ): Promise<PortalPublishResult>;
  removeProperty(
    ctx: PortalAdapterContext,
    externalListingId: string,
  ): Promise<PortalPublishResult>;
  normalizeLead(payload: Record<string, unknown>): PortalLeadInput | null;
  mapProperty(property: PortalPropertyPayload): Record<string, unknown>;
}
