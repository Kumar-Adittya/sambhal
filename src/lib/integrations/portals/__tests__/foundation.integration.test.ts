import assert from "node:assert/strict";
import { describe, it, before } from "node:test";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { ensurePortalIntegrations } from "@/lib/seed";
import {
  connectPortal,
  disconnectPortal,
  ensurePortalRowsForAccount,
  listPortalIntegrations,
} from "../service";
import { PORTAL_CODES } from "../types";

describe("Phase 1 — database foundation + tenant isolation", () => {
  before(async () => {
    await ensureSeeded();
    await ensurePortalIntegrations();
  });

  it("creates additive portal tables used by the foundation", async () => {
    const tables = await sql<{ tablename: string }>(
      `select tablename from pg_tables
       where schemaname = 'public'
         and tablename in (
           'portal_accounts','portal_integrations','portal_listings',
           'portal_sync_logs','portal_webhook_events','portal_audit_logs'
         )
       order by tablename`,
    );
    assert.deepEqual(
      tables.map((t) => t.tablename),
      [
        "portal_accounts",
        "portal_audit_logs",
        "portal_integrations",
        "portal_listings",
        "portal_sync_logs",
        "portal_webhook_events",
      ],
    );
  });

  it("seeds five portal rows per demo dealer (account_id scoped)", async () => {
    for (const slug of ["aura-estates", "nestfind", "sharma-properties"]) {
      const account = await sqlOne<{ id: string }>(
        `select id from accounts where slug = $1`,
        [slug],
      );
      assert.ok(account?.id, `missing ${slug}`);
      await ensurePortalRowsForAccount(account.id);
      const portals = await listPortalIntegrations(account.id);
      assert.equal(portals.length, 5);
      assert.deepEqual(
        portals.map((p) => p.code).sort(),
        [...PORTAL_CODES].sort(),
      );
      for (const portal of portals) {
        assert.equal(portal.account.mode, "demo");
        assert.ok(
          portal.account.connection_status === "demo_mode" ||
            portal.account.connection_status === "not_connected" ||
            portal.account.connection_status === "pending_approval" ||
            portal.account.connection_status === "awaiting_credentials" ||
            portal.account.connection_status === "connected" ||
            portal.account.connection_status === "error",
        );
      }
    }
  });

  it("keeps Aura Estates portal rows isolated from NestFind", async () => {
    const aura = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    const nest = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'nestfind'`,
    );
    assert.ok(aura && nest);

    await connectPortal({
      accountId: aura.id,
      portalCode: "99acres",
      mode: "demo",
    });

    const auraRow = await sqlOne<{ id: string; account_id: string }>(
      `select id, account_id from portal_accounts
       where account_id = $1 and portal_code = '99acres'`,
      [aura.id],
    );
    const leaked = await sqlOne(
      `select id from portal_accounts where account_id = $1 and id = $2`,
      [nest.id, auraRow!.id],
    );
    assert.equal(leaked, null);

    const nestIntegrations = await listPortalIntegrations(nest.id);
    assert.ok(nestIntegrations.every((p) => p.account.id !== auraRow!.id));
  });

  it("stores live credentials encrypted and never enables fake Connected publish", async () => {
    const aura = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    assert.ok(aura);

    const result = await connectPortal({
      accountId: aura.id,
      portalCode: "housing",
      mode: "live",
      credentials: {
        api_key: "housing-partner-secret",
        email: "meera@auraestates.in",
      },
    });
    assert.equal(result.status, "pending_approval");
    assert.equal(result.canPublish, false);

    const row = await sqlOne<{
      credentials_encrypted: string | null;
      credentials_hint: string | null;
      can_publish: boolean;
      connection_status: string;
    }>(
      `select credentials_encrypted, credentials_hint, can_publish, connection_status
       from portal_accounts where account_id = $1 and portal_code = 'housing'`,
      [aura.id],
    );
    assert.ok(row?.credentials_encrypted?.startsWith("v1:"));
    assert.ok(!row?.credentials_encrypted?.includes("housing-partner-secret"));
    assert.equal(row?.can_publish, false);
    assert.equal(row?.connection_status, "pending_approval");

    await disconnectPortal({ accountId: aura.id, portalCode: "housing" });
    const after = await sqlOne<{
      credentials_encrypted: string | null;
      connection_status: string;
    }>(
      `select credentials_encrypted, connection_status
       from portal_accounts where account_id = $1 and portal_code = 'housing'`,
      [aura.id],
    );
    assert.equal(after?.credentials_encrypted, null);
    assert.equal(after?.connection_status, "not_connected");
  });

  it("writes audit/sync logs for connect actions under account_id", async () => {
    const aura = await sqlOne<{ id: string }>(
      `select id from accounts where slug = 'aura-estates'`,
    );
    assert.ok(aura);
    await connectPortal({
      accountId: aura.id,
      portalCode: "magicbricks",
      mode: "demo",
    });

    const sync = await sqlOne(
      `select id from portal_sync_logs
       where account_id = $1 and portal_code = 'magicbricks' and action = 'connect'
       order by created_at desc limit 1`,
      [aura.id],
    );
    const audit = await sqlOne(
      `select id from portal_audit_logs
       where account_id = $1 and action = 'portal.connect'
       order by created_at desc limit 1`,
      [aura.id],
    );
    assert.ok(sync);
    assert.ok(audit);
  });
});
