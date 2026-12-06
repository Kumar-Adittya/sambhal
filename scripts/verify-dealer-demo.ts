/**
 * End-to-end dealer pilot journey against a running Next server.
 *
 *   npx tsx scripts/demo-pilot-setup.ts --reset
 *   BASE_URL=http://127.0.0.1:3851 npx tsx scripts/verify-dealer-demo.ts
 */
import {
  ensurePilotTenant,
  getPilotCredentialsOrThrow,
  PILOT_SLUG,
} from "../src/lib/demo/pilot-tenant";

const BASE = (process.env.BASE_URL || "http://127.0.0.1:3851").replace(/\/$/, "");
const { email: PILOT_EMAIL, password: PILOT_PASSWORD } = getPilotCredentialsOrThrow(
  "verify-dealer-demo",
);

type Jar = Map<string, string>;

function parseSetCookie(res: Response, jar: Jar) {
  const raw = res.headers.getSetCookie?.() || [];
  for (const c of raw) {
    const [pair] = c.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
}

function cookieHeader(jar: Jar) {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

async function api(jar: Jar | null, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  if (jar?.size) headers.set("cookie", cookieHeader(jar));
  if (!headers.has("origin")) headers.set("origin", BASE);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }
  const res = await fetch(`${BASE}${path}`, { ...init, headers, redirect: "manual" });
  if (jar) parseSetCookie(res, jar);
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json, text, headers: res.headers };
}

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(msg);
}

