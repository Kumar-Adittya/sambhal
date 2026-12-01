import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { listStoredAssets } from "@/lib/ads/discover";
import { REQUIRED_LEADGEN_SCOPES } from "@/lib/ads/graph";

export type MetaHealthState =
  | "not_connected"
  | "connected"
  | "permission_required"
  | "expired"
  | "disconnected"
  | "error";

export type MetaIntegrationHealth = {
  state: MetaHealthState;
  mode: "demo" | "live" | "none";
  isDemo: boolean;
  displayLabel: string;
  facebookPage: { id: string; name: string | null } | null;
  instagram: { id: string; name: string | null } | null;
  adAccountId: string | null;
  grantedScopes: string[];
  missingScopes: string[];
  tokenExpiresAt: string | null;
  lastVerifiedAt: string | null;
  lastSyncedAt: string | null;
  lastError: string | null;
  webhookStatus: string;
  reconnectRecommended: boolean;
  notes: string[];
};

function asScopes(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return raw.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

export async function getMetaIntegrationHealth(
  accountId: string,
): Promise<MetaIntegrationHealth> {
  await ensureSeeded();
  const row = await sqlOne<{
    id: string;
    mode: string;
    connection_status: string;
    facebook_page_id: string | null;
    facebook_page_name: string | null;
    instagram_account_id: string | null;
    instagram_account_name: string | null;
    meta_ad_account_id: string | null;
    granted_scopes: unknown;
    token_expires_at: string | null;
    last_connection_test_at: string | null;
    last_synced_at: string | null;
    last_error: string | null;
    webhook_status: string;
    credentials_encrypted: string | null;
  }>(
    `select id, mode, connection_status, facebook_page_id, facebook_page_name,
            instagram_account_id, instagram_account_name, meta_ad_account_id,
            granted_scopes, token_expires_at, last_connection_test_at, last_synced_at,
            last_error, webhook_status, credentials_encrypted
     from meta_ad_connections where account_id=$1`,
    [accountId],
  );

  if (!row) {
    return {
      state: "not_connected",
      mode: "none",
      isDemo: false,
      displayLabel: "Not Connected",
      facebookPage: null,
      instagram: null,
      adAccountId: null,
      grantedScopes: [],
      missingScopes: [...REQUIRED_LEADGEN_SCOPES],
      tokenExpiresAt: null,
      lastVerifiedAt: null,
      lastSyncedAt: null,
      lastError: null,
      webhookStatus: "not_subscribed",
      reconnectRecommended: false,
      notes: ["No Meta connection for this tenant."],
    };
  }

  const scopes = asScopes(row.granted_scopes);
  const missing = REQUIRED_LEADGEN_SCOPES.filter((s) => !scopes.includes(s));
  const notes: string[] = [];
  const isDemo = row.mode === "demo";

  let state: MetaHealthState = (row.connection_status as MetaHealthState) || "not_connected";

  if (isDemo) {
    notes.push(
      "Demo mode — not a real Meta OAuth authorization. Demo lead ingest is separate from live integration.",
    );
    // Demo never claims live Connected OAuth health
    if (state === "connected") state = "connected";
  }

  if (!isDemo && row.token_expires_at) {
    const exp = new Date(row.token_expires_at).getTime();
    if (Number.isFinite(exp) && exp < Date.now()) {
      state = "expired";
      notes.push("User access token has expired. Reconnect Meta to continue.");
    }
  }

  if (!isDemo && state === "connected" && missing.length) {
    state = "permission_required";
    notes.push(`Missing permissions: ${missing.join(", ")}`);
  }

  if (state === "error" && row.last_error) {
    notes.push(row.last_error);
  }

  if (state === "disconnected") {
    notes.push("Meta was disconnected. Connect again to restore lead webhooks.");
  }

  const displayMap: Record<MetaHealthState, string> = {
    not_connected: "Not Connected",
    connected: isDemo ? "Demo Connected" : "Connected",
    permission_required: "Permission Required",
    expired: "Expired",
    disconnected: "Disconnected",
    error: "Error",
  };

  return {
    state,
    mode: isDemo ? "demo" : "live",
    isDemo,
    displayLabel: displayMap[state] || state,
    facebookPage: row.facebook_page_id
      ? { id: row.facebook_page_id, name: row.facebook_page_name }
      : null,
    instagram: row.instagram_account_id
      ? { id: row.instagram_account_id, name: row.instagram_account_name }
      : null,
    adAccountId: row.meta_ad_account_id,
    grantedScopes: scopes,
    missingScopes: missing,
    tokenExpiresAt: row.token_expires_at,
    lastVerifiedAt: row.last_connection_test_at,
    lastSyncedAt: row.last_synced_at,
    lastError: row.last_error,
    webhookStatus: row.webhook_status || "not_subscribed",
    reconnectRecommended:
      !isDemo &&
      (state === "expired" ||
        state === "permission_required" ||
        state === "error" ||
        state === "disconnected"),
    notes,
  };
}

export async function getMetaIntegrationSnapshot(accountId: string) {
  const [health, assets] = await Promise.all([
    getMetaIntegrationHealth(accountId),
    listStoredAssets(accountId),
  ]);
  const audit = await sql<{
    id: string;
    action: string;
    created_at: string;
  }>(
    `select id, action, created_at from meta_integration_audit_logs
     where account_id=$1 order by created_at desc limit 20`,
    [accountId],
  );
  return { health, assets, recentAudit: audit };
}
