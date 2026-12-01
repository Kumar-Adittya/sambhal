import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it, before } from "node:test";
import { encryptMetaToken, decryptMetaToken, hintMetaToken } from "@/lib/ads/token-crypto";
import {
  buildAuthorizationUrl,
  consumeOAuthState,
  createOAuthState,
  verifyMetaWebhookSignature,
} from "@/lib/ads/oauth";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";

describe("Meta token crypto", () => {
  it("encrypts and decrypts access tokens", () => {
    const token = "EAAB_test_token_value_1234567890";
    const enc = encryptMetaToken(token);
    assert.ok(enc.startsWith("v1:"));
    assert.notEqual(enc, token);
    assert.equal(decryptMetaToken(enc), token);
  });

  it("reads legacy base64 tokens", () => {
    const legacy = Buffer.from("legacy_token_abcdefghijklmnop", "utf8").toString("base64");
    assert.equal(decryptMetaToken(legacy), "legacy_token_abcdefghijklmnop");
  });

  it("hints without exposing full token", () => {
    const hint = hintMetaToken("ABCDEFGHIJKLMNOP");
    assert.ok(hint.includes("…"));
    assert.ok(!hint.includes("EFGHIJKL"));
  });
});

describe("Meta webhook signature", () => {
  it("validates X-Hub-Signature-256", () => {
    process.env.META_APP_SECRET = "test_app_secret";
    const body = '{"object":"page"}';
    const sig =
      "sha256=" + createHmac("sha256", "test_app_secret").update(body, "utf8").digest("hex");
    assert.equal(verifyMetaWebhookSignature(body, sig), true);
    assert.equal(verifyMetaWebhookSignature(body, "sha256=deadbeef"), false);
    assert.equal(verifyMetaWebhookSignature(body, null), false);
  });
});

describe("Meta OAuth state", () => {
  before(async () => {
    await ensureSeeded();
  });

  it("creates and consumes one-time state", async () => {
    const account = await sqlOne<{ id: string }>(
      `select id from accounts order by created_at asc limit 1`,
    );
    assert.ok(account);

    const { state } = await createOAuthState({
      accountId: account!.id,
      redirectPath: "/portal/ads",
    });
    assert.ok(state.length > 10);

    const first = await consumeOAuthState(state);
    assert.equal(first.ok, true);
    if (first.ok) assert.equal(first.accountId, account!.id);

    const reused = await consumeOAuthState(state);
    assert.equal(reused.ok, false);
    if (!reused.ok) assert.equal(reused.error, "state_reused");
  });

  it("rejects invalid and expired state", async () => {
    const bad = await consumeOAuthState("no-such-state");
    assert.equal(bad.ok, false);

    const account = await sqlOne<{ id: string }>(
      `select id from accounts order by created_at asc limit 1`,
    );
    assert.ok(account);
    const state = `exp_${Date.now()}`;
    await sql(
      `insert into meta_oauth_states (account_id, state, redirect_path, expires_at)
       values ($1::uuid, $2, '/portal/ads', now() - interval '1 minute')`,
      [account!.id, state],
    );
    const expired = await consumeOAuthState(state);
    assert.equal(expired.ok, false);
    if (!expired.ok) assert.equal(expired.error, "state_expired");
  });

  it("builds authorize URL only when app configured", () => {
    const prevId = process.env.META_APP_ID;
    const prevSecret = process.env.META_APP_SECRET;
    process.env.META_APP_ID = "1234567890";
    process.env.META_APP_SECRET = "secret";
    const built = buildAuthorizationUrl({
      state: "abc",
      redirectUri: "https://example.com/api/ads/oauth/callback",
    });
    assert.equal(built.ok, true);
    if (built.ok) {
      assert.ok(built.url.includes("facebook.com"));
      assert.ok(built.url.includes("client_id=1234567890"));
      assert.ok(built.url.includes("state=abc"));
      assert.ok(built.url.includes("pages_show_list") || built.url.includes("config_id"));
    }
    process.env.META_APP_ID = prevId;
    process.env.META_APP_SECRET = prevSecret;
  });
});
