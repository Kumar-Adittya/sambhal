import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildFollowUpQueue,
  humanDuration,
  istWhen,
  summarizeQueue,
  type QueueCallback,
  type QueueLead,
  type QueueVisit,
} from "../followup-queue";

// 2026-12-09 15:00 IST
const NOW = new Date("2026-12-09T09:30:00Z");
const h = (hours: number) => new Date(NOW.getTime() + hours * 3_600_000).toISOString();

function lead(over: Partial<QueueLead> = {}): QueueLead {
  return {
    id: "lead-1",
    name: "Ravi Kumar",
    mobile: "910000012345",
    whatsapp_number: null,
    status: "contacted",
    source: "99acres",
    intent: "buy",
    interested_type: "apartment",
    preferred_location: "Sector 65",
    budget_min: 17_000_000,
    budget_max: 19_000_000,
    follow_up_at: null,
    created_at: h(-72),
    assigned_to_user_id: "agent-1",
    agent_name: "Simran Kaur",
    listing_id: "listing-1",
    listing_title: "3BHK, Vanya Heights",
    property_code: "ACR-201",
    listing_locality: "Sector 65",
    project_name: null,
    last_contact_at: h(-2),
    last_contact_after_capture_at: h(-2),
    reminder_set_at: null,
    ...over,
  };
}

function callback(over: Partial<QueueCallback> = {}): QueueCallback {
  return {
    id: "cb-1",
    lead_id: "lead-1",
    customer_name: "Ravi Kumar",
    phone: "910000012345",
    preferred_at: h(-2),
    query: "Call after 6",
    created_at: h(-24),
    ...over,
  };
}

function visit(over: Partial<QueueVisit> = {}): QueueVisit {
  return {
    id: "visit-1",
    lead_id: "lead-1",
    customer_name: "Ravi Kumar",
    customer_phone: "910000012345",
    scheduled_at: h(20),
    listing_id: "listing-1",
    listing_title: "3BHK, Vanya Heights",
    property_code: "ACR-201",
    listing_locality: "Sector 65",
    agent_id: "agent-1",
    agent_name: "Simran Kaur",
    ...over,
  };
}

describe("Smart follow-ups queue", () => {
  it("shows a lead once even when a callback, reminder and visit all point at it", () => {
    const items = buildFollowUpQueue({
      leads: [lead({ follow_up_at: h(-3), last_contact_at: h(-30), last_contact_after_capture_at: h(-30) })],
      callbacks: [callback()],
      visits: [visit()],
      now: NOW,
    });
    assert.equal(items.length, 1);
    const it0 = items[0];
    assert.equal(it0.group, "now");
    assert.equal(it0.primary.kind, "callback");
    assert.equal(it0.primary.reason, "Callback overdue by 2 hours");
    // The overdue reminder is settled by the same call, so it's folded in.
    assert.deepEqual(it0.covers.map((t) => t.kind), ["follow_up", "awaiting_reply"]);
    // The visit needs its own action, so it's listed under the lead.
    assert.deepEqual(it0.also.map((t) => t.kind), ["visit_confirm"]);
    assert.equal(it0.property?.code, "ACR-201");
    assert.equal(it0.agent_name, "Simran Kaur");
  });

  it("groups by urgency: overdue → now, later today → today, next days → upcoming", () => {
    const items = buildFollowUpQueue({
      leads: [
        lead({ id: "a", follow_up_at: h(-1) }),
        lead({ id: "b", follow_up_at: h(2) }),
        lead({ id: "c", follow_up_at: h(30) }),
        lead({ id: "d", follow_up_at: h(24 * 10) }),
      ],
      callbacks: [],
      visits: [],
      now: NOW,
    });
    const g = Object.fromEntries(items.map((i) => [i.lead_id, i.group]));
    assert.deepEqual(g, { a: "now", b: "today", c: "upcoming" });
    assert.match(items.find((i) => i.lead_id === "b")!.primary.reason, /Follow-up due today 5:00 PM/);
  });

  it("treats a reminder as done once contact is logged after it was set", () => {
    const items = buildFollowUpQueue({
      leads: [
        lead({
          follow_up_at: h(-5),
          reminder_set_at: h(-48),
          last_contact_at: h(-1),
          last_contact_after_capture_at: h(-1),
        }),
      ],
      callbacks: [],
      visits: [],
      now: NOW,
    });
    assert.equal(items.length, 0);
  });

  it("new enquiries count as contacted only after a real contact, not the capture note", () => {
    const fresh = lead({
      id: "n",
      status: "new",
      created_at: h(-3),
      last_contact_at: h(-3),
      last_contact_after_capture_at: null,
    });
    const reached = lead({
      id: "r",
      status: "new",
      created_at: h(-3),
      last_contact_at: h(-1),
      last_contact_after_capture_at: h(-1),
    });
    const items = buildFollowUpQueue({ leads: [fresh, reached], callbacks: [], visits: [], now: NOW });
    assert.deepEqual(items.map((i) => i.lead_id), ["n"]);
    assert.equal(items[0].primary.reason, "New enquiry, not contacted for 3 hours");
  });

  it("a future reminder stops 'gone quiet' nagging for warm leads", () => {
    const quiet = lead({ id: "q", status: "interested", last_contact_at: h(-50) });
    const planned = lead({ id: "p", status: "interested", last_contact_at: h(-50), follow_up_at: h(24 * 7) });
    const items = buildFollowUpQueue({ leads: [quiet, planned], callbacks: [], visits: [], now: NOW });
    assert.deepEqual(items.map((i) => i.lead_id), ["q"]);
    assert.equal(items[0].primary.reason, "Interested, no contact for 2 days");
  });

  it("a visit whose time passed asks for the result; callbacks without a lead still show", () => {
    const items = buildFollowUpQueue({
      leads: [lead({ last_contact_at: h(-1) })],
      callbacks: [callback({ id: "cb-x", lead_id: null, customer_name: "Walk-in", preferred_at: h(1) })],
      visits: [visit({ scheduled_at: h(-4) })],
      now: NOW,
    });
    const byKey = Object.fromEntries(items.map((i) => [i.key, i]));
    assert.equal(byKey["lead:lead-1"].primary.kind, "visit_result");
    assert.equal(byKey["callback:cb-x"].group, "today");
    const s = summarizeQueue(items);
    assert.equal(s.now + s.today + s.upcoming, items.length);
  });

  it("formats times in India time", () => {
    assert.equal(istWhen(new Date("2026-12-09T12:00:00Z"), NOW), "today 5:30 PM");
    assert.equal(istWhen(new Date("2026-12-10T05:30:00Z"), NOW), "tomorrow 11:00 AM");
    assert.equal(humanDuration(125 * 60_000), "2 hours");
  });
});
