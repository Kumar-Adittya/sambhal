/**
 * Tenant WhatsApp onboarding lifecycle (Phase 2 UI).
 * Derived from existing account_wa / credential fields — no new migration.
 */

export type TenantWaOnboardingState =
  | "NOT_CONNECTED"
  | "CONNECTING"
  | "AUTHORIZATION_PENDING"
  | "BUSINESS_PHONE_SETUP"
  | "WEBHOOK_PENDING"
  | "CONNECTED"
  | "ERROR"
  | "REAUTH_REQUIRED"
  | "SUSPENDED";

export type TenantWaOnboardingInput = {
  suspended_by_admin?: boolean | null;
  reauth_required?: boolean | null;
  raw_connection_status?: string | null;
  connection_status?: string | null;
  mode?: string | null;
  configured?: boolean | null;
  phone_number_id?: string | null;
  waba_id?: string | null;
  webhook_verify_token_configured?: boolean | null;
  app_secret_configured?: boolean | null;
  last_connection_test_ok?: boolean | null;
  last_wa_error?: string | null;
  /** Client-only: Embedded Signup / OAuth in progress. */
  connecting?: boolean;
};

export type TenantWaOnboardingResolved = {
  state: TenantWaOnboardingState;
  label: string;
  message: string;
  tone: "default" | "success" | "warning" | "danger";
};

/**
 * Resolve tenant-facing WhatsApp connection lifecycle.
 * Priority: suspended → reauth → connecting → error → asset/webhook gaps → connected → not connected.
 */
export function resolveTenantWaOnboardingState(
  input: TenantWaOnboardingInput,
): TenantWaOnboardingResolved {
  if (input.suspended_by_admin || input.connection_status === "suspended") {
    return {
      state: "SUSPENDED",
      label: "Suspended",
      message:
        "Suspended by Super Admin. Live sending is blocked. Test connection cannot clear this — contact support.",
      tone: "danger",
    };
  }

  if (input.reauth_required || input.connection_status === "reauth_required") {
    return {
      state: "REAUTH_REQUIRED",
      label: "Reauthorization required",
      message:
        "Reconnect with Meta or save a new access token under Advanced / Support to resume live sending.",
      tone: "danger",
    };
  }

  if (input.connecting) {
    return {
      state: "CONNECTING",
      label: "Connecting",
      message: "Finish the Meta window to authorize WhatsApp for this workspace.",
      tone: "warning",
    };
  }

  const raw = (input.raw_connection_status || input.connection_status || "disconnected").toLowerCase();
  const hasToken = Boolean(input.configured);
  const hasPhone = Boolean(input.phone_number_id?.trim());
  const hasWaba = Boolean(input.waba_id?.trim());
  const hasAssets = hasPhone && hasWaba;
  const webhookReady =
    Boolean(input.webhook_verify_token_configured) || Boolean(input.app_secret_configured);
  const lastError = input.last_wa_error?.trim() || null;

  if (raw === "error" || (lastError && raw !== "connected")) {
    return {
      state: "ERROR",
      label: "Connection error",
      message: lastError
        ? `Last error: ${lastError}`
        : "Connection test failed. Retry Connect with Meta or use Advanced / Support.",
      tone: "danger",
    };
  }

  if (raw === "pending" && hasToken && !hasAssets) {
    return {
      state: "AUTHORIZATION_PENDING",
      label: "Authorization pending",
      message: "Token saved — waiting for WhatsApp Business Account and phone number details.",
      tone: "warning",
    };
  }

  if (hasToken && !hasAssets) {
    return {
      state: "BUSINESS_PHONE_SETUP",
      label: "Business / phone setup",
      message:
        "Access token is present but Phone Number ID or WABA ID is missing. Complete Connect with Meta or enter IDs under Advanced.",
      tone: "warning",
    };
  }

  if (hasToken && hasAssets && input.mode === "live" && raw !== "connected") {
    if (!webhookReady) {
      return {
        state: "WEBHOOK_PENDING",
        label: "Webhook pending",
        message:
          "Assets saved. Configure the webhook callback URL and verify token in Meta, then run Test connection.",
        tone: "warning",
      };
    }
    return {
      state: "WEBHOOK_PENDING",
      label: "Webhook pending",
      message: "Run Test connection after Meta webhook subscription to mark this workspace Connected.",
      tone: "warning",
    };
  }

  if (raw === "connected" && hasToken && hasAssets) {
    return {
      state: "CONNECTED",
      label: "Connected",
      message:
        input.last_connection_test_ok === false
          ? "Marked connected, but the last connection test failed — re-test recommended."
          : "WhatsApp Cloud API is connected for this workspace.",
      tone: input.last_connection_test_ok === false ? "warning" : "success",
    };
  }

  if (raw === "pending") {
    return {
      state: "AUTHORIZATION_PENDING",
      label: "Authorization pending",
      message: "Connection setup is in progress. Continue with Connect with Meta or Advanced credentials.",
      tone: "warning",
    };
  }

  return {
    state: "NOT_CONNECTED",
    label: "Not connected",
    message: "Connect with Meta to link this dealer’s WhatsApp Business Account, or use Advanced / Support.",
    tone: "warning",
  };
}
