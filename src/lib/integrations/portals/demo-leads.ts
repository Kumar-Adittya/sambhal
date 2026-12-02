import { sql, sqlOne } from "@/lib/db";
import { ingestPortalLead } from "./lead-ingest";
import type { PortalCode } from "./types";

/**
 * Realistic DEMO sample enquiries for all five portals (idempotent).
 * Caller must already have completed DB migrate/seed (do not call from inside ensureSeeded
 * without skipping ingest's ensureSeeded — ingestPortalLead awaits ensureSeeded).
 */
export async function ensurePortalDemoLeads(accountSlug = "aura-estates") {
  const account = await sqlOne<{ id: string }>(
    `select id from accounts where slug=$1`,
    [accountSlug],
  );
  if (!account) return { seeded: 0 };

  const samples: Array<{
    portalCode: PortalCode;
    channel: "webhook" | "email" | "api";
    payload: Record<string, unknown>;
  }> = [
    {
      portalCode: "99acres",
      channel: "webhook",
      payload: {
        enquiryId: "DEMO-99A-1001",
        name: "Rahul Kumar",
        mobile: "+910000050001",
        email: "rahul.demo@example.com",
        locality: "Worli",
        budget: 185000000,
        propertyId: "DEMO-EXT-99",
        message: "Interested in sea-facing 4BHK",
        intent: "buy",
        _demo: true,
      },
    },
    {
      portalCode: "housing",
      channel: "webhook",
      payload: {
        lead_id: "DEMO-HSG-2001",
        lead_name: "Priya Nair",
        phone_number: "0000050002",
        email: "priya.demo@example.com",
        locality: "Bandra",
        budget: 90000000,
        requirement: "3BHK near schools",
        _demo: true,
      },
    },
    {
      portalCode: "magicbricks",
      channel: "webhook",
      payload: {
        mbLeadId: "DEMO-MB-3001",
        userName: "Vikram Singh",
        userMobile: "0000050003",
        userEmail: "vikram.demo@example.com",
        city: "Mumbai",
        budget: 50000000,
        comments: "Looking for investment flat",
        _demo: true,
      },
    },
    {
      portalCode: "justdial",
      channel: "email",
      payload: {
        jd_lead_id: "DEMO-JD-4001",
        cname: "Sneha Joshi",
        mobile: "0000050004",
        area: "Powai",
        enquiry: "Need callback for 2BHK rent",
        _demo: true,
      },
    },
    {
      portalCode: "nobroker",
      channel: "api",
      payload: {
        nbLeadId: "DEMO-NB-5001",
        customerName: "Aman Verma",
        customerPhone: "0000050005",
        customerEmail: "aman.demo@example.com",
        locality: "Lower Parel",
        message: "Office lease enquiry",
        _demo: true,
      },
    },
  ];

  const sampleId = (payload: Record<string, unknown>) =>
    String(
      payload.enquiryId ||
        payload.lead_id ||
        payload.mbLeadId ||
        payload.jd_lead_id ||
        payload.nbLeadId,
    );

  // One lookup for all samples instead of one query per portal.
  const existing = await sql<{ source: string; external_lead_id: string }>(
    `select source, external_lead_id from leads
     where account_id=$1 and external_lead_id = any($2::text[])`,
    [account.id, samples.map((sample) => sampleId(sample.payload))],
  );
  const have = new Set(existing.map((r) => `${r.source}:${r.external_lead_id}`));

  let seeded = 0;
  for (const sample of samples) {
    if (have.has(`${sample.portalCode}:${sampleId(sample.payload)}`)) continue;

    const result = await ingestPortalLead({
      portalCode: sample.portalCode,
      accountIdHint: account.id,
      channel: sample.channel,
      payload: sample.payload,
      demoLabel: true,
    });
    if (result.ok && !result.duplicate) seeded += 1;
  }

  // Only log when something was actually seeded, so page loads don't write a row each time.
  if (seeded === 0) return { seeded };

  await sql(
    `insert into portal_audit_logs (account_id, action, entity_type, entity_id, detail)
     values ($1,'portal.demo_leads.seed','lead',null,$2::jsonb)`,
    [account.id, JSON.stringify({ seeded, account_slug: accountSlug })],
  );

  return { seeded };
}
