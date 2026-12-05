import { ensureSeeded, sql, sqlOne } from "@/lib/db";

const DEMO_THREAD_NAMES = [
  "Rohit Malhotra",
  "Sana Iqbal",
  "Neha Gupta",
  "Karan Mehta",
  "Priya Nair",
  "Aarav Shah",
  "Diya Kapoor",
  "Vikram Rao",
  "Ananya Joshi",
  "Ishaan Verma",
] as const;

const EXTRA_QUICK_REPLIES = [
  {
    title: "Share brochure",
    body: "Sharing the property brochure link — open it to see photos, floor plans, and pricing.",
  },
  {
    title: "Offer visit",
    body: "I can schedule a site visit tomorrow between 4–7 pm. Which slot works for you?",
  },
  {
    title: "Share quotation",
    body: "Here is the quotation summary for this property. Reply if you want adjustments or a formal PDF.",
  },
  {
    title: "Budget qualify",
    body: "Thanks for reaching out. What budget and BHK are you looking at, and preferred locality?",
  },
  {
    title: "Payment plan",
    body: "Typical payment is 30% on booking and balance on possession. I can send a tailored plan if helpful.",
  },
  {
    title: "Follow-up tomorrow",
    body: "Shall I follow up tomorrow with 2–3 matching options in your budget?",
  },
] as const;

/**
 * Ensure the dealer inbox has demo threads + quick replies for local/demo tenants.
 * Idempotent: only tops up when conversation count is below 10.
 */
export async function ensureInboxDemoData(accountId: string) {
  await ensureSeeded();

  const count = await sqlOne<{ c: number }>(
    `select count(*)::int as c from conversations where account_id=$1`,
    [accountId],
  );
  let have = count?.c ?? 0;

  if (have < 10) {
    const listing = await sqlOne<{ id: string; locality: string | null }>(
      `select id, locality from listings
       where account_id=$1 and active=true
       order by featured desc, created_at desc
       limit 1`,
      [accountId],
    );
    const locality = listing?.locality || "your preferred area";

    for (let i = 0; i < DEMO_THREAD_NAMES.length && have < 10; i++) {
      const name = DEMO_THREAD_NAMES[i];
      const waId = `91000003${String(100 + i).padStart(4, "0")}`;
      const existing = await sqlOne<{ id: string }>(
        `select id from conversations where account_id=$1 and wa_id=$2`,
        [accountId, waId],
      );
      if (existing) continue;

      const hoursAgo = i * 3 + 1;
      const unread = i % 3 === 0 ? 2 : i % 2 === 0 ? 1 : 0;
      const status = i % 4 === 0 ? "human" : "bot";
      const inserted = await sqlOne<{ id: string }>(
        `insert into conversations
          (account_id, wa_id, customer_name, status, inbox_status, unread_count,
           property_context_id, last_message_at, follow_up_required)
         values ($1,$2,$3,$4,'open',$5,$6, now() - ($7 || ' hours')::interval, $8)
         returning id`,
        [
          accountId,
          waId,
          name,
          status,
          unread,
          listing?.id ?? null,
          String(hoursAgo),
          i % 5 === 0,
        ],
      );
      if (!inserted?.id) continue;
      await seedThreadMessages(accountId, inserted.id, name, locality, i);
      have += 1;
    }
  }

  for (const reply of EXTRA_QUICK_REPLIES) {
    const exists = await sqlOne<{ id: string }>(
      `select id from quick_replies where account_id=$1 and title=$2 limit 1`,
      [accountId, reply.title],
    );
    if (exists) continue;
    await sql(`insert into quick_replies (account_id, title, body) values ($1,$2,$3)`, [
      accountId,
      reply.title,
      reply.body,
    ]);
  }
}

async function seedThreadMessages(
  accountId: string,
  conversationId: string,
  name: string,
  locality: string,
  index: number,
) {
  const first = name.split(" ")[0] || name;
  const msgs =
    index % 2 === 0
      ? [
          ["inbound", `Hi, do you have options near ${locality}?`],
          ["outbound", `Hi ${first}, yes — I can share matching listings.`],
          ["inbound", "Please share brochure and a quotation if available."],
        ]
      : [
          ["inbound", "Interested in a site visit this weekend."],
          ["outbound", "Sure — Saturday afternoon or Sunday morning?"],
        ];
  for (const [direction, body] of msgs) {
    await sql(
      `insert into conversation_messages
        (conversation_id, account_id, direction, body, is_automated, delivery_status)
       values ($1,$2,$3,$4,$5,$6)`,
      [
        conversationId,
        accountId,
        direction,
        body,
        direction === "outbound",
        direction === "outbound" ? "demo_simulated" : "pending",
      ],
    );
  }
}
