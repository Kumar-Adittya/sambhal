/**
 * Phase 4 — multi-connection schema, backfill, dual-write, isolation.
 */
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import {
  saveWaCloudConfig,
  getWaCredentialsServerOnly,
  __setWaSaveTxTestHook,
} from "@/lib/whatsapp/cloud-api";
import { adminTenantConnectionAction } from "@/lib/whatsapp/platform-meta";
import {
  dualWriteDefaultConnection,
  ensureWaMultiConnectionBackfill,
  getDefaultWaConnectionId,
  multiConnectionSchemaReady,
  reconcileDefaultConnectionFromLegacy,
} from "@/lib/whatsapp/multi-connection";

describe("whatsapp multi-connection schema (phase 4)", () => {
  let accountId = "";
  let otherAccountId = "";

  before(async () => {
    await ensureSeeded();
    assert.equal(await multiConnectionSchemaReady(), true);

    const rows = await sql<{ id: string }>(
      `select id from accounts order by created_at asc limit 2`,
    );
    assert.ok(rows[0]?.id);
    assert.ok(rows[1]?.id);
    accountId = rows[0]!.id;
    otherAccountId = rows[1]!.id;
  });

  after(async () => {
    for (const id of [accountId, otherAccountId]) {
      await sql(`delete from wa_connection_audit_events where account_id=$1`, [id]);
      await sql(
        `delete from wa_phone_numbers where account_id=$1`,
        [id],
      ).catch(() => undefined);
      await sql(
        `delete from wa_connection_credentials where account_id=$1`,
        [id],
      ).catch(() => undefined);
      await sql(`delete from wa_connections where account_id=$1`, [id]);
      await sql(`delete from wa_credentials where account_id=$1`, [id]);
      await sql(`delete from account_wa where account_id=$1`, [id]);
    }
  });

  it("backfill/migration created tables and dual-write creates default connection", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "p4_token_live_aaaa",
      appSecret: "p4_app_secret_bbbb",
      webhookVerifyToken: "p4_verify_cccc",
      phoneNumberId: "pnid_p4_primary",
      wabaId: "waba_p4_primary",
      displayNumber: "+91 90000 11111",
      mode: "live",
    });

    const connId = await getDefaultWaConnectionId(accountId);
    assert.ok(connId);

    const conn = await sqlOne<{
      waba_id: string | null;
      is_default: boolean;
      mode: string;
      connection_status: string;
    }>(`select waba_id, is_default, mode, connection_status from wa_connections where id=$1`, [
      connId,
    ]);
    assert.equal(conn?.is_default, true);
    assert.equal(conn?.waba_id, "waba_p4_primary");
    assert.equal(conn?.mode, "live");

    const phones = await sql<{ phone_number_id: string; live_routing: boolean; is_default: boolean }>(
      `select phone_number_id, live_routing, is_default from wa_phone_numbers where connection_id=$1`,
      [connId],
    );
    assert.equal(phones.length, 1);
    assert.equal(phones[0]?.phone_number_id, "pnid_p4_primary");
    assert.equal(phones[0]?.live_routing, true);
    assert.equal(phones[0]?.is_default, true);

    const cred = await sqlOne<{
      access_token_encrypted: string | null;
      app_secret_encrypted: string | null;
      webhook_verify_token_encrypted: string | null;
      token_hint: string | null;
    }>(`select * from wa_connection_credentials where connection_id=$1`, [connId]);
    assert.ok(cred?.access_token_encrypted);
    assert.ok(cred?.app_secret_encrypted);
    assert.ok(cred?.webhook_verify_token_encrypted);
    assert.ok(cred?.token_hint?.startsWith("****"));

    // Legacy readers unchanged.
    const legacy = await getWaCredentialsServerOnly(accountId);
    assert.equal(legacy?.access_token, "p4_token_live_aaaa");
    assert.equal(legacy?.phone_number_id, "pnid_p4_primary");
  });

  it("blank secret merge does not wipe connection credentials", async () => {
    await saveWaCloudConfig({
      accountId,
      webhookVerifyToken: "p4_verify_updated",
      mode: "live",
    });

    const connId = await getDefaultWaConnectionId(accountId);
    const cred = await sqlOne<{
      access_token_encrypted: string | null;
      app_secret_encrypted: string | null;
      webhook_verify_token_encrypted: string | null;
    }>(`select * from wa_connection_credentials where connection_id=$1`, [connId]);
    assert.ok(cred?.access_token_encrypted);
    assert.ok(cred?.app_secret_encrypted);
    assert.ok(cred?.webhook_verify_token_encrypted);

    const legacy = await getWaCredentialsServerOnly(accountId);
    assert.equal(legacy?.access_token, "p4_token_live_aaaa");
    assert.equal(legacy?.app_secret, "p4_app_secret_bbbb");
    assert.equal(legacy?.webhook_verify_token, "p4_verify_updated");
  });

  it("rejects cross-tenant phone/credential attach via FK account_id guard", async () => {
    const connId = await getDefaultWaConnectionId(accountId);
    assert.ok(connId);

    await assert.rejects(async () => {
      await sql(
        `insert into wa_phone_numbers
           (account_id, connection_id, phone_number_id, is_default, live_routing, status)
         values ($1,$2,'pnid_cross_tenant',false,false,'pending')`,
        [otherAccountId, connId],
      );
    });

    await assert.rejects(async () => {
      await sql(
        `insert into wa_connection_credentials
           (connection_id, account_id, access_token_encrypted)
         values ($1,$2,'x')
         on conflict (connection_id) do update set account_id = excluded.account_id`,
        [connId, otherAccountId],
      );
    });
  });

  it("enforces global live_routing phone uniqueness", async () => {
    await saveWaCloudConfig({
      accountId: otherAccountId,
      accessToken: "other_token_xxxx",
      phoneNumberId: "pnid_other_unique",
      wabaId: "waba_other",
      mode: "live",
    });

    await assert.rejects(async () => {
      await sql(
        `insert into wa_phone_numbers
           (account_id, connection_id, phone_number_id, is_default, live_routing, status)
         select $1, id, 'pnid_p4_primary', false, true, 'pending'
         from wa_connections where account_id=$1 and is_default=true`,
        [otherAccountId],
      );
    });
  });

  it("hard purge clears legacy and default connection secrets/IDs", async () => {
    const beforeConn = await getDefaultWaConnectionId(accountId);
    assert.ok(beforeConn);

    const result = await adminTenantConnectionAction({
      accountId,
      action: "disconnect_purge",
    });
    assert.equal(result.ok, true);

    const legacy = await getWaCredentialsServerOnly(accountId);
    assert.equal(legacy?.access_token, undefined);
    assert.equal(legacy?.phone_number_id, undefined);
    assert.equal(legacy?.waba_id, undefined);

    const aw = await sqlOne<{
      phone_number_id: string | null;
      waba_id: string | null;
      connection_status: string;
    }>(`select phone_number_id, waba_id, connection_status from account_wa where account_id=$1`, [
      accountId,
    ]);
    assert.equal(aw?.phone_number_id, null);
    assert.equal(aw?.waba_id, null);
    assert.equal(aw?.connection_status, "disconnected");

    const phones = await sql(
      `select id from wa_phone_numbers where connection_id=$1`,
      [beforeConn],
    );
    assert.equal(phones.length, 0);

    const cred = await sqlOne<{
      access_token_encrypted: string | null;
      app_secret_encrypted: string | null;
      webhook_verify_token_encrypted: string | null;
    }>(`select * from wa_connection_credentials where connection_id=$1`, [beforeConn]);
    assert.equal(cred?.access_token_encrypted, null);
    assert.equal(cred?.app_secret_encrypted, null);
    assert.equal(cred?.webhook_verify_token_encrypted, null);

    const conn = await sqlOne<{ waba_id: string | null; connection_status: string }>(
      `select waba_id, connection_status from wa_connections where id=$1`,
      [beforeConn],
    );
    assert.equal(conn?.waba_id, null);
    assert.equal(conn?.connection_status, "disconnected");
  });

  it("suspend dual-writes to default connection without clearing credentials", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "p4_after_purge_token",
      phoneNumberId: "pnid_p4_after_purge",
      wabaId: "waba_p4_after_purge",
      mode: "live",
    });

    const result = await adminTenantConnectionAction({
      accountId,
      action: "suspend",
    });
    assert.equal(result.ok, true);

    const conn = await sqlOne<{
      suspended_by_admin: boolean;
      connection_status: string;
      last_wa_error: string | null;
    }>(
      `select suspended_by_admin, connection_status, last_wa_error
       from wa_connections where account_id=$1 and is_default=true`,
      [accountId],
    );
    assert.equal(conn?.suspended_by_admin, true);
    assert.equal(conn?.connection_status, "error");
    assert.equal(conn?.last_wa_error, "suspended_by_admin");

    const legacy = await getWaCredentialsServerOnly(accountId);
    assert.equal(legacy?.access_token, "p4_after_purge_token");

    await adminTenantConnectionAction({ accountId, action: "unsuspend" });
  });

  it("exactly one default connection per account", async () => {
    const defaults = await sql(
      `select id from wa_connections where account_id=$1 and is_default=true`,
      [accountId],
    );
    assert.equal(defaults.length, 1);

    await assert.rejects(async () => {
      await sql(
        `insert into wa_connections
           (account_id, connection_method, connection_status, mode, is_default)
         values ($1,'manual','pending','live',true)`,
        [accountId],
      );
    });
  });

  it("preserves connection status across routine credential updates", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "p41_status_token",
      phoneNumberId: "pnid_p41_status",
      wabaId: "waba_p41_status",
      mode: "live",
    });
    const connId = await getDefaultWaConnectionId(accountId);
    assert.ok(connId);
    await sql(
      `update wa_connections set connection_status='connected', updated_at=now()
       where id=$1`,
      [connId],
    );
    await sql(
      `update account_wa set connection_status='connected', updated_at=now()
       where account_id=$1`,
      [accountId],
    );
    await sql(
      `update wa_phone_numbers set status='active', updated_at=now()
       where connection_id=$1 and is_default=true`,
      [connId],
    );

    await saveWaCloudConfig({
      accountId,
      webhookVerifyToken: "p41_verify_only",
      mode: "live",
    });

    const conn = await sqlOne<{ connection_status: string }>(
      `select connection_status from wa_connections where id=$1`,
      [connId],
    );
    assert.equal(conn?.connection_status, "connected");

    const phone = await sqlOne<{ status: string }>(
      `select status from wa_phone_numbers where connection_id=$1 and is_default=true`,
      [connId],
    );
    assert.equal(phone?.status, "active");

    const legacy = await sqlOne<{ connection_status: string }>(
      `select connection_status from account_wa where account_id=$1`,
      [accountId],
    );
    assert.equal(legacy?.connection_status, "connected");
  });

  it("rejects oauth connection_id from another tenant", async () => {
    const otherConn = await getDefaultWaConnectionId(otherAccountId);
    assert.ok(otherConn);
    const state = `oauth_cross_${Date.now()}`;
    await assert.rejects(async () => {
      await sql(
        `insert into whatsapp_oauth_states (state, account_id, connection_id, expires_at)
         values ($1,$2,$3,now() + interval '10 minutes')`,
        [state, accountId, otherConn],
      );
    });
  });

  it("fail-closed dual-write throws when multi-connection schema is missing", async () => {
    const brokenDb = {
      sql: async () => {
        throw new Error("relation wa_connections does not exist");
      },
      sqlOne: async () => {
        throw new Error("relation wa_connections does not exist");
      },
    };
    await assert.rejects(
      () =>
        dualWriteDefaultConnection(
          {
            accountId,
            phoneNumberId: "pnid_missing_schema",
            wabaId: "waba_missing_schema",
            mode: "live",
            writeCredentials: true,
            accessTokenEncrypted: "x",
          },
          brokenDb as never,
        ),
      /wa_multi_connection_schema_missing/,
    );
  });

  it("concurrent credential saves leave legacy and dual-write consistent", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "p42_base_token",
      phoneNumberId: "pnid_p42_concurrent",
      wabaId: "waba_p42_concurrent",
      mode: "live",
    });
    const connId = await getDefaultWaConnectionId(accountId);
    assert.ok(connId);
    await sql(
      `update wa_connections set connection_status='connected', updated_at=now() where id=$1`,
      [connId],
    );
    await sql(
      `update account_wa set connection_status='connected', updated_at=now() where account_id=$1`,
      [accountId],
    );

    await Promise.all([
      saveWaCloudConfig({
        accountId,
        accessToken: "p42_concurrent_alpha",
        phoneNumberId: "pnid_p42_concurrent",
        wabaId: "waba_p42_concurrent",
        mode: "live",
      }),
      saveWaCloudConfig({
        accountId,
        accessToken: "p42_concurrent_beta",
        phoneNumberId: "pnid_p42_concurrent",
        wabaId: "waba_p42_concurrent",
        mode: "live",
      }),
    ]);

    const legacy = await getWaCredentialsServerOnly(accountId);
    assert.ok(
      legacy?.access_token === "p42_concurrent_alpha" ||
        legacy?.access_token === "p42_concurrent_beta",
    );

    const cred = await sqlOne<{ token_hint: string | null }>(
      `select token_hint from wa_connection_credentials where connection_id=$1`,
      [connId],
    );
    assert.ok(cred?.token_hint);
    assert.equal(cred?.token_hint, `****${legacy!.access_token!.slice(-4)}`);

    const conn = await sqlOne<{ connection_status: string }>(
      `select connection_status from wa_connections where id=$1`,
      [connId],
    );
    assert.equal(conn?.connection_status, "connected");

    // Reconcile from DB must not stomp status and must mirror current legacy token hint.
    await reconcileDefaultConnectionFromLegacy(accountId);
    const after = await sqlOne<{ connection_status: string }>(
      `select connection_status from wa_connections where id=$1`,
      [connId],
    );
    assert.equal(after?.connection_status, "connected");
  });

  it("033 oauth composite FK creation is idempotent", async () => {
    // Re-running the guarded DO block (scoped by conrelid) must not throw.
    await sql(`
      do $$
      begin
        if not exists (
          select 1 from pg_constraint
          where conname = 'whatsapp_oauth_states_connection_account_fkey'
            and conrelid = 'whatsapp_oauth_states'::regclass
        ) then
          alter table whatsapp_oauth_states
            add constraint whatsapp_oauth_states_connection_account_fkey
            foreign key (connection_id, account_id)
            references wa_connections (id, account_id)
            on delete cascade;
        end if;
      end $$;
    `);
    const row = await sqlOne<{ c: number }>(
      `select count(*)::int as c from pg_constraint
       where conname = 'whatsapp_oauth_states_connection_account_fkey'
         and conrelid = 'whatsapp_oauth_states'::regclass`,
    );
    assert.equal(row?.c, 1);
  });

  it("blank-field save retry preserves concurrent token T2 (Phase 4.2.1 M1)", async () => {
    await saveWaCloudConfig({
      accountId,
      accessToken: "p421_token_T1_aaaa",
      phoneNumberId: "pnid_p421_retry",
      wabaId: "waba_p421_retry",
      webhookVerifyToken: "verify_T1",
      mode: "live",
    });

    __setWaSaveTxTestHook(async ({ attempt }) => {
      if (attempt === 1) {
        __setWaSaveTxTestHook(null);
        await saveWaCloudConfig({
          accountId,
          accessToken: "p421_token_T2_bbbb",
          phoneNumberId: "pnid_p421_retry",
          wabaId: "waba_p421_retry",
          mode: "live",
        });
        throw new Error("forced_tx_retry");
      }
    });

    try {
      await saveWaCloudConfig({
        accountId,
        webhookVerifyToken: "verify_only_update",
        mode: "live",
      });
    } finally {
      __setWaSaveTxTestHook(null);
    }

    const legacy = await getWaCredentialsServerOnly(accountId);
    assert.equal(legacy?.access_token, "p421_token_T2_bbbb");
    assert.equal(legacy?.webhook_verify_token, "verify_only_update");
    assert.notEqual(legacy?.access_token, "p421_token_T1_aaaa");
  });

  it("repairs orphan phone/credential rows via ensureWaMultiConnectionBackfill", async () => {
    // Simulate partial failure: wipe multi tables for otherAccount, keep legacy.
    await sql(`delete from wa_phone_numbers where account_id=$1`, [otherAccountId]);
    await sql(`delete from wa_connection_credentials where account_id=$1`, [
      otherAccountId,
    ]);
    await sql(`delete from wa_connections where account_id=$1`, [otherAccountId]);

    await sql(
      `insert into wa_credentials
         (account_id, access_token_encrypted, token_hint, phone_number_id, waba_id, updated_at)
       values ($1,'enc_orphan_token','****orph','pnid_orphan_repair','waba_orphan',now())
       on conflict (account_id) do update set
         access_token_encrypted=excluded.access_token_encrypted,
         token_hint=excluded.token_hint,
         phone_number_id=excluded.phone_number_id,
         waba_id=excluded.waba_id,
         updated_at=now()`,
      [otherAccountId],
    );
    await sql(
      `insert into account_wa (account_id, phone_number_id, waba_id, connection_status, mode, updated_at)
       values ($1,'pnid_orphan_repair','waba_orphan','pending','live',now())
       on conflict (account_id) do update set
         phone_number_id=excluded.phone_number_id,
         waba_id=excluded.waba_id,
         mode=excluded.mode,
         updated_at=now()`,
      [otherAccountId],
    );

    const result = await ensureWaMultiConnectionBackfill(otherAccountId);
    assert.equal(result.ok, true);

    const connId = await getDefaultWaConnectionId(otherAccountId);
    assert.ok(connId);
    const phone = await sqlOne<{ phone_number_id: string }>(
      `select phone_number_id from wa_phone_numbers where connection_id=$1`,
      [connId],
    );
    assert.equal(phone?.phone_number_id, "pnid_orphan_repair");
    const cred = await sqlOne<{ access_token_encrypted: string | null }>(
      `select access_token_encrypted from wa_connection_credentials where connection_id=$1`,
      [connId],
    );
    assert.equal(cred?.access_token_encrypted, "enc_orphan_token");
  });
});
