import type { PortalAdapter, PortalAdapterContext } from "./interface";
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

function requiredIssues(property: PortalPropertyPayload) {
  const issues: PortalValidateResult["issues"] = [];
  if (!property.title?.trim()) {
    issues.push({ field: "title", message: "Title is required", severity: "error" });
  }
  if (!property.city?.trim()) {
    issues.push({ field: "city", message: "City is required", severity: "error" });
  }
  if (!property.locality?.trim()) {
    issues.push({ field: "locality", message: "Locality is required", severity: "error" });
  }
  if (!(property.price > 0)) {
    issues.push({ field: "price", message: "Price must be greater than zero", severity: "error" });
  }
  if (!property.propertyType?.trim()) {
    issues.push({
      field: "propertyType",
      message: "Property type is required",
      severity: "error",
    });
  }
  if (!property.images?.length) {
    issues.push({
      field: "images",
      message: "At least one image is recommended for portal listing quality",
      severity: "warning",
    });
  }
  if (!property.description?.trim()) {
    issues.push({
      field: "description",
      message: "Description improves enquiry conversion",
      severity: "warning",
    });
  }
  return issues;
}

export abstract class BasePortalAdapter implements PortalAdapter {
  abstract readonly code: PortalCode;
  abstract readonly name: string;
  abstract readonly strategy: PortalStrategy;
  abstract readonly capabilities: PortalCapabilities;

  abstract mapProperty(property: PortalPropertyPayload): Record<string, unknown>;
  abstract normalizeLead(payload: Record<string, unknown>): PortalLeadInput | null;

  async connect(ctx: PortalAdapterContext): Promise<PortalConnectResult> {
    if (!this.capabilities.connect) {
      return {
        ok: false,
        status: "error",
        mode: ctx.mode,
        apiAvailable: false,
        canPublish: false,
        canSyncLeads: false,
        message: `${this.name} connect is not enabled for this strategy.`,
        demo: ctx.mode === "demo",
      };
    }

    if (ctx.mode === "demo") {
      return {
        ok: true,
        status: "demo_mode",
        mode: "demo",
        accountLabel: `${this.name} demo workspace`,
        apiAvailable: this.capabilities.publishProperty || this.capabilities.webhookLeads,
        canPublish: this.capabilities.publishProperty,
        canSyncLeads:
          this.capabilities.webhookLeads ||
          this.capabilities.apiLeads ||
          this.capabilities.emailLeads,
        message: `Demo Mode: ${this.name} responses are simulated. This is not a live portal publication.`,
        demo: true,
      };
    }

    const hasCreds = Boolean(ctx.credentials && Object.keys(ctx.credentials).length > 0);
    if (!hasCreds) {
      return {
        ok: false,
        status: "awaiting_credentials",
        mode: "live",
        apiAvailable: false,
        canPublish: false,
        canSyncLeads: false,
        message: "Awaiting Credentials: provide authorized portal API keys or feed credentials.",
        demo: false,
      };
    }

    // Live connect requires partner approval — never invent a successful live connect.
    return {
      ok: true,
      status: "pending_approval",
      mode: "live",
      accountLabel: ctx.credentials?.account_label || ctx.credentials?.email || this.name,
      apiAvailable: this.capabilities.publishProperty,
      canPublish: false,
      canSyncLeads: this.capabilities.webhookLeads || this.capabilities.apiLeads,
      message:
        "Pending Approval: credentials stored encrypted. Live publishing stays disabled until the portal partnership is confirmed.",
      demo: false,
    };
  }

  async validateProperty(
    _ctx: PortalAdapterContext,
    property: PortalPropertyPayload,
  ): Promise<PortalValidateResult> {
    if (!this.capabilities.validateProperty) {
      return {
        ok: false,
        issues: [
          {
            field: "capabilities",
            message: "Property validation is not available for this portal strategy",
            severity: "error",
          },
        ],
        preview: {},
      };
    }
    const issues = requiredIssues(property);
    return {
      ok: !issues.some((i) => i.severity === "error"),
      issues,
      preview: this.mapProperty(property),
    };
  }

  async publishProperty(
    ctx: PortalAdapterContext,
    property: PortalPropertyPayload,
  ): Promise<PortalPublishResult> {
    if (!this.capabilities.publishProperty) {
      return {
        ok: false,
        demo: ctx.mode === "demo",
        status: "failed",
        message: `${this.name} does not support automated publishing with the configured strategy.`,
      };
    }

    const validation = await this.validateProperty(ctx, property);
    if (!validation.ok) {
      return {
        ok: false,
        demo: ctx.mode === "demo",
        status: "validation_failed",
        message: "Validation Failed — fix required fields before publishing.",
        responseMeta: { issues: validation.issues },
      };
    }

    if (ctx.mode === "demo") {
      return {
        ok: true,
        demo: true,
        status: "demo_simulated",
        externalListingId: `demo-${this.code}-${property.propertyCode}`,
        message:
          "DEMO: mock publish response accepted locally. This is not a real portal publication.",
        responseMeta: {
          preview: validation.preview,
          strategy: this.strategy,
          demo_label: "DEMO",
          mock: true,
        },
      };
    }

    // Live path never invents Published — stays Awaiting Approval until an
    // authorized partner confirmation is recorded separately.
    return {
      ok: true,
      demo: false,
      status: "awaiting_approval",
      message:
        "Awaiting Approval: live submission prepared. Status becomes Published only after an authorized portal confirmation.",
      responseMeta: { preview: validation.preview, strategy: this.strategy },
    };
  }

  async updateProperty(
    ctx: PortalAdapterContext,
    property: PortalPropertyPayload,
    externalListingId: string,
  ): Promise<PortalPublishResult> {
    if (!this.capabilities.updateProperty) {
      return {
        ok: false,
        demo: ctx.mode === "demo",
        status: "failed",
        message: `${this.name} update is not available for this strategy.`,
      };
    }
    if (ctx.mode === "demo") {
      return {
        ok: true,
        demo: true,
        status: "demo_simulated",
        externalListingId,
        message: "DEMO: update simulated locally. Not a live portal change.",
        responseMeta: { preview: this.mapProperty(property), demo_label: "DEMO", mock: true },
      };
    }
    return {
      ok: true,
      demo: false,
      status: "awaiting_approval",
      externalListingId,
      message: "Awaiting Approval: live update prepared for partner confirmation.",
      responseMeta: { preview: this.mapProperty(property) },
    };
  }

  async removeProperty(
    ctx: PortalAdapterContext,
    externalListingId: string,
  ): Promise<PortalPublishResult> {
    if (!this.capabilities.removeProperty) {
      return {
        ok: false,
        demo: ctx.mode === "demo",
        status: "failed",
        message: `${this.name} delisting is not available for this strategy.`,
      };
    }
    if (ctx.mode === "demo") {
      return {
        ok: true,
        demo: true,
        status: "delisted",
        externalListingId,
        message: "DEMO: delist simulated locally. Not a live portal change.",
        responseMeta: { demo_label: "DEMO", mock: true },
      };
    }
    return {
      ok: true,
      demo: false,
      status: "awaiting_approval",
      externalListingId,
      message: "Awaiting Approval: delist request prepared for partner confirmation.",
    };
  }
}
