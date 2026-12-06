/**
 * WhatsApp staging / live infrastructure readiness.
 * Never returns secret values. Live READY requires platform + tenant gates.
 */
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getWaCredentialPublicStatus, getWaCredentialsServerOnly } from "@/lib/whatsapp/cloud-api";
import { getTemplatesSyncedAt } from "@/lib/whatsapp/templates";

export type EnvDiag = {
  name: string;
  present: boolean;
  strong: boolean;
  required_for_live: boolean;
  note: string;
};

function present(name: string) {
  return Boolean(process.env[name]?.trim());
}

function isStrongSecret(value: string | undefined, minLen = 16) {
  const v = value?.trim() || "";
  if (v.length < minLen) return false;
  const weak = ["changeme", "placeholder", "replace-with", "your-", "example", "demo", "test123"];
  if (weak.some((w) => v.toLowerCase().includes(w))) return false;
  return true;
}

function envDiag(
  name: string,
  opts: { required_for_live: boolean; note: string; minLen?: number },
): EnvDiag {
  const raw = process.env[name];
  const isPresent = Boolean(raw?.trim());
  return {
    name,
    present: isPresent,
    strong: isPresent ? isStrongSecret(raw, opts.minLen ?? 16) : false,
    required_for_live: opts.required_for_live,
    note: opts.note,
  };
}

/** Platform-level WhatsApp / Meta env diagnostics (no values). */
export function getWhatsAppPlatformEnvDiagnostics(): {
  provider_mode: "mock" | "live" | "unset" | "other";
  vercel_env: string | null;
  node_env: string | null;
  checks: EnvDiag[];
  blockers: string[];
  platform_live_ready: boolean;
  demo_allowed: boolean;
} {
  const modeRaw = process.env.COMMUNICATIONS_PROVIDER_MODE?.trim().toLowerCase() || "";
  const provider_mode =
    modeRaw === "mock" || modeRaw === "live"
      ? modeRaw
      : modeRaw
        ? "other"
        : "unset";

  const checks: EnvDiag[] = [
    envDiag("PORTAL_CREDENTIALS_KEY", {
      required_for_live: true,
      note: "Encrypts dealer WhatsApp access tokens (AES-GCM).",
      minLen: 32,
    }),
    envDiag("WHATSAPP_APP_SECRET", {
      required_for_live: true,
      note: "Platform Meta app secret for X-Hub-Signature-256.",
    }),
    {
      name: "WHATSAPP_REQUIRE_SIGNATURE",
      present: present("WHATSAPP_REQUIRE_SIGNATURE"),
      strong:
        process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim() === "1" ||
        process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim()?.toLowerCase() === "true",
      required_for_live: true,
      note: "Must be 1/true so webhook POSTs reject unsigned payloads.",
    },
    envDiag("WHATSAPP_WEBHOOK_VERIFY_TOKEN", {
      required_for_live: true,
      note: "Platform webhook GET verify token (preferred). Falls back to WHATSAPP_VERIFY_TOKEN.",
    }),
    {
      name: "WHATSAPP_VERIFY_TOKEN",
      present: present("WHATSAPP_VERIFY_TOKEN"),
      strong: present("WHATSAPP_VERIFY_TOKEN")
        ? isStrongSecret(process.env.WHATSAPP_VERIFY_TOKEN)
        : false,
      required_for_live: false,
      note: "Optional alias if WHATSAPP_WEBHOOK_VERIFY_TOKEN unset.",
    },
    {
      name: "META_APP_ID",
      present: present("META_APP_ID"),
      strong: present("META_APP_ID"),
      required_for_live: false,
      note: "Required only for Embedded Signup UI.",
    },
    envDiag("META_APP_SECRET", {
      required_for_live: false,
      note: "Required only for Embedded Signup code exchange.",
    }),
    {
      name: "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID",
      present: present("WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID"),
      strong: present("WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID"),
      required_for_live: false,
      note: "Meta Embedded Signup config_id (App Review often pending).",
    },
  ];

  // Treat verify token present if either name is set and strong
  const verifyOk =
    (present("WHATSAPP_WEBHOOK_VERIFY_TOKEN") &&
      isStrongSecret(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)) ||
    (present("WHATSAPP_VERIFY_TOKEN") && isStrongSecret(process.env.WHATSAPP_VERIFY_TOKEN));

  const blockers: string[] = [];
  for (const c of checks) {
    if (!c.required_for_live) continue;
    if (c.name === "WHATSAPP_WEBHOOK_VERIFY_TOKEN") {
      if (!verifyOk) blockers.push(`${c.name}: ${c.note}`);
      continue;
    }
    if (c.name === "WHATSAPP_REQUIRE_SIGNATURE") {
      if (!c.strong) blockers.push(`${c.name}: ${c.note}`);
      continue;
    }
    if (!c.present || !c.strong) blockers.push(`${c.name}: ${c.note}`);
  }

  // Fail closed if Meta secrets were mistakenly exposed to the browser bundle.
  const browserLeaks = [
    "NEXT_PUBLIC_WHATSAPP_APP_SECRET",
    "NEXT_PUBLIC_META_APP_SECRET",
    "NEXT_PUBLIC_WHATSAPP_ACCESS_TOKEN",
    "NEXT_PUBLIC_PORTAL_CREDENTIALS_KEY",
  ].filter((name) => present(name));
  for (const name of browserLeaks) {
    blockers.push(`${name}: must never be set (browser-exposed)`);
  }

  const platform_live_ready = blockers.length === 0;
  const demo_allowed = true; // demo/simulate path never requires Meta platform secrets

  return {
    provider_mode,
    vercel_env: process.env.VERCEL_ENV?.trim() || null,
    node_env: process.env.NODE_ENV?.trim() || null,
    checks,
    blockers,
    platform_live_ready,
    demo_allowed,
  };
}

