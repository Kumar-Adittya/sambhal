import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  disconnectMetaConnection,
  getMetaConnection,
  ingestMetaAdLead,
  upsertMetaConnection,
} from "@/lib/ads/meta";
import { getMetaIntegrationHealth } from "@/lib/ads/health";
import { encryptMetaToken, decryptMetaToken } from "@/lib/ads/token-crypto";
import { selectMetaAssets } from "@/lib/ads/discover";

async function twoAccounts() {
  const rows = await sql<{ id: string; slug: string }>(
    `select id, slug from accounts order by created_at asc limit 2`,
  );
  assert.ok(rows.length >= 2, "need at least two accounts for isolation tests");
  return { a: rows[0]!, b: rows[1]! };
}

describe("Phase 9E Meta integration foundation", () => {
  before(async () => {
    await ensureSeeded();
  });

  it("stores encrypted live tokens and never exposes them via getMetaConnection", async () => {
    const { a } = await twoAccounts();
    const token = "EAAB_phase9e_live_token_abcdefghijklmnopqrstuvwxyz";
    await upsertMetaConnection(a.id, {
      mode: "live",
      access_token: token,
      granted_scopes: ["leads_retrieval", "pages_show_list"],
      connection_status: "permission_required",
      facebook_page_id: "page_a_9e",
      facebook_page_name: "Dealer A Page",
    });

    const pub = await getMetaConnection(a.id);
    assert.ok(pub);
    assert.equal((pub as { credentials_encrypted?: string }).credentials_encrypted, undefined);
    assert.equal(pub!.has_credentials, true);
    assert.equal(pub!.connection_status, "permission_required");
    assert.ok(pub!.credentials_hint);

    const raw = await sqlOne<{ credentials_encrypted: string }>(
      `select credentials_encrypted from meta_ad_connections where account_id=$1`,
      [a.id],
    );
    assert.ok(raw?.credentials_encrypted.startsWith("v1:"));
    assert.equal(decryptMetaToken(raw!.credentials_encrypted), token);
  });

  it("marks expired tokens in health", async () => {
    const { a } = await twoAccounts();
    await upsertMetaConnection(a.id, {
      mode: "live",
      access_token: "EAAB_expired_token_abcdefghijklmnop",
      token_expires_at: new Date(Date.now() - 60_000).toISOString(),
      connection_status: "connected",
      granted_scopes: [
        "leads_retrieval",
        "pages_show_list",
        "pages_manage_metadata",
        "pages_read_engagement",
        "ads_management",
      ],
    });
    const health = await getMetaIntegrationHealth(a.id);
    assert.equal(health.state, "expired");
    assert.equal(health.reconnectRecommended, true);
  });

  it("keeps demo mode distinct from live OAuth", async () => {
    const { b } = await twoAccounts();
    await upsertMetaConnection(b.id, {
      mode: "demo",
      facebook_page_id: "demo_page_only",
      facebook_page_name: "Demo Page",
      connection_status: "connected",
    });
    const health = await getMetaIntegrationHealth(b.id);
    assert.equal(health.isDemo, true);
    assert.ok(health.notes.some((n) => n.toLowerCase().includes("demo")));
    assert.equal(health.mode, "demo");
  });

  it("enforces tenant isolation for page asset selection", async () => {
    const { a, b } = await twoAccounts();
    await upsertMetaConnection(a.id, {
      mode: "live",
      access_token: "EAAB_iso_a_token_abcdefghijklmnop",
      connection_status: "connected",
    });
    await upsertMetaConnection(b.id, {
      mode: "live",
      access_token: "EAAB_iso_b_token_abcdefghijklmnop",
      connection_status: "connected",
    });

    const connA = await sqlOne<{ id: string }>(
      `select id from meta_ad_connections where account_id=$1`,
      [a.id],
    );
    await sql(
      `insert into meta_ad_assets (
         account_id, connection_id, asset_type, external_id, name, selected, access_token_encrypted
       ) values ($1::uuid,$2::uuid,'page','page_iso_a','A Page',false,$3)
       on conflict (account_id, asset_type, external_id) do update set name=excluded.name`,
      [a.id, connA!.id, encryptMetaToken("PAGE_TOKEN_A")],
    );

    // Selecting page for B must not touch A's assets
    await selectMetaAssets(b.id, { pageIds: ["page_iso_a"] });
    const stillUnselected = await sqlOne<{ selected: boolean }>(
      `select selected from meta_ad_assets where account_id=$1 and external_id='page_iso_a'`,
      [a.id],
    );
    assert.equal(stillUnselected?.selected, false);

    const bHas = await sqlOne<{ c: string }>(
      `select count(*)::text as c from meta_ad_assets
       where account_id=$1 and external_id='page_iso_a'`,
      [b.id],
    );
    assert.equal(Number(bHas?.c || 0), 0);
  });

  it("dedupes webhook lead events by external_lead_id", async () => {
    const { a } = await twoAccounts();
    const payload = {
      leadgen_id: `lead_dup_${Date.now()}`,
      form_id: "form1",
      field_data: [
        { name: "full_name", values: ["Dup Lead"] },
        { name: "phone_number", values: ["9876543210"] },
      ],
    };
    const first = await ingestMetaAdLead({ accountId: a.id, payload });
    assert.equal(first.ok, true);
    assert.equal(first.duplicate, false);
    const second = await ingestMetaAdLead({ accountId: a.id, payload });
    assert.equal(second.ok, true);
    assert.equal(second.duplicate, true);
    assert.equal(second.lead_id, first.lead_id);
  });

  it("disconnect clears credentials", async () => {
    const { a } = await twoAccounts();
    await upsertMetaConnection(a.id, {
      mode: "live",
      access_token: "EAAB_disconnect_token_abcdefghijklmnop",
      connection_status: "connected",
    });
    const result = await disconnectMetaConnection(a.id);
    assert.equal(result.ok, true);
    const raw = await sqlOne<{
      credentials_encrypted: string | null;
      connection_status: string;
    }>(
      `select credentials_encrypted, connection_status from meta_ad_connections where account_id=$1`,
      [a.id],
    );
    assert.equal(raw?.credentials_encrypted, null);
    assert.equal(raw?.connection_status, "disconnected");
    const health = await getMetaIntegrationHealth(a.id);
    assert.equal(health.state, "disconnected");
  });
});
