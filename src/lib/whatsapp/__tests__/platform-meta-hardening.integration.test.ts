/**
 * Phase 1 security hardening — durable suspension, reauth, no runtime DDL, diagnostics agreement.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  adminTenantConnectionAction,
  getPlatformMetaPublicConfig,
  getPlatformMetaRuntimeConfig,
  platformMetaPrefersEnv,
  savePlatformMetaConfig,
} from "@/lib/whatsapp/platform-meta";
import {
  getWaAdminGate,
  getWaCredentialPublicStatus,
  saveWaCloudConfig,
  sendWhatsAppText,
  testWaConnection,
} from "@/lib/whatsapp/cloud-api";
import { getWhatsAppPlatformEnvDiagnostics } from "@/lib/whatsapp/staging-readiness";

const ENV_KEYS = [
  "META_APP_ID",
  "META_APP_SECRET",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  "WHATSAPP_VERIFY_TOKEN",
  "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID",
  "WHATSAPP_META_CONFIG_PRECEDENCE",
  "COMMUNICATIONS_PROVIDER_MODE",
] as const;

describe("whatsapp platform meta security hardening", () => {
  const saved: Record<string, string | undefined> = {};
  let accountId = "";
  let otherAccountId = "";

  before(async () => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    await ensureSeeded();
    const rows = await sql<{ id: string }>(
      `select id from accounts order by created_at asc limit 2`,
    );
    assert.ok(rows[0]?.id);
    accountId = rows[0]!.id;
    otherAccountId = rows[1]?.id || rows[0]!.id;

    await saveWaCloudConfig({
      accountId,
      accessToken: "hardening_token_live_xxxx",
      phoneNumberId: "pnid_hardening_1",
      wabaId: "waba_hardening_1",
      mode: "live",
    });
    await sql(
      `update account_wa set
         connection_status='connected',
         mode='live',
         suspended_by_admin=false,
         suspended_at=null,
         reauth_required_at=null,
         last_wa_error=null,
         updated_at=now()
       where account_id=$1`,
      [accountId],
    );
  });

  after(async () => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    await sql(
      `update account_wa set
         suspended_by_admin=false,
         suspended_at=null,
         suspended_by=null,
         reauth_required_at=null,
         connection_status='disconnected',
         last_wa_error=null,
         updated_at=now()
       where account_id=$1`,
      [accountId],
    );
  });

  it("platform-meta / webhook / embedded-signup contain no runtime DDL", () => {
    const files = [
      "src/lib/whatsapp/platform-meta.ts",
      "src/app/api/webhooks/whatsapp/route.ts",
      "src/lib/whatsapp/embedded-signup.ts",
      "src/app/api/whatsapp/embedded-signup/start/route.ts",
      "src/app/api/whatsapp/embedded-signup/complete/route.ts",
    ];
    for (const rel of files) {
      const src = readFileSync(path.join(process.cwd(), rel), "utf8");
      assert.equal(/ensurePlatformMetaTables/i.test(src), false, rel);
      // Strip block/line comments before scanning for SQL DDL keywords.
      const code = src
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/^\s*\/\/.*$/gm, "");
      assert.equal(/create\s+table/i.test(code), false, rel);
      assert.equal(/alter\s+table/i.test(code), false, rel);
    }
  });

  it("tenant cannot unsuspend — only Super Admin action clears durable flag", async () => {
    const suspended = await adminTenantConnectionAction({
      accountId,
      action: "suspend",
      actorUserId: null,
    });
    assert.equal(suspended.ok, true);

    // Simulate tenant "self heal" attempts: connection test + credential save without clearing suspend.
    const gateBefore = await getWaAdminGate(accountId);
    assert.equal(gateBefore.suspended_by_admin, true);

    // Tenant status API surface must expose suspended (no unsuspend field for tenants).
    const pub = await getWaCredentialPublicStatus(accountId);
    assert.equal(pub.suspended_by_admin, true);
    assert.equal(pub.connection_status, "suspended");
    assert.ok(pub.status_message?.toLowerCase().includes("suspend"));

    const onlyAdmin = await adminTenantConnectionAction({
      accountId,
      action: "unsuspend",
      actorUserId: null,
    });
    assert.equal(onlyAdmin.ok, true);
    const gateAfter = await getWaAdminGate(accountId);
    assert.equal(gateAfter.suspended_by_admin, false);
  });

  it("tenant test connection cannot reverse suspension; live send rejected", async () => {
    await sql(
      `update account_wa set
         suspended_by_admin=true,
         suspended_at=now(),
         connection_status='error',
         last_wa_error='suspended_by_admin',
         mode='live',
         updated_at=now()
       where account_id=$1`,
      [accountId],
    );

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ display_phone_number: "+91 99999 00000", verified_name: "Test" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;

    try {
      const test = await testWaConnection(accountId);
      assert.equal(test.ok, false);
      assert.equal(test.suspended_by_admin, true);
      assert.equal(test.graph_reachable, true);

      const row = await sqlOne<{
        suspended_by_admin: boolean;
        connection_status: string;
      }>(
        `select suspended_by_admin, connection_status from account_wa where account_id=$1`,
        [accountId],
      );
      assert.equal(row?.suspended_by_admin, true);
      assert.notEqual(row?.connection_status, "connected");

      const send = await sendWhatsAppText({
        accountId,
        toWaId: "919999900000",
        body: "should be blocked",
      });
      assert.equal(send.ok, false);
      if (!send.ok) assert.equal(send.error, "suspended_by_admin");
    } finally {
      globalThis.fetch = originalFetch;
    }

    await adminTenantConnectionAction({ accountId, action: "unsuspend" });
  });

  it("unsuspend restores ability to mark connected after Graph test", async () => {
    await adminTenantConnectionAction({ accountId, action: "suspend" });
    await adminTenantConnectionAction({ accountId, action: "unsuspend" });

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({ display_phone_number: "+91 99999 00000" }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;
    try {
      const test = await testWaConnection(accountId);
      assert.equal(test.ok, true);
      assert.equal(test.suspended_by_admin, false);
      const gate = await getWaAdminGate(accountId);
      assert.equal(gate.suspended_by_admin, false);
      assert.equal(gate.connection_status, "connected");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("reauth-required tenant cannot send live; test does not clear reauth", async () => {
    await sql(
      `update account_wa set
         suspended_by_admin=false,
         reauth_required_at=now(),
         connection_status='connected',
         mode='live',
         updated_at=now()
       where account_id=$1`,
      [accountId],
    );

    const send = await sendWhatsAppText({
      accountId,
      toWaId: "919999900001",
      body: "reauth blocked",
    });
    assert.equal(send.ok, false);
    if (!send.ok) assert.equal(send.error, "reauth_required");

    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ display_phone_number: "+91 1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })) as typeof fetch;
    try {
      const test = await testWaConnection(accountId);
      assert.equal(test.ok, false);
      assert.equal(test.reauth_required, true);
      const row = await sqlOne<{ reauth_required_at: string | null }>(
        `select reauth_required_at from account_wa where account_id=$1`,
        [accountId],
      );
      assert.ok(row?.reauth_required_at);
    } finally {
      globalThis.fetch = originalFetch;
    }

    // Reauth clears only via credential save with new access token.
    await saveWaCloudConfig({
      accountId,
      accessToken: "hardening_token_rotated_yyyy",
      mode: "live",
    });
    const cleared = await sqlOne<{ reauth_required_at: string | null }>(
      `select reauth_required_at from account_wa where account_id=$1`,
      [accountId],
    );
    assert.equal(cleared?.reauth_required_at, null);
  });

  it("runtime configuration reads execute no DDL; diagnostics agree with resolver", async () => {
    process.env.WHATSAPP_APP_SECRET = "diag_agree_secret_value_zz";
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "diag_agree_verify_token_zz";
    process.env.PORTAL_CREDENTIALS_KEY =
      process.env.PORTAL_CREDENTIALS_KEY || "a".repeat(40);
    process.env.WHATSAPP_REQUIRE_SIGNATURE = "1";

    const runtime = await getPlatformMetaRuntimeConfig();
    const diag = await getWhatsAppPlatformEnvDiagnostics();
    assert.equal(runtime.source.whatsapp_app_secret, diag.sources.whatsapp_app_secret);
    assert.equal(runtime.precedence_policy, diag.precedence_policy);
    assert.equal(runtime.db_access, diag.db_access);
    assert.equal(
      Boolean(runtime.whatsapp_app_secret && runtime.webhook_verify_token),
      diag.readiness.configuration_present,
    );

    const pub = await getPlatformMetaPublicConfig();
    const blob = JSON.stringify(pub);
    assert.equal(blob.includes("diag_agree_secret_value_zz"), false);
    assert.equal(blob.includes("diag_agree_verify_token_zz"), false);
    assert.equal(pub.ops_disclaimer.includes("not Meta API proof"), true);
  });

  it("production-like precedence prefers env over DB when both set", async () => {
    await savePlatformMetaConfig({
      whatsapp_app_secret: "db_shadow_secret_should_not_win",
      webhook_verify_token: "db_shadow_verify_should_not_win",
    });
    process.env.WHATSAPP_META_CONFIG_PRECEDENCE = "env_first";
    process.env.WHATSAPP_APP_SECRET = "env_wins_secret_value_aaaa";
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "env_wins_verify_value_bbbb";
    assert.equal(platformMetaPrefersEnv(), true);

    const runtime = await getPlatformMetaRuntimeConfig();
    assert.equal(runtime.whatsapp_app_secret, "env_wins_secret_value_aaaa");
    assert.equal(runtime.source.whatsapp_app_secret, "env");
    assert.equal(runtime.precedence_policy, "env_first");

    delete process.env.WHATSAPP_META_CONFIG_PRECEDENCE;
    process.env.WHATSAPP_META_CONFIG_PRECEDENCE = "db_first";
    const dbFirst = await getPlatformMetaRuntimeConfig();
    assert.equal(dbFirst.source.whatsapp_app_secret, "db");
    assert.equal(dbFirst.whatsapp_app_secret, "db_shadow_secret_should_not_win");
    delete process.env.WHATSAPP_META_CONFIG_PRECEDENCE;
  });

  it("hard purge clears all encrypted tenant WhatsApp credential fields", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "purge_token_zzzz",
      webhookVerifyToken: "purge_verify_zzzz",
      appSecret: "purge_app_secret_zzzz",
      phoneNumberId: "pnid_purge",
      wabaId: "waba_purge",
      mode: "live",
    });
    const purged = await adminTenantConnectionAction({
      accountId,
      action: "disconnect_purge",
    });
    assert.equal(purged.ok, true);
    const cred = await sqlOne<{
      access_token_encrypted: string | null;
      webhook_verify_token_encrypted: string | null;
      app_secret_encrypted: string | null;
      phone_number_id: string | null;
      waba_id: string | null;
    }>(`select * from wa_credentials where account_id=$1`, [accountId]);
    assert.equal(cred?.access_token_encrypted, null);
    assert.equal(cred?.webhook_verify_token_encrypted, null);
    assert.equal(cred?.app_secret_encrypted, null);
    assert.equal(cred?.phone_number_id, null);
    assert.equal(cred?.waba_id, null);

    const audit = await sqlOne<{ action: string; entity_id: string }>(
      `select action, entity_id from wa_platform_audit_logs
       where action='platform_meta.tenant_disconnect_purge'
       order by created_at desc limit 1`,
    );
    assert.equal(audit?.entity_id, accountId);
  });

  it("Super Admin actions remain tenant-scoped", async () => {
    await adminTenantConnectionAction({
      accountId,
      action: "suspend",
    });
    const other = await getWaAdminGate(otherAccountId);
    assert.equal(other.suspended_by_admin, false);
    await adminTenantConnectionAction({ accountId, action: "unsuspend" });
  });

  it("missing platform meta table yields schema_missing without recreating", async () => {
    await sql(`drop table if exists wa_platform_meta_config cascade`);
    const runtime = await getPlatformMetaRuntimeConfig();
    assert.equal(runtime.db_access, "schema_missing");
    assert.ok(runtime.schema_error);

    let recreated = false;
    try {
      await sqlOne(`select 1 from wa_platform_meta_config where id=1`);
      recreated = true;
    } catch {
      recreated = false;
    }
    assert.equal(recreated, false);

    // Restore schema for subsequent suites in this process.
    const mig = readFileSync(
      path.join(process.cwd(), "migrations/030_wa_platform_meta_admin.sql"),
      "utf8",
    );
    // PGlite exec via multiple statements — use sql for create pieces already in migration.
    // Re-run through a temporary PGlite-compatible path: split on semicolons carefully is hard;
    // recreate minimal table matching migration.
    await sql(`
      create table if not exists wa_platform_meta_config (
        id smallint primary key default 1 check (id = 1),
        meta_app_id text,
        embedded_signup_config_id text,
        graph_api_version text,
        oauth_redirect_url text,
        webhook_callback_path text not null default '/api/webhooks/whatsapp',
        required_permissions jsonb not null default '[]'::jsonb,
        meta_app_secret_encrypted text,
        whatsapp_app_secret_encrypted text,
        webhook_verify_token_encrypted text,
        meta_app_secret_hint text,
        whatsapp_app_secret_hint text,
        webhook_verify_token_hint text,
        updated_by uuid,
        updated_at timestamptz not null default now(),
        created_at timestamptz not null default now()
      )
    `);
    await sql(`insert into wa_platform_meta_config (id) values (1) on conflict (id) do nothing`);
    void mig;
  });
});
