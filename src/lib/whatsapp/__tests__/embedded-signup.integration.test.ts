/**
 * Phase 3 — Embedded Signup backend security (mocked Graph).
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  consumeWhatsAppOAuthState,
  createWhatsAppOAuthState,
  discoverWhatsAppAssetsWithToken,
  exchangeEmbeddedSignupCode,
  resolveVerifiedWhatsAppAssets,
} from "@/lib/whatsapp/embedded-signup";
import {
  getWaCredentialsServerOnly,
  saveWaCloudConfig,
} from "@/lib/whatsapp/cloud-api";
import { enforceRateLimit } from "@/lib/security/enforce-rate-limit";
import { resetRateLimitBuckets } from "@/lib/security/rate-limit";

const ENV_KEYS = [
  "META_APP_ID",
  "META_APP_SECRET",
  "WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID",
  "WHATSAPP_META_CONFIG_PRECEDENCE",
  "WHATSAPP_GRAPH_VERSION",
] as const;

type GraphGet = <T>(
  path: string,
  accessToken: string,
  search?: Record<string, string>,
) => Promise<{ ok: true; data: T } | { ok: false; error: string }>;

function mockGraph(assets: {
  wabaId: string;
  phoneId: string;
  display?: string;
  forgedPhoneReject?: boolean;
}): GraphGet {
  return async <T>(path: string, _token: string, search?: Record<string, string>) => {
    if (path === "/debug_token") {
      return {
        ok: true as const,
        data: {
          data: {
            app_id: process.env.META_APP_ID,
            is_valid: true,
            expires_at: Math.floor(Date.now() / 1000) + 3600,
          },
        } as T,
      };
    }
    if (path === "/me/whatsapp_business_accounts") {
      return {
        ok: true as const,
        data: {
          data: [
            {
              id: assets.wabaId,
              phone_numbers: {
                data: [
                  {
                    id: assets.phoneId,
                    display_phone_number: assets.display || "+91 90000 00001",
                  },
                ],
              },
            },
          ],
        } as T,
      };
    }
    if (path === `/${assets.wabaId}`) {
      return { ok: true as const, data: { id: assets.wabaId } as T };
    }
    if (path === `/${assets.wabaId}/phone_numbers`) {
      return {
        ok: true as const,
        data: {
          data: [
            {
              id: assets.phoneId,
              display_phone_number: assets.display || "+91 90000 00001",
            },
          ],
        } as T,
      };
    }
    if (path.startsWith("/") && path.slice(1) === assets.phoneId) {
      return {
        ok: true as const,
        data: {
          id: assets.phoneId,
          display_phone_number: assets.display || "+91 90000 00001",
        } as T,
      };
    }
    // Spoofed / unknown asset paths → not authorized
    if (path.match(/^\/\w+/)) {
      return { ok: false as const, error: "(#100) Object does not exist" };
    }
    void search;
    return { ok: false as const, error: `unexpected_path_${path}` };
  };
}

describe("whatsapp embedded signup security (phase 3)", () => {
  const saved: Record<string, string | undefined> = {};
  let accountId = "";

  before(async () => {
    for (const k of ENV_KEYS) saved[k] = process.env[k];
    process.env.META_APP_ID = "es_test_app_id";
    process.env.META_APP_SECRET = "es_test_app_secret_xxxx";
    process.env.WHATSAPP_EMBEDDED_SIGNUP_CONFIG_ID = "es_test_config";
    process.env.WHATSAPP_META_CONFIG_PRECEDENCE = "env_first";

    await ensureSeeded();
    const row = await sqlOne<{ id: string }>(
      `select id from accounts order by created_at asc limit 1`,
    );
    assert.ok(row?.id);
    accountId = row.id;
  });

  after(async () => {
    for (const k of ENV_KEYS) {
      if (saved[k] === undefined) delete process.env[k];
      else process.env[k] = saved[k];
    }
    await sql(`delete from whatsapp_oauth_states where account_id=$1`, [accountId]);
    await sql(`delete from wa_credentials where account_id=$1`, [accountId]);
    await sql(`delete from account_wa where account_id=$1`, [accountId]);
  });

  it("rejects forged phone/WABA that the token cannot manage", async () => {
    const graphGet = mockGraph({
      wabaId: "waba_real",
      phoneId: "phone_real",
    });
    const bad = await resolveVerifiedWhatsAppAssets({
      accessToken: "tok_user",
      claimedWabaId: "waba_spoofed",
      claimedPhoneNumberId: "phone_spoofed",
      deps: { graphGet },
    });
    assert.equal(bad.ok, false);
    if (!bad.ok) {
      assert.ok(
        bad.error === "asset_not_authorized" || bad.error === "asset_mismatch",
      );
    }
  });

  it("rejects claimed phone that is not under the claimed WABA", async () => {
    const graphGet: GraphGet = async <T>(path: string) => {
      if (path === "/waba_ok") {
        return { ok: true as const, data: { id: "waba_ok" } as T };
      }
      if (path === "/waba_ok/phone_numbers") {
        return {
          ok: true as const,
          data: {
            data: [{ id: "phone_other", display_phone_number: "+1" }],
          } as T,
        };
      }
      return { ok: false as const, error: "not_found" };
    };
    const bad = await resolveVerifiedWhatsAppAssets({
      accessToken: "tok",
      claimedWabaId: "waba_ok",
      claimedPhoneNumberId: "phone_forged",
      deps: { graphGet },
    });
    assert.equal(bad.ok, false);
    if (!bad.ok) assert.equal(bad.error, "asset_mismatch");
  });

  it("discovers WABA/phone when client omits IDs and persists expires_in", async () => {
    const graphGet = mockGraph({
      wabaId: "waba_discovered",
      phoneId: "phone_discovered",
      display: "+91 91111 22222",
    });

    // Seed unrelated secrets that must survive non-clobber merge on later verify-token save.
    await saveWaCloudConfig({
      accountId,
      accessToken: "pre_existing_should_be_replaced",
      appSecret: "keep_app_secret_zzzz",
      webhookVerifyToken: "keep_verify_token_yyyy",
      phoneNumberId: "old_phone",
      wabaId: "old_waba",
      mode: "live",
    });

    const result = await exchangeEmbeddedSignupCode({
      accountId,
      code: "auth_code_abc",
      deps: {
        exchangeCode: async () => ({
          ok: true,
          access_token: "es_exchanged_token_live_aaaa",
          expires_in: 7200,
        }),
        graphGet,
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.waba_id, "waba_discovered");
    assert.equal(result.phone_number_id, "phone_discovered");
    assert.equal(result.asset_source, "discovered");
    assert.ok(result.token_expires_at);
    assert.equal(
      JSON.stringify(result).includes("es_exchanged_token_live_aaaa"),
      false,
      "must not leak access token in exchange result",
    );

    const creds = await getWaCredentialsServerOnly(accountId);
    assert.equal(creds?.access_token, "es_exchanged_token_live_aaaa");
    assert.equal(creds?.phone_number_id, "phone_discovered");
    assert.equal(creds?.waba_id, "waba_discovered");
    assert.equal(creds?.app_secret, "keep_app_secret_zzzz");
    assert.equal(creds?.webhook_verify_token, "keep_verify_token_yyyy");

    const wa = await sqlOne<{ token_expires_at: string | null }>(
      `select token_expires_at from account_wa where account_id=$1`,
      [accountId],
    );
    assert.ok(wa?.token_expires_at);

    // Merge-only webhook update must not wipe token/app secret.
    await saveWaCloudConfig({
      accountId,
      webhookVerifyToken: "platform_verify_new",
      mode: "live",
    });
    const after = await getWaCredentialsServerOnly(accountId);
    assert.equal(after?.access_token, "es_exchanged_token_live_aaaa");
    assert.equal(after?.app_secret, "keep_app_secret_zzzz");
    assert.equal(after?.webhook_verify_token, "platform_verify_new");
    assert.equal(after?.phone_number_id, "phone_discovered");
  });

  it("accepts verified client-claimed IDs and prefers Graph display number", async () => {
    const graphGet = mockGraph({
      wabaId: "waba_claim",
      phoneId: "phone_claim",
      display: "+91 90000 11111",
    });
    const result = await exchangeEmbeddedSignupCode({
      accountId,
      code: "code2",
      wabaId: "waba_claim",
      phoneNumberId: "phone_claim",
      displayNumber: "+91 88888 00000",
      deps: {
        exchangeCode: async () => ({
          ok: true,
          access_token: "tok_claim_bbbb",
          expires_in: 3600,
        }),
        graphGet,
      },
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.asset_source, "claimed_verified");
    assert.equal(result.waba_id, "waba_claim");
    assert.equal(result.phone_number_id, "phone_claim");
    assert.equal(result.display_number, "+91 90000 11111");
  });

  it("rejects exchange when claimed IDs fail Graph ownership without overwriting credentials", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "keep_on_failed_verify_xxxx",
      phoneNumberId: "phone_keep",
      wabaId: "waba_keep",
      appSecret: "keep_secret_on_fail",
      mode: "live",
    });
    const before = await getWaCredentialsServerOnly(accountId);

    const graphGet = mockGraph({
      wabaId: "waba_real2",
      phoneId: "phone_real2",
    });
    const result = await exchangeEmbeddedSignupCode({
      accountId,
      code: "code3",
      wabaId: "waba_attacker",
      phoneNumberId: "phone_attacker",
      deps: {
        exchangeCode: async () => ({
          ok: true,
          access_token: "tok_bad_should_not_persist",
        }),
        graphGet,
      },
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.ok(
        result.error === "asset_not_authorized" || result.error === "asset_mismatch",
      );
    }

    const after = await getWaCredentialsServerOnly(accountId);
    assert.equal(after?.access_token, before?.access_token);
    assert.equal(after?.phone_number_id, "phone_keep");
    assert.equal(after?.waba_id, "waba_keep");
    assert.equal(after?.app_secret, "keep_secret_on_fail");
    assert.equal(
      JSON.stringify(result).includes("tok_bad_should_not_persist"),
      false,
    );
  });

  it("propagates Graph discovery failures instead of empty-asset success", async () => {
    const graphGet: GraphGet = async () => ({
      ok: false,
      error: "graph_timeout_simulated",
    });
    const discovered = await discoverWhatsAppAssetsWithToken("tok", { graphGet });
    assert.equal(discovered.ok, false);
    if (!discovered.ok) assert.equal(discovered.error, "graph_timeout_simulated");

    const resolved = await resolveVerifiedWhatsAppAssets({
      accessToken: "tok",
      deps: { graphGet },
    });
    assert.equal(resolved.ok, false);
    if (!resolved.ok) assert.equal(resolved.error, "graph_timeout_simulated");
  });

  it("rejects ambiguous multi-asset discovery without a unique claim", async () => {
    const graphGet: GraphGet = async <T>(path: string) => {
      if (path === "/debug_token") {
        return {
          ok: true as const,
          data: {
            data: {
              app_id: process.env.META_APP_ID,
              is_valid: true,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            },
          } as T,
        };
      }
      if (path === "/me/whatsapp_business_accounts") {
        return {
          ok: true as const,
          data: {
            data: [
              {
                id: "waba_a",
                phone_numbers: {
                  data: [{ id: "phone_a", display_phone_number: "+1" }],
                },
              },
              {
                id: "waba_b",
                phone_numbers: {
                  data: [{ id: "phone_b", display_phone_number: "+2" }],
                },
              },
            ],
          } as T,
        };
      }
      return { ok: false as const, error: `unexpected_${path}` };
    };

    const ambiguous = await resolveVerifiedWhatsAppAssets({
      accessToken: "tok",
      deps: { graphGet },
    });
    assert.equal(ambiguous.ok, false);
    if (!ambiguous.ok) assert.equal(ambiguous.error, "asset_ambiguous");

    const unique = await resolveVerifiedWhatsAppAssets({
      accessToken: "tok",
      claimedWabaId: "waba_b",
      claimedPhoneNumberId: "phone_b",
      deps: {
        graphGet: async <T>(path: string) => {
          if (path === "/waba_b") return { ok: true as const, data: { id: "waba_b" } as T };
          if (path === "/waba_b/phone_numbers") {
            return {
              ok: true as const,
              data: {
                data: [{ id: "phone_b", display_phone_number: "+2" }],
              } as T,
            };
          }
          if (path === "/phone_b") {
            return {
              ok: true as const,
              data: { id: "phone_b", display_phone_number: "+2" } as T,
            };
          }
          return graphGet(path, "tok");
        },
      },
    });
    assert.equal(unique.ok, true);
    if (unique.ok) {
      assert.equal(unique.waba_id, "waba_b");
      assert.equal(unique.phone_number_id, "phone_b");
    }
  });

  it("oauth state is single-use, tenant-bound, and rejects reuse / expiry", async () => {
    const rows = await sql<{ id: string }>(
      `select id from accounts order by created_at asc limit 2`,
    );
    const otherAccountId = rows[1]?.id;
    assert.ok(otherAccountId && otherAccountId !== accountId);

    const session = await createWhatsAppOAuthState({
      accountId,
      userId: null,
    });
    assert.ok(session.state);
    assert.equal(session.configured, true);

    const crossTenant = await consumeWhatsAppOAuthState(session.state, otherAccountId);
    assert.equal(crossTenant, false);

    const first = await consumeWhatsAppOAuthState(session.state, accountId);
    assert.equal(first, true);
    const reuse = await consumeWhatsAppOAuthState(session.state, accountId);
    assert.equal(reuse, false);

    const expiredState = `expired_${Date.now()}`;
    await sql(
      `insert into whatsapp_oauth_states (state, account_id, created_by, expires_at)
       values ($1,$2,null,now() - interval '1 minute')`,
      [expiredState, accountId],
    );
    const expired = await consumeWhatsAppOAuthState(expiredState, accountId);
    assert.equal(expired, false);
  });

  it("account-scoped ES rate-limit bucket returns 429 when exceeded", () => {
    resetRateLimitBuckets();
    const prevLimit = process.env.RATE_LIMIT_DEALER_API_LIMIT;
    process.env.RATE_LIMIT_DEALER_API_LIMIT = "3";
    try {
      const req = new Request("http://local.test/api/whatsapp/embedded-signup/complete", {
        method: "POST",
        headers: { "x-forwarded-for": "203.0.113.50" },
      });
      // Mirror complete route account bucket keying.
      const key = `wa-es-complete:acct:${accountId}`;
      assert.equal(enforceRateLimit(req, "dealer_api", key), null);
      assert.equal(enforceRateLimit(req, "dealer_api", key), null);
      assert.equal(enforceRateLimit(req, "dealer_api", key), null);
      const blocked = enforceRateLimit(req, "dealer_api", key);
      assert.ok(blocked);
      assert.equal(blocked!.status, 429);
    } finally {
      if (prevLimit === undefined) delete process.env.RATE_LIMIT_DEALER_API_LIMIT;
      else process.env.RATE_LIMIT_DEALER_API_LIMIT = prevLimit;
      resetRateLimitBuckets();
    }
  });
});