export type TenantWaHealth = {
  account_id: string;
  slug: string;
  is_demo: boolean;
  mode: string;
  connection_status: string;
  phone_number_configured: boolean;
  waba_configured: boolean;
  access_token_configured: boolean;
  token_encryption_ok: boolean | null;
  webhook_verify_configured: boolean;
  last_connection_test_at: string | null;
  last_connection_test_ok: boolean | null;
  templates_synced_at: string | null;
  last_wa_error: string | null;
  last_inbound_at: string | null;
  last_outbound_live_at: string | null;
  tenant_live_ready: boolean;
  overall_live_ready: boolean;
  blockers: string[];
};

/**
 * Per-tenant WhatsApp health. overall_live_ready requires platform + tenant.
 * Demo accounts can be "healthy" for demo without overall_live_ready.
 */
export async function getTenantWhatsAppHealth(accountId: string): Promise<TenantWaHealth> {
  await ensureSeeded();
  const platform = getWhatsAppPlatformEnvDiagnostics();
  const account = await sqlOne<{ id: string; slug: string; is_demo: boolean }>(
    `select id, slug, is_demo from accounts where id=$1`,
    [accountId],
  );
  if (!account) {
    return {
      account_id: accountId,
      slug: "unknown",
      is_demo: false,
      mode: "demo",
      connection_status: "disconnected",
      phone_number_configured: false,
      waba_configured: false,
      access_token_configured: false,
      token_encryption_ok: null,
      webhook_verify_configured: false,
      last_connection_test_at: null,
      last_connection_test_ok: null,
      templates_synced_at: null,
      last_wa_error: null,
      last_inbound_at: null,
      last_outbound_live_at: null,
      tenant_live_ready: false,
      overall_live_ready: false,
      blockers: ["account_not_found"],
    };
  }

  const status = await getWaCredentialPublicStatus(accountId);
  const errRow = await sqlOne<{ last_wa_error: string | null }>(
    `select last_wa_error from account_wa where account_id=$1`,
    [accountId],
  );
  const templates_synced_at = await getTemplatesSyncedAt(accountId);

  let token_encryption_ok: boolean | null = null;
  if (status.configured) {
    try {
      const creds = await getWaCredentialsServerOnly(accountId);
      token_encryption_ok = Boolean(creds?.access_token?.trim());
    } catch {
      token_encryption_ok = false;
    }
  }

  const inbound = await sqlOne<{ created_at: string }>(
    `select created_at from conversation_messages
     where account_id=$1 and direction='inbound'
     order by created_at desc limit 1`,
    [accountId],
  );
  const outboundLive = await sqlOne<{ created_at: string }>(
    `select created_at from conversation_messages
     where account_id=$1 and direction='outbound'
       and delivery_status in ('sent','delivered','read')
       and provider_message_id is not null
     order by created_at desc limit 1`,
    [accountId],
  );

  const blockers: string[] = [];
  const mode = status.mode || "demo";
  if (mode === "live") {
    if (!status.phone_number_id) blockers.push("phone_number_id_missing");
    if (!status.waba_id) blockers.push("waba_id_missing");
    if (!status.configured) blockers.push("access_token_missing");
    if (token_encryption_ok === false) blockers.push("access_token_decrypt_failed");
    if (status.connection_status !== "connected") blockers.push("connection_not_connected");
    if (status.last_connection_test_ok === false) blockers.push("last_connection_test_failed");
  }

  const tenant_live_ready =
    mode === "live" &&
    Boolean(status.phone_number_id) &&
    Boolean(status.waba_id) &&
    status.configured &&
    token_encryption_ok !== false &&
    status.connection_status === "connected" &&
    status.last_connection_test_ok === true;

  const overall_live_ready = platform.platform_live_ready && tenant_live_ready;

  return {
    account_id: account.id,
    slug: account.slug,
    is_demo: account.is_demo,
    mode,
    connection_status: status.connection_status,
    phone_number_configured: Boolean(status.phone_number_id),
    waba_configured: Boolean(status.waba_id),
    access_token_configured: status.configured,
    token_encryption_ok,
    webhook_verify_configured:
      status.webhook_verify_token_configured ||
      platform.checks.some(
        (c) =>
          (c.name === "WHATSAPP_WEBHOOK_VERIFY_TOKEN" || c.name === "WHATSAPP_VERIFY_TOKEN") &&
          c.present,
      ),
    last_connection_test_at: status.last_connection_test_at,
    last_connection_test_ok: status.last_connection_test_ok,
    templates_synced_at,
    last_wa_error: errRow?.last_wa_error ?? null,
    last_inbound_at: inbound?.created_at ?? null,
    last_outbound_live_at: outboundLive?.created_at ?? null,
    tenant_live_ready,
    overall_live_ready,
    blockers: overall_live_ready
      ? []
      : [...(platform.platform_live_ready ? [] : platform.blockers), ...blockers],
  };
}

