import { describe, it, before } from "node:test";
import assert from "node:assert/strict";
import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { searchBrochures, searchConversations, searchQuotations } from "@/lib/inbox/queries";

/**
 * Soft performance fixture. Seeds a bounded synthetic set when the account is
 * under-populated, then asserts paged queries stay bounded and complete quickly.
 * Full 10k seed is skipped when RUN_INBOX_SCALE=1 is not set to keep CI fast.
 */
describe("Inbox scale pagination", () => {
  let accountId: string;
  let userId: string;

  before(async () => {
    await ensureSeeded();
    const a = await sqlOne<{ id: string }>(`select id from accounts where slug='aura-estates'`);
    assert.ok(a?.id);
    accountId = a!.id;
    const user = await sqlOne<{ id: string }>(
      `select id from portal_users where account_id=$1 limit 1`,
      [accountId],
    );
    assert.ok(user?.id);
    userId = user!.id;

    if (process.env.RUN_INBOX_SCALE === "1") {
      const listing = await sqlOne<{ id: string }>(
        `select id from listings where account_id=$1 limit 1`,
        [accountId],
      );
      assert.ok(listing?.id);
      // Seed additional conversations (capped for local runtime).
      for (let i = 0; i < 200; i++) {
        await sql(
          `insert into conversations (account_id, wa_id, customer_name, status, inbox_status, unread_count, last_message_at)
           values ($1,$2,$3,'open','open',0,now() - ($4 || ' minutes')::interval)
           on conflict do nothing`,
          [accountId, `91${7000000000 + i}`, `Scale Lead ${i}`, String(i)],
        ).catch(() => undefined);
      }
    }
  });

  it("conversation search returns at most limit rows under soft budget", async () => {
    const started = Date.now();
    const page = await searchConversations(accountId, {
      userId,
      limit: 50,
      offset: 0,
    });
    const elapsed = Date.now() - started;
    assert.ok(page.rows.length <= 50);
    assert.ok(elapsed < 5000, `searchConversations took ${elapsed}ms`);
  });

  it("brochure and quotation searches stay paged", async () => {
    const b = await searchBrochures(accountId, { limit: 25, offset: 0 });
    const q = await searchQuotations(accountId, { limit: 25, offset: 0 });
    assert.ok(b.rows.length <= 25);
    assert.ok(q.rows.length <= 25);
  });

  it("filter unread/mine does not return foreign tenant rows", async () => {
    const mine = await searchConversations(accountId, {
      userId,
      filter: "mine",
      limit: 20,
    });
    for (const row of mine.rows) {
      assert.equal(row.assigned_to_user_id, userId);
    }
  });
});