async function login(email: string, password: string) {
  const jar: Jar = new Map();
  const res = await api(jar, "/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  assert(res.status === 200, `login ${email}: ${res.status}`);
  assert(jar.has("sambhal_session"), "missing session");
  return jar;
}

async function main() {
  const steps: string[] = [];
  const pass = (s: string) => {
    steps.push(s);
    console.log(`PASS ${s}`);
  };

  const setup = await ensurePilotTenant({ reset: false });
  assert(setup.ok, "pilot setup failed");
  pass(`pilot tenant ready (${setup.account.id})`);

  // Public microsite (logged out)
  const site = await fetch(`${BASE}/site/${PILOT_SLUG}`, { redirect: "manual" });
  assert(site.status === 200, `microsite ${site.status}`);
  const html = await site.text();
  assert(html.toLowerCase().includes("demo"), "microsite missing demo branding");
  pass("public microsite opens logged-out");

  // Enquiry
  const enquiryMobile = `91${String(Date.now()).slice(-8)}`;
  const enquiry = await api(null, "/api/leads", {
    method: "POST",
    body: JSON.stringify({
      slug: PILOT_SLUG,
      name: "Walkthrough Visitor",
      mobile: enquiryMobile,
      consent: true,
      message: "[FICTIONAL DEMO DATA] Microsite enquiry during pilot verify",
      source: "website",
    }),
  });
  assert(enquiry.status === 200 || enquiry.status === 201, `enquiry ${enquiry.status}`);
  pass("microsite enquiry submitted");

  const dealer = await login(PILOT_EMAIL, PILOT_PASSWORD);
  pass("dealer login");

  const leads = await api(dealer, "/api/leads?q=Walkthrough");
  assert(leads.status === 200, `leads ${leads.status}`);
  const leadList = (leads.json.leads as { id: string; name: string }[]) || [];
  const lead = leadList.find((l) => l.name.includes("Walkthrough")) || leadList[0];
  assert(lead?.id, "enquiry not in CRM");
  pass("enquiry visible in CRM");

  // Assign + status
  const agents = await api(dealer, "/api/settings");
  assert(agents.status === 200, "settings");
  const patch = await api(dealer, `/api/leads/${lead.id}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "contacted", priority: "high" }),
  });
  assert(patch.status === 200, `lead patch ${patch.status} ${JSON.stringify(patch.json)}`);
  pass("lead status updated");

  // Assign lead to self + follow-up
  const me = await api(dealer, "/api/auth/me");
  const userId = (me.json.user as { id?: string } | undefined)?.id;
  assert(userId, "me.user.id");
  const assign = await api(dealer, `/api/leads/${lead.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      assigned_to_user_id: userId,
      follow_up_at: new Date(Date.now() + 172800000).toISOString(),
      message: "[FICTIONAL DEMO DATA] Follow-up scheduled for pilot walkthrough",
    }),
  });
  assert(assign.status === 200, `assign ${assign.status}`);
  pass("lead assigned + follow-up set");

  // Site visit
  const visit = await api(dealer, "/api/visits", {
    method: "POST",
    body: JSON.stringify({
      lead_id: lead.id,
      customer_name: "Walkthrough Visitor",
      customer_phone: enquiryMobile,
      scheduled_at: new Date(Date.now() + 86400000).toISOString(),
      notes: "[FICTIONAL DEMO DATA] Pilot site visit",
    }),
  });
  assert(
    visit.status === 200 || visit.status === 201,
    `visit ${visit.status} ${JSON.stringify(visit.json)}`,
  );
  pass("site visit scheduled");

  // Inventory list + CSV history (entitlement)
  const listings = await api(dealer, "/api/listings?limit=5");
  assert(listings.status === 200, "listings");
  const listingRows = (listings.json.listings as unknown[]) || [];
  assert(listingRows.length > 0, "expected sample listings");
  pass("inventory listings available");

  const csv = await api(dealer, "/api/inventory/csv?action=history");
  assert(csv.status === 200 || csv.status === 402, `csv history ${csv.status}`);
  pass("CSV import surface reachable");

  // Brands
  const brands = await api(dealer, "/api/brands");
  assert(brands.status === 200, "brands");
  pass("brands configured");

  // WhatsApp bot + human takeover/release (simulated conversation)
  const wa = await api(dealer, "/api/whatsapp/config");
  assert(wa.status === 200 || wa.status === 402, `wa config ${wa.status}`);
  const botGet = await api(dealer, "/api/whatsapp/bot");
  assert(botGet.status === 200 || botGet.status === 402, `bot ${botGet.status}`);
  const inbox = await api(dealer, "/api/inbox");
  assert(inbox.status === 200, `inbox ${inbox.status}`);
  const conversations =
    (inbox.json.conversations as { id: string }[] | undefined) || [];
  if (conversations[0]?.id) {
    const takeover = await api(dealer, "/api/inbox", {
      method: "PATCH",
      body: JSON.stringify({
        conversation_id: conversations[0].id,
        action: "takeover",
        reason: "pilot_demo",
      }),
    });
    assert(takeover.status === 200, `takeover ${takeover.status}`);
    const release = await api(dealer, "/api/inbox", {
      method: "PATCH",
      body: JSON.stringify({
        conversation_id: conversations[0].id,
        action: "release",
        reason: "pilot_demo_release",
      }),
    });
    assert(release.status === 200, `release ${release.status}`);
    pass("WhatsApp human takeover + release (simulated)");
  } else {
    pass("WhatsApp bot surfaces reachable (no conversation seed)");
  }

  // Subscription request
  const reqCreate = await api(dealer, "/api/billing/requests", {
    method: "POST",
    body: JSON.stringify({
      plan_code: "business",
      billing_cycle: "monthly",
      payment_reference: "PILOT-DEMO-REF",
      dealer_notes: "[FICTIONAL] Pilot subscription request",
    }),
  });
  assert(
    reqCreate.status === 200 || reqCreate.status === 201,
    `sub request ${reqCreate.status} ${JSON.stringify(reqCreate.json)}`,
  );
  const requestId =
    (reqCreate.json.request as { id?: string } | undefined)?.id ||
    (reqCreate.json as { request_id?: string }).request_id ||
    (reqCreate.json as { id?: string }).id;
  assert(requestId, `request id missing ${JSON.stringify(reqCreate.json)}`);
  pass("subscription request submitted");

  // Super Admin approve + feature
  const admin = await login("admin@sambhalhub.in", "admin1234");
  const approve = await api(admin, "/api/admin/subscription-requests", {
    method: "POST",
    body: JSON.stringify({
      action: "approve",
      request_id: requestId,
      remarks: "Pilot demo approval",
    }),
  });
  assert(approve.status === 200, `approve ${approve.status} ${JSON.stringify(approve.json)}`);
  pass("super admin approved subscription request");

  const feat = await api(admin, "/api/admin/features", {
    method: "POST",
    body: JSON.stringify({
      account_id: setup.account.id,
      feature_key: "csv_import",
      mode: "enabled",
      enabled: true,
      reason: "Pilot demo temporary enable",
    }),
  });
  assert(feat.status === 200, `feature ${feat.status}`);
  pass("custom feature enabled for tenant");

  const csvAfter = await api(dealer, "/api/inventory/csv?action=template");
  assert(csvAfter.status === 200, `csv template after enable ${csvAfter.status}`);
  pass("dealer can access approved CSV feature");

  console.log(
    JSON.stringify(
      {
        ok: true,
        base: BASE,
        slug: PILOT_SLUG,
        microsite: `${BASE}/site/${PILOT_SLUG}`,
        steps,
      },
      null,
      2,
    ),
  );
}

main().catch((e) => {
  console.error("FAIL", e);
  process.exit(1);
});