export type WhatsAppAdminHealthReport = {
  generated_at: string;
  /** Never true unless platform + at least one live-ready tenant. */
  live_ready: boolean;
  staging_certification: "BLOCKED" | "READY_FOR_META_TRAFFIC";
  platform: ReturnType<typeof getWhatsAppPlatformEnvDiagnostics>;
  webhook: {
    path: string;
    signature_enforced: boolean;
    verify_token_configured: boolean;
  };
  tenants: TenantWaHealth[];
  summary: {
    total_accounts_with_wa: number;
    live_mode_accounts: number;
    connected_accounts: number;
    overall_live_ready_accounts: number;
  };
};

/** Super-admin connection health across dealers. */
export async function getWhatsAppAdminHealthReport(): Promise<WhatsAppAdminHealthReport> {
  await ensureSeeded();
  const platform = getWhatsAppPlatformEnvDiagnostics();
  const rows = await sql<{ id: string }>(
    `select a.id from accounts a
     where exists (select 1 from account_wa w where w.account_id=a.id)
        or exists (select 1 from wa_credentials c where c.account_id=a.id)
     order by a.created_at desc
     limit 100`,
  );
  const tenants: TenantWaHealth[] = [];
  for (const row of rows) {
    tenants.push(await getTenantWhatsAppHealth(row.id));
  }

  const live_mode_accounts = tenants.filter((t) => t.mode === "live").length;
  const connected_accounts = tenants.filter((t) => t.connection_status === "connected").length;
  const overall_live_ready_accounts = tenants.filter((t) => t.overall_live_ready).length;
  const live_ready = platform.platform_live_ready && overall_live_ready_accounts > 0;

  return {
    generated_at: new Date().toISOString(),
    live_ready,
    staging_certification: live_ready ? "READY_FOR_META_TRAFFIC" : "BLOCKED",
    platform,
    webhook: {
      path: "/api/webhooks/whatsapp",
      signature_enforced:
        process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim() === "1" ||
        process.env.WHATSAPP_REQUIRE_SIGNATURE?.trim()?.toLowerCase() === "true" ||
        process.env.NODE_ENV === "production" ||
        process.env.VERCEL_ENV === "production" ||
        process.env.COMMUNICATIONS_PROVIDER_MODE === "live",
      verify_token_configured:
        present("WHATSAPP_WEBHOOK_VERIFY_TOKEN") || present("WHATSAPP_VERIFY_TOKEN"),
    },
    tenants,
    summary: {
      total_accounts_with_wa: tenants.length,
      live_mode_accounts,
      connected_accounts,
      overall_live_ready_accounts,
    },
  };
}

/**
 * Public readiness flags for dealer WhatsApp status responses.
 * Never reports live_ready true when platform or tenant gates fail.
 */
export async function getDealerWhatsAppReadinessFlags(accountId: string) {
  const health = await getTenantWhatsAppHealth(accountId);
  const platform = getWhatsAppPlatformEnvDiagnostics();
  return {
    demo_ok: platform.demo_allowed,
    live_ready: health.overall_live_ready,
    tenant_live_ready: health.tenant_live_ready,
    platform_live_ready: platform.platform_live_ready,
    staging_certification: health.overall_live_ready
      ? ("READY_FOR_META_TRAFFIC" as const)
      : ("BLOCKED" as const),
    blockers: health.blockers,
  };
}
