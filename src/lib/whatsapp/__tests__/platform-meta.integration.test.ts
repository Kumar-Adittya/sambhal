/**
 * Phase 1 Super Admin Meta platform config — secrets masked, env fallback, ops asserts.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  getPlatformMetaPublicConfig,
  getPlatformMetaRuntimeConfig,
  savePlatformMetaConfig,
  savePlatformMetaOpsStatus,
  computePlatformConfiguredState,
} from "@/lib/whatsapp/platform-meta";

const ENV_KEYS = [
  "META_APP_ID",
  "META_APP_SECRET",
  "WHATSAPP_APP_SECRET",
  "WHATSAPP_WEBHOOK_VERIFY_TOKEN",
  "WHATSAPP_VERIFY_TOKEN",
  "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID",
  "WHATSAPP_META_CONFIG_PRECEDENCE",
] as const;

describe("whatsapp platform meta admin config", () => {
  const saved: Record<string, string | undefined> = {};

  before(async () => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    await ensureSeeded();
  });

  after(() => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
  });

  it("falls back to env when DB secrets are empty", async () => {
    process.env.WHATSAPP_META_CONFIG_PRECEDENCE = "db_first";
    // Clear DB so env fallback is observable under db_first.
    await savePlatformMetaConfig({
      meta_app_id: null,
      embedded_signup_config_id: null,
    });
    await sql(
      `update wa_platform_meta_config set
         meta_app_secret_encrypted=null,
         whatsapp_app_secret_encrypted=null,
         webhook_verify_token_encrypted=null,
         meta_app_secret_hint=null,
         whatsapp_app_secret_hint=null,
         webhook_verify_token_hint=null
       where id=1`,
    );
    process.env.META_APP_ID = "env_app_123456";
    process.env.META_APP_SECRET = "env_meta_secret_value_xxxx";
    process.env.WHATSAPP_APP_SECRET = "env_wa_secret_value_yyyy";
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = "env_verify_token_zzzz";
    process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID = "env_config_id";

    const runtime = await getPlatformMetaRuntimeConfig();
    assert.equal(runtime.meta_app_id, "env_app_123456");
    assert.equal(runtime.source.meta_app_id, "env");
    assert.equal(runtime.meta_app_secret, "env_meta_secret_value_xxxx");
    assert.equal(runtime.source.whatsapp_app_secret, "env");
    assert.equal(computePlatformConfiguredState(runtime), "CONFIGURED");
  });

  it("masks secrets on public GET and blank PATCH does not wipe", async () => {
    process.env.WHATSAPP_META_CONFIG_PRECEDENCE = "db_first";
    const before = await getPlatformMetaPublicConfig();
    assert.equal(before.secrets.meta_app_secret.configured, true);
    assert.ok(before.secrets.meta_app_secret.hint?.startsWith("****"));
    assert.equal(JSON.stringify(before).includes("env_meta_secret_value_xxxx"), false);

    await savePlatformMetaConfig({
      meta_app_id: "db_app_999",
      // omit secrets — must leave encrypted values unchanged if any
    });

    const afterSave = await savePlatformMetaConfig({
      meta_app_secret: "db_rotated_secret_aaaa",
      whatsapp_app_secret: "db_wa_secret_bbbb",
      webhook_verify_token: "db_verify_cccc",
    });
    assert.equal(afterSave.secrets.meta_app_secret.configured, true);
    assert.ok(afterSave.secrets.meta_app_secret.hint?.includes("aaaa"));

    const runtime = await getPlatformMetaRuntimeConfig();
    assert.equal(runtime.meta_app_secret, "db_rotated_secret_aaaa");
    assert.equal(runtime.source.meta_app_secret, "db");

    const blank = await savePlatformMetaConfig({
      meta_app_id: "db_app_999",
      meta_app_secret: "",
      whatsapp_app_secret: null,
    });
    assert.equal(blank.meta_app_id, "db_app_999");
    const still = await getPlatformMetaRuntimeConfig();
    assert.equal(still.meta_app_secret, "db_rotated_secret_aaaa");
  });

  it("never auto-sets ops Meta approval from env presence alone", async () => {
    const ops = await savePlatformMetaOpsStatus({
      business_verification: "BUSINESS_VERIFICATION_PENDING",
      app_review: "APP_REVIEW_PENDING",
      access_verification: "ACCESS_VERIFICATION_PENDING",
      tech_provider_ready: false,
      production_enabled: false,
      note: "phase1_test",
    });
    assert.equal(ops.tech_provider_ready, false);
    assert.equal(ops.production_enabled, false);
    assert.equal(ops.business_verification, "BUSINESS_VERIFICATION_PENDING");

    // Env is fully configured above — ops must remain pending until explicitly asserted.
    const pub = await getPlatformMetaPublicConfig();
    assert.equal(pub.ops_status.tech_provider_ready, false);
    assert.equal(pub.computed_state, "CONFIGURED");
    assert.match(pub.ops_disclaimer, /not Meta API proof/i);
  });

  it("records platform audit on config save", async () => {
    await savePlatformMetaConfig({ graph_api_version: "v21.0" });
    const row = await sqlOne<{ action: string }>(
      `select action from wa_platform_audit_logs
       where action = 'platform_meta.config_save'
       order by created_at desc limit 1`,
    );
    assert.ok(row?.action);
  });
});
