/**
 * Staging infrastructure readiness — no real Meta calls; env/gates only.
 */
import assert from "node:assert/strict";
import { describe, it, before, after } from "node:test";

process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";

const PLATFORM_KEYS = [
  "PORTAL_CREDENTIALS_KEY",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_REQUIRE_SIGNATURE",
  "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  "WHATSAPP_VERIFY_TOKEN",
  "META_APP_ID",
  "META_APP_SECRET",
  "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID",
] as const;

const saved: Record<string, string | undefined> = {};

function clearPlatformEnv() {
  for (const k of PLATFORM_KEYS) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
}

/** Clear encrypted platform Meta DB secrets so diagnostics match env-only scenarios. */
async function clearPlatformDbSecrets() {
  const { sql } = await import("@/lib/db");
  await sql(
    `update wa_platform_meta_config set
       meta_app_id = null,
       embedded_signup_config_id = null,
       meta_app_secret_encrypted = null,
       whatsapp_app_secret_encrypted = null,
       webhook_verify_token_encrypted = null,
       meta_app_secret_hint = null,
       whatsapp_app_secret_hint = null,
       webhook_verify_token_hint = null,
       updated_at = now()
     where id = 1`,
  );
}

function restorePlatformEnv() {
  for (const k of PLATFORM_KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
}

function setStrongPlatformEnv() {
  process.env.PORTAL_CREDENTIALS_KEY = "a".repeat(40);
  process.env.WHATSAPP_APP_SECRET = "meta-app-secret-strong-value-xx";
  process.env.WHATSAPP_REQUIRE_SIGNATURE = "1";
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "webhook-verify-token-strong";
}

describe("whatsapp staging readiness gates", () => {
  before(async () => {
    clearPlatformEnv();
    const { ensureSeeded } = await import("@/lib/db");
    await ensureSeeded();
    await clearPlatformDbSecrets();
  });

  after(() => {
    restorePlatformEnv();
  });

  it("missing credentials → platform_live_ready false, demo still allowed", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    const { getWhatsAppPlatformEnvDiagnostics } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const d = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(d.platform_live_ready, false);
    assert.equal(d.demo_allowed, true);
    assert.ok(d.blockers.length > 0);
    assert.ok(d.blockers.some((b) => b.includes("PORTAL_CREDENTIALS_KEY")));
    assert.ok(d.blockers.some((b) => b.includes("WHATSAPP_APP_SECRET")));
    // Diagnostics never include secret values
    const blob = JSON.stringify(d);
    assert.equal(blob.includes("a".repeat(40)), false);
  });

  it("invalid / weak credentials → not platform_live_ready", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    process.env.PORTAL_CREDENTIALS_KEY = "changeme";
    process.env.WHATSAPP_APP_SECRET = "placeholder";
    process.env.WHATSAPP_REQUIRE_SIGNATURE = "0";
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "test123";
    const { getWhatsAppPlatformEnvDiagnostics } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const d = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(d.platform_live_ready, false);
    assert.ok(d.blockers.some((b) => b.includes("PORTAL_CREDENTIALS_KEY")));
    assert.ok(d.blockers.some((b) => b.includes("WHATSAPP_REQUIRE_SIGNATURE")));
  });

  it("incomplete configuration (signature missing) → blocked", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    process.env.PORTAL_CREDENTIALS_KEY = "a".repeat(40);
    process.env.WHATSAPP_APP_SECRET = "meta-app-secret-strong-value-xx";
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "webhook-verify-token-strong";
    // WHATSAPP_REQUIRE_SIGNATURE intentionally unset
    const { getWhatsAppPlatformEnvDiagnostics } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const d = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(d.platform_live_ready, false);
    assert.ok(d.blockers.some((b) => b.includes("WHATSAPP_REQUIRE_SIGNATURE")));
  });

  it("demo mode works independently of Meta platform secrets", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    process.env.COMMUNICATIONS_PROVIDER_MODE = "mock";
    const { getWhatsAppPlatformEnvDiagnostics, getDealerWhatsAppReadinessFlags } =
      await import("@/lib/whatsapp/staging-readiness");
    const { sqlOne } = await import("@/lib/db");
    const d = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(d.demo_allowed, true);
    assert.equal(d.platform_live_ready, false);

    const account = await sqlOne<{ id: string }>(
      `select id from accounts where is_demo=true order by created_at limit 1`,
    );
    assert.ok(account?.id);
    const flags = await getDealerWhatsAppReadinessFlags(account!.id);
    assert.equal(flags.demo_ok, true);
    assert.equal(flags.live_ready, false);
    assert.equal(flags.staging_certification, "BLOCKED");
  });

  it("live mode without Meta configuration never reports LIVE READY", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    const {
      getWhatsAppPlatformEnvDiagnostics,
      getWhatsAppAdminHealthReport,
      getDealerWhatsAppReadinessFlags,
    } = await import("@/lib/whatsapp/staging-readiness");

    const platform = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(platform.provider_mode, "live");
    assert.equal(platform.platform_live_ready, false);

    const report = await getWhatsAppAdminHealthReport();
    assert.equal(report.live_ready, false);
    assert.equal(report.staging_certification, "BLOCKED");
    assert.equal(report.platform.platform_live_ready, false);

    const account = await sqlOneAccount();
    const flags = await getDealerWhatsAppReadinessFlags(account);
    assert.equal(flags.live_ready, false);
    assert.equal(flags.platform_live_ready, false);
    assert.notEqual(flags.staging_certification, "READY_FOR_META_TRAFFIC");
  });

  it("strong platform env alone does not make overall LIVE READY without tenant", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    setStrongPlatformEnv();
    process.env.COMMUNICATIONS_PROVIDER_MODE = "live";
    const {
      getWhatsAppPlatformEnvDiagnostics,
      getWhatsAppAdminHealthReport,
      getDealerWhatsAppReadinessFlags,
    } = await import("@/lib/whatsapp/staging-readiness");

    const platform = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(platform.platform_live_ready, true);

    const report = await getWhatsAppAdminHealthReport();
    // Demo tenants are not overall_live_ready without connected live WABA
    assert.equal(report.live_ready, false);
    assert.equal(report.staging_certification, "BLOCKED");
    assert.equal(report.summary.overall_live_ready_accounts, 0);

    const account = await sqlOneAccount();
    const flags = await getDealerWhatsAppReadinessFlags(account);
    assert.equal(flags.platform_live_ready, true);
    assert.equal(flags.live_ready, false);
    assert.ok(flags.blockers.length > 0 || flags.tenant_live_ready === false);
  });

  it("admin health report never leaks secret values", async () => {
    clearPlatformEnv();
    setStrongPlatformEnv();
    process.env.META_APP_SECRET = "super-secret-meta-value-do-not-leak";
    const { getWhatsAppAdminHealthReport } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const report = await getWhatsAppAdminHealthReport();
    const blob = JSON.stringify(report);
    assert.equal(blob.includes("super-secret-meta-value-do-not-leak"), false);
    assert.equal(blob.includes("a".repeat(40)), false);
    assert.equal(blob.includes("meta-app-secret-strong-value-xx"), false);
    assert.ok(report.webhook.path.includes("/api/webhooks/whatsapp"));
    assert.equal(typeof report.webhook.signature_enforced, "boolean");
  });

  it("NEXT_PUBLIC Meta secrets block platform_live_ready", async () => {
    clearPlatformEnv();
    await clearPlatformDbSecrets();
    setStrongPlatformEnv();
    process.env.NEXT_PUBLIC_META_APP_SECRET = "leaked-to-browser";
    const { getWhatsAppPlatformEnvDiagnostics } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const d = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(d.platform_live_ready, false);
    assert.ok(d.blockers.some((b) => b.includes("NEXT_PUBLIC_META_APP_SECRET")));
    delete process.env.NEXT_PUBLIC_META_APP_SECRET;
  });

  it("keeps Configuration Ready, Connection Verified, Live Certified separate", async () => {
    clearPlatformEnv();
    setStrongPlatformEnv();
    const { getWhatsAppAdminHealthReport, getDealerWhatsAppReadinessFlags } = await import(
      "@/lib/whatsapp/staging-readiness"
    );
    const report = await getWhatsAppAdminHealthReport();
    assert.equal(report.live_certified, false);
    assert.equal(report.connection_verified, false);
    assert.notEqual(report.certification_state, "LIVE_CERTIFIED");

    const account = await sqlOneAccount();
    const flags = await getDealerWhatsAppReadinessFlags(account);
    assert.equal(flags.live_certified, false);
    assert.equal(flags.connection_verified, false);
    // Config alone must never imply Live Certified
    if (flags.configuration_ready) {
      assert.equal(flags.live_certified, false);
    }
  });

  it("Meta probe without credentials does not fabricate success", async () => {
    clearPlatformEnv();
    const { probeMetaConnectivity } = await import("@/lib/whatsapp/meta-connectivity");
    const account = await sqlOneAccount();
    const result = await probeMetaConnectivity(account);
    assert.equal(result.attempted, false);
    assert.equal(result.access_token.ok, false);
    assert.equal(result.waba.ok, false);
    assert.equal(result.phone_number.ok, false);
    assert.equal(result.templates.ok, false);
    assert.equal(result.connection_test.ok, false);
    assert.ok(result.blockers.length > 0);
    const blob = JSON.stringify(result);
    assert.equal(/EAA[A-Za-z0-9]{10,}/.test(blob), false);
  });

  it("sanitize diagnostics redacts tokens", async () => {
    const { sanitizeWaDiagnostic, sanitizeMetaMessageId } = await import(
      "@/lib/whatsapp/sanitize-diagnostics"
    );
    const s = sanitizeWaDiagnostic("Bearer EAABBBCCCDDDEEEFFFGGGHHHIIIJJJKKK and oops");
    assert.ok(s);
    assert.equal(s!.includes("EAABBB"), false);
    assert.ok(s!.includes("[redacted]"));
    const mid = sanitizeMetaMessageId("wamid.ABCDEFGHIJKLMNOPQRSTUV");
    assert.ok(mid);
    assert.equal(mid!.includes("ABCDEFGHIJKLMNOPQRSTUV"), false);
  });
});

async function sqlOneAccount() {
  const { sqlOne } = await import("@/lib/db");
  const account = await sqlOne<{ id: string }>(
    `select id from accounts where is_demo=true order by created_at limit 1`,
  );
  assert.ok(account?.id);
  return account!.id;
}
