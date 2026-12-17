/**
 * Step 1 security fixes (2026-12-17): webhook signature tenant binding, single owner
 * per WhatsApp asset, no default register PIN, credentials key fail-closed.
 * Fixture-only — not live Meta verification.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql } from "@/lib/db";
import {
  findWaAssetOwnedElsewhere,
  registerWhatsAppCloudNumber,
  saveWaCloudConfig,
  verifyWhatsAppWebhookSignatureMultiTenant,
  WaAssetOwnedElsewhereError,
} from "@/lib/whatsapp/cloud-api";
import {
  CredentialsKeyNotConfiguredError,
  credentialsKeySource,
  decryptPortalCredentials,
  encryptPortalCredentials,
} from "@/lib/integrations/portals/crypto";
import { DEFAULT_WA_GRAPH_VERSION, waGraphVersion } from "@/lib/whatsapp/graph-version";

const env = process.env as Record<string, string | undefined>;

function sign(body: string, secret: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

function payload(entries: Array<{ waba: string; phone: string }>) {
  return JSON.stringify({
    object: "whatsapp_business_account",
    entry: entries.map((e) => ({
      id: e.waba,
      changes: [
        {
          field: "messages",
          value: {
            metadata: { phone_number_id: e.phone },
            messages: [{ from: "910000000001", id: `wamid.${Math.random()}`, type: "text" }],
          },
        },
      ],
    })),
  });
}

describe("whatsapp security step 1", () => {
  let accountA = "";
  let accountB = "";
  const stamp = Date.now();
  const phoneA = `PN_A_${stamp}`;
  const phoneB = `PN_B_${stamp}`;
  const wabaA = `WABA_A_${stamp}`;
  const wabaB = `WABA_B_${stamp}`;
  const secretA = `tenant-a-secret-${stamp}`;
  const secretB = `tenant-b-secret-${stamp}`;
  const saved = {
    WHATSAPP_APP_SECRET: env.WHATSAPP_APP_SECRET,
    META_APP_SECRET: env.META_APP_SECRET,
    WHATSAPP_CLOUD_REGISTER_PIN: env.WHATSAPP_CLOUD_REGISTER_PIN,
  };

  before(async () => {
    await ensureSeeded();
    delete env.WHATSAPP_APP_SECRET;
    delete env.META_APP_SECRET;
    delete env.WHATSAPP_CLOUD_REGISTER_PIN;
    const rows = await sql<{ id: string }>(
      `select id from accounts order by created_at asc limit 2`,
    );
    accountA = rows[0]!.id;
    accountB = rows[1]!.id;
    await saveWaCloudConfig({
      accountId: accountA,
      accessToken: "EAA-test-token-a",
      appSecret: secretA,
      phoneNumberId: phoneA,
      wabaId: wabaA,
    });
    await saveWaCloudConfig({
      accountId: accountB,
      accessToken: "EAA-test-token-b",
      appSecret: secretB,
      phoneNumberId: phoneB,
      wabaId: wabaB,
    });
  });

  after(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete env[k];
      else env[k] = v;
    }
  });

  it("accepts a tenant secret only for that tenant's own phone", async () => {
    const own = payload([{ waba: wabaA, phone: phoneA }]);
    assert.equal(await verifyWhatsAppWebhookSignatureMultiTenant(own, sign(own, secretA)), true);
  });

  it("rejects a tenant secret used to forge another tenant's events", async () => {
    const forged = payload([{ waba: wabaB, phone: phoneB }]);
    assert.equal(
      await verifyWhatsAppWebhookSignatureMultiTenant(forged, sign(forged, secretA)),
      false,
    );
  });

  it("rejects a tenant secret for payloads spanning two tenants or unmapped assets", async () => {
    const mixed = payload([
      { waba: wabaA, phone: phoneA },
      { waba: wabaB, phone: phoneB },
    ]);
    assert.equal(await verifyWhatsAppWebhookSignatureMultiTenant(mixed, sign(mixed, secretA)), false);
    const unmapped = payload([{ waba: "WABA_UNKNOWN", phone: "PN_UNKNOWN" }]);
    assert.equal(
      await verifyWhatsAppWebhookSignatureMultiTenant(unmapped, sign(unmapped, secretA)),
      false,
    );
  });

  it("accepts the platform app secret for any payload and rejects bad signatures", async () => {
    env.WHATSAPP_APP_SECRET = `platform-secret-${stamp}`;
    try {
      const body = payload([{ waba: wabaB, phone: phoneB }]);
      assert.equal(
        await verifyWhatsAppWebhookSignatureMultiTenant(body, sign(body, env.WHATSAPP_APP_SECRET)),
        true,
      );
      assert.equal(await verifyWhatsAppWebhookSignatureMultiTenant(body, "sha256=deadbeef"), false);
      assert.equal(await verifyWhatsAppWebhookSignatureMultiTenant(body, null), false);
    } finally {
      delete env.WHATSAPP_APP_SECRET;
    }
  });

  it("blocks connecting a phone number or WABA owned by another workspace", async () => {
    assert.equal(
      await findWaAssetOwnedElsewhere({ accountId: accountB, phoneNumberId: phoneA }),
      "phone_number_id",
    );
    assert.equal(
      await findWaAssetOwnedElsewhere({ accountId: accountB, wabaId: wabaA }),
      "waba_id",
    );
    assert.equal(
      await findWaAssetOwnedElsewhere({ accountId: accountA, phoneNumberId: phoneA, wabaId: wabaA }),
      null,
    );
    await assert.rejects(
      saveWaCloudConfig({ accountId: accountB, phoneNumberId: phoneA }),
      (e: unknown) => e instanceof WaAssetOwnedElsewhereError && e.field === "phone_number_id",
    );
  });

  it("refuses to register a number without an explicit 6-digit PIN", async () => {
    const res = await registerWhatsAppCloudNumber(accountA);
    assert.equal(res.ok, false);
    assert.equal(res.message, "register_pin_not_configured");
    env.WHATSAPP_CLOUD_REGISTER_PIN = "123";
    try {
      const short = await registerWhatsAppCloudNumber(accountA);
      assert.equal(short.message, "register_pin_not_configured");
    } finally {
      delete env.WHATSAPP_CLOUD_REGISTER_PIN;
    }
  });

  it("defaults the Graph version past the v21.0 sunset", () => {
    const prev = env.WHATSAPP_GRAPH_VERSION;
    delete env.WHATSAPP_GRAPH_VERSION;
    try {
      assert.equal(waGraphVersion(), DEFAULT_WA_GRAPH_VERSION);
      assert.notEqual(DEFAULT_WA_GRAPH_VERSION, "v21.0");
      env.WHATSAPP_GRAPH_VERSION = "not-a-version";
      assert.equal(waGraphVersion(), DEFAULT_WA_GRAPH_VERSION);
    } finally {
      if (prev === undefined) delete env.WHATSAPP_GRAPH_VERSION;
      else env.WHATSAPP_GRAPH_VERSION = prev;
    }
  });

  it("never encrypts with the public demo key in production, but still reads legacy rows", () => {
    const prev = {
      NODE_ENV: env.NODE_ENV,
      PORTAL_CREDENTIALS_KEY: env.PORTAL_CREDENTIALS_KEY,
      N8N_WEBHOOK_SECRET: env.N8N_WEBHOOK_SECRET,
    };
    try {
      delete env.PORTAL_CREDENTIALS_KEY;
      delete env.N8N_WEBHOOK_SECRET;
      env.NODE_ENV = "development";
      const legacy = encryptPortalCredentials({ value: "legacy-secret" });
      assert.equal(credentialsKeySource(), "demo_fallback");

      env.NODE_ENV = "production";
      assert.throws(
        () => encryptPortalCredentials({ value: "x" }),
        (e: unknown) => e instanceof CredentialsKeyNotConfiguredError,
      );

      env.PORTAL_CREDENTIALS_KEY = `real-key-${stamp}`;
      assert.equal(credentialsKeySource(), "PORTAL_CREDENTIALS_KEY");
      assert.equal(decryptPortalCredentials(legacy)?.value, "legacy-secret");
      const fresh = encryptPortalCredentials({ value: "new-secret" });
      assert.equal(decryptPortalCredentials(fresh)?.value, "new-secret");

      delete env.PORTAL_CREDENTIALS_KEY;
      env.NODE_ENV = "development";
      assert.equal(decryptPortalCredentials(fresh), null, "new rows are not readable with the demo key");
    } finally {
      for (const [k, v] of Object.entries(prev)) {
        if (v === undefined) delete env[k];
        else env[k] = v;
      }
    }
  });
});
