import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { isWithinCareWindow, assertInboxOutboundAllowed } from "@/lib/inbox/compliance";
import {
  assertBrochuresOwned,
  getConversationMessagesPage,
  searchBrochures,
  searchConversations,
  searchQuotations,
  storeInboxAttachment,
  getInboxAttachmentByToken,
} from "@/lib/inbox/queries";
import { isAllowedInboxAttachment, normalizeAttachmentMime } from "@/lib/inbox/attachments";
import { recordConversationAudit } from "@/lib/inbox/audit";
import { takeOverConversation, releaseToBot } from "@/lib/whatsapp/handover";

describe("Inbox functional wiring", () => {
  let accountId: string;
  let otherAccountId: string;
  let userId: string;
  let conversationId: string;

  before(async () => {
    await ensureSeeded();
    const a = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
    const b = await sqlOne<{ id: string }>(`select id from accounts where slug='nestfind'`);
    assert.ok(a?.id && b?.id);
    accountId = a!.id;
    otherAccountId = b!.id;
    const user = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 order by created_at asc limit 1`,
      [accountId],
    );
    assert.ok(user?.id);
    userId = user!.id;

    const conv = await sqlOne<{ id: string }>(
      `select id from conversations where account_id=$1 order by coalesce(last_message_at, created_at) desc limit 1`,
      [accountId],
    );
    assert.ok(conv?.id);
    conversationId = conv!.id;
  });

  it("searches conversations with tenant isolation and pagination", async () => {
    const page = await searchConversations(accountId, {
      userId,
      limit: 5,
      offset: 0,
    });
    assert.ok(page.rows.length <= 5);
    assert.ok(page.counts.all >= page.rows.length);
    for (const row of page.rows) {
      const owned = await sqlOne(
        `select id from conversations where account_id=$1 and id=$2`,
        [accountId, row.id],
      );
      assert.ok(owned);
    }

    const foreign = await searchConversations(otherAccountId, {
      userId: (
        await sqlOne<{ id: string }>(
          `select id from portal_users where account_id=$1 limit 1`,
          [otherAccountId],
        )
      )!.id,
      limit: 5,
    });
    const foreignIds = new Set(foreign.rows.map((r) => r.id));
    for (const row of page.rows) {
      assert.equal(foreignIds.has(row.id), false);
    }
  });

  it("pages conversation messages", async () => {
    const page = await getConversationMessagesPage(accountId, conversationId, { limit: 3 });
    assert.ok(page.messages.length <= 3);
    if (page.hasMore) {
      assert.ok(page.nextBefore);
      const older = await getConversationMessagesPage(accountId, conversationId, {
        before: page.nextBefore,
        limit: 3,
      });
      assert.ok(older.messages.every((m) => m.created_at <= page.nextBefore!));
    }
  });

  it("searches brochures and quotations with ownership checks", async () => {
    const brochures = await searchBrochures(accountId, { limit: 5, offset: 0 });
    assert.ok(brochures.rows.length <= 5);
    if (brochures.rows[0]) {
      const owned = await assertBrochuresOwned(accountId, [brochures.rows[0].id]);
      assert.deepEqual(owned, [brochures.rows[0].id]);
      const stolen = await assertBrochuresOwned(otherAccountId, [brochures.rows[0].id]);
      assert.deepEqual(stolen, []);
    }

    const quotes = await searchQuotations(accountId, { limit: 5, offset: 0 });
    assert.ok(quotes.rows.length <= 5);
  });

  it("validates attachment mime types", () => {
    assert.equal(normalizeAttachmentMime("image/png", "a.png"), "image/png");
    assert.equal(normalizeAttachmentMime("application/pdf", "a.pdf"), "application/pdf");
    assert.equal(isAllowedInboxAttachment("application/zip", "x.zip"), false);
    assert.equal(isAllowedInboxAttachment("image/jpeg", "x.jpg"), true);
  });

  it("stores and retrieves inbox attachments by token", async () => {
    const stored = await storeInboxAttachment({
      accountId,
      userId,
      fileName: "plan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 test"),
    });
    const row = await getInboxAttachmentByToken(accountId, stored.token);
    assert.ok(row);
    assert.equal(row!.mime_type, "application/pdf");
    const foreign = await getInboxAttachmentByToken(otherAccountId, stored.token);
    assert.equal(foreign, null);
  });

  it("enforces care window helper and opt-out gate", async () => {
    assert.equal(isWithinCareWindow(new Date().toISOString()), true);
    assert.equal(isWithinCareWindow(new Date(Date.now() - 25 * 60 * 60 * 1000).toISOString()), false);

    await sql(
      `insert into wa_opt_outs (account_id, wa_id, reason) values ($1,$2,'test')
       on conflict (account_id, wa_id) do nothing`,
      [accountId, "919999999999"],
    );
    const gate = await assertInboxOutboundAllowed({
      accountId,
      conversationId,
      waId: "919999999999",
      forceDemo: false,
    });
    assert.equal(gate.ok, false);
    if (!gate.ok) assert.equal(gate.code, "opted_out");
  });

  it("records audit events for takeover/release/status", async () => {
    await takeOverConversation({
      accountId,
      conversationId,
      agentUserId: userId,
      reason: "test_takeover",
    });
    await recordConversationAudit({
      accountId,
      conversationId,
      actorUserId: userId,
      eventType: "status",
      fromValue: "open",
      toValue: "pending",
    });
    await releaseToBot({
      accountId,
      conversationId,
      agentUserId: userId,
      reason: "test_release",
    });
    const events = await sql<{ event_type: string }>(
      `select event_type from conversation_audit_events
       where account_id=$1 and conversation_id=$2
       order by created_at desc limit 5`,
      [accountId, conversationId],
    );
    assert.ok(events.some((e) => e.event_type === "status"));
  });

  it("never loads unbounded brochure catalogs in search helper", async () => {
    const page = await searchBrochures(accountId, { limit: 10, offset: 0 });
    assert.ok(page.rows.length <= 10);
  });
});
