/**
 * Generate four client/ops PDF packs for Sambhal.
 * Output: doc/*.pdf (+ markdown mirrors under doc/)
 *
 * Run: npx tsx scripts/generate-client-pdfs.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { jsPDF } from "jspdf";

type Status = "LIVE" | "PARTIAL" | "PENDING" | "EXTERNAL";

type Feature = {
  name: string;
  status: Status;
  summary: string;
  howItWorks: string;
  entitlement?: string;
  pendingNotes?: string;
};

const TODAY = "1 December 2026";
const VERSION = "Sambhal Property Dealer OS — Document Pack v1.0";
const OUT_PDF = join(process.cwd(), "doc");
const OUT_MD = join(process.cwd(), "doc");

const FEATURES: Feature[] = [
  {
    name: "Multi-tenant dealer accounts",
    status: "LIVE",
    summary: "Each dealer has an isolated account_id for data, users, and billing.",
    howItWorks:
      "Registration or Super Admin provisioning creates an account. All CRM, inventory, WhatsApp, and ads data is scoped to that tenant. Cross-tenant access is blocked server-side.",
  },
  {
    name: "Dealer portal dashboard",
    status: "LIVE",
    summary: "Authenticated workspace for day-to-day dealer operations.",
    howItWorks:
      "Dealers sign in at /login and use /portal modules (leads, inventory, WhatsApp, ads, billing). Super Admin can switch tenants.",
  },
  {
    name: "Public microsite",
    status: "LIVE",
    summary: "Brandable property website at /site/[slug] for enquiries.",
    howItWorks:
      "Dealers configure templates, contact details, and featured listings. Visitors submit enquiries that create CRM leads with source attribution. Custom domain DNS/TLS automation remains pending.",
    pendingNotes: "Custom domain automation and full white-label DNS not production-complete.",
  },
  {
    name: "Multi-brand & projects",
    status: "LIVE",
    summary: "Tenant → Brands → Projects → Properties hierarchy.",
    howItWorks:
      "Enabled via multi_brand entitlement. Dealers manage multiple brands/projects under one account without mixing inventory incorrectly.",
    entitlement: "multi_brand",
  },
  {
    name: "Property inventory CRM",
    status: "LIVE",
    summary: "Create, edit, and manage sale/rent listings.",
    howItWorks:
      "Listings store price, availability, location, media, and project links. Inventory is the source of truth for bot answers — prices are never invented.",
    entitlement: "inventory",
  },
  {
    name: "CSV inventory import/export",
    status: "LIVE",
    summary: "Bulk upload with preview and confirm.",
    howItWorks:
      "Dealer uploads CSV, reviews preview rows, then confirms. Server enforces csv_import entitlement and listing limits.",
    entitlement: "csv_import",
  },
  {
    name: "Lead CRM pipeline",
    status: "LIVE",
    summary: "Operational lead statuses without hot/warm scoring.",
    howItWorks:
      "Leads capture name, phone, email, source, consent, and timeline activities. Statuses follow operational CRM workflow. Lead scoring / intent probability is explicitly out of V1 scope.",
    entitlement: "lead_crm",
  },
  {
    name: "Smart follow-ups",
    status: "LIVE",
    summary: "Prioritised follow-up recommendations for the dealer desk.",
    howItWorks:
      "Recommendations use CRM state and activity signals (e.g. P55/P15 style priority bands in UI) to suggest who to call next. Not a buyer-intent ML score.",
  },
  {
    name: "Site visits & callbacks",
    status: "LIVE",
    summary: "Schedule visits and manage callback requests.",
    howItWorks:
      "Visit outcomes and callbacks are logged against leads. Double-booking safeguards apply where implemented.",
  },
  {
    name: "Quotations, brochures, comparisons, QR",
    status: "LIVE",
    summary: "Sales collateral and sharing tools.",
    howItWorks:
      "Dealers generate quotations, brochures, comparison links, and QR posters tied to listings/microsite URLs for offline-to-online capture.",
  },
  {
    name: "WhatsApp Cloud API setup",
    status: "PARTIAL",
    summary: "Secure WA Business connection for inbox and messaging.",
    howItWorks:
      "Dealer (with whatsapp_inbox entitlement) enters Phone Number ID, WABA, and token. Credentials are encrypted server-side. Connection is Connected only after a successful Graph test. Demo mode stays simulated.",
    entitlement: "whatsapp_inbox",
    pendingNotes:
      "Requires Meta WhatsApp Business app, webhook URL, and App Review for production messaging outside test numbers.",
  },
  {
    name: "WhatsApp inbox & human takeover",
    status: "LIVE",
    summary: "Unified conversation inbox with BOT_ACTIVE / HUMAN_TAKEOVER.",
    howItWorks:
      "Messages land in /portal/inbox. Agents can take over from the bot and release back. Opt-out and consent checks apply before sends.",
    entitlement: "whatsapp_inbox",
  },
  {
    name: "WhatsApp property bot",
    status: "PARTIAL",
    summary: "Automated replies from real inventory.",
    howItWorks:
      "Bot answers from listings/projects. Optional OpenAI if configured; otherwise heuristic replies. Never invents prices.",
    entitlement: "whatsapp_bot",
    pendingNotes: "Production quality depends on WA live connection and optional LLM key.",
  },
  {
    name: "WhatsApp campaigns",
    status: "PARTIAL",
    summary: "Templated outreach campaigns to lead lists.",
    howItWorks:
      "Dealers select audience and templates under whatsapp_campaigns entitlement. Demo sends are marked simulated.",
    entitlement: "whatsapp_campaigns",
  },
  {
    name: "Automations engine",
    status: "LIVE",
    summary: "Rule-based follow-up jobs with DB-backed queue.",
    howItWorks:
      "Automation rules enqueue jobs processed with SKIP LOCKED, retries, and reclaim. Gated by automations entitlement.",
    entitlement: "automations",
  },
  {
    name: "Agent routing",
    status: "LIVE",
    summary: "Route enquiries to available agents or queue.",
    howItWorks:
      "Availability-aware routing assigns leads; when no agent is free, work is queued.",
    entitlement: "multi_agent (related limits)",
  },
  {
    name: "Portal integrations (99acres, Housing, Magicbricks, Justdial, NoBroker)",
    status: "PARTIAL",
    summary: "Listing distribution and lead ingest adapters.",
    howItWorks:
      "Gated by portal_integrations. Demo mode uses simulated adapters and never claims live publication. Production onboarding wizard documents blockers.",
    entitlement: "portal_integrations",
    pendingNotes:
      "Most portals remain placeholder until official APIs and live verification succeed.",
  },
  {
    name: "Meta Ads — OAuth & account connection (Phase 9E)",
    status: "PARTIAL",
    summary: "Secure Facebook/Instagram business connection for dealers.",
    howItWorks:
      "Connect Meta OAuth, encrypt tokens, discover Pages/Ad Accounts/IG/lead forms, subscribe leadgen webhooks, health states, disconnect/reconnect. Tokens never reach the browser.",
    entitlement: "ad_manager",
    pendingNotes: "Needs META_APP_ID/SECRET, redirect URI, App Review for Advanced Access.",
  },
  {
    name: "Meta Ads — campaign management (Phase 9F)",
    status: "PARTIAL",
    summary: "Create/manage Facebook & Instagram ad campaigns from Sambhal.",
    howItWorks:
      "ODAX campaigns, ad sets with HOUSING Special Ad Category validation, creatives, publish review with confirm_publish + idempotency, pause/resume, insights sync. Demo campaigns never spend. Meta bills the dealer Ad Account directly.",
    entitlement: "ad_manager / meta_ads_publish / meta_ads_insights",
    pendingNotes:
      "Live E2E on paid Ad Accounts, Meta Ad Preview API, and full carousel publish still pending. App Review required.",
  },
  {
    name: "Meta Lead Ads → CRM attribution",
    status: "LIVE",
    summary: "Webhook leads land in CRM with campaign/ad identifiers.",
    howItWorks:
      "Signature verification (when secret set), page→tenant resolution, dedupe by lead id, consent recording, campaign/ad set/ad attribution fields.",
    entitlement: "ad_manager (for connection); ingest preserves CRM rules",
  },
  {
    name: "Manual cash subscription & entitlements",
    status: "LIVE",
    summary: "Dealer requests plan; Super Admin verifies payment and enables features.",
    howItWorks:
      "Dealer submits request from Billing. Admin records UPI/Bank/Cash payment, approves plan, and can override features (WhatsApp, Ads, Portals, limits). Requests never auto-activate features.",
  },
  {
    name: "Super Admin console",
    status: "LIVE",
    summary: "Platform ops for dealers, subscriptions, entitlements.",
    howItWorks:
      "/admin for dealers overview; /admin/subscriptions for approvals; /admin/entitlements for feature matrix; billing console for payments.",
  },
  {
    name: "Security baseline (auth, CSRF, rate limits, encryption)",
    status: "PARTIAL",
    summary: "Production-oriented hardening for portal and APIs.",
    howItWorks:
      "Session cookies, API 401/403 JSON, CSRF Origin checks, in-memory rate limits, encrypted WA/Meta/portal credentials, audit logs.",
    pendingNotes:
      "Distributed rate limiting, Postgres RLS, WAF, APM, and hosted backups require production configuration.",
  },
  {
    name: "DPDP privacy & consent",
    status: "PARTIAL",
    summary: "Consent ledger and privacy operational helpers.",
    howItWorks:
      "Consent records on lead capture channels; DSAR/retention playbooks documented. Legal/DPO organisational steps remain external.",
    pendingNotes: "Counsel sign-off and org processes required for full compliance claim.",
  },
  {
    name: "Razorpay online billing",
    status: "PARTIAL",
    summary: "Optional online checkout path alongside cash subscriptions.",
    howItWorks:
      "Checkout/verify/webhook flows exist for card/UPI online payments where configured.",
    pendingNotes: "Cash/manual path is the primary Phase 9 subscription model for many dealers.",
  },
  {
    name: "EdTech / Fitness / Events verticals",
    status: "PENDING",
    summary: "Explicitly out of Property V1 scope.",
    howItWorks: "Not built. Property-dealer vertical is the sole V1 focus.",
    pendingNotes: "Deferred product packaging.",
  },
  {
    name: "Lead scoring / buyer-intent ML",
    status: "PENDING",
    summary: "Out of V1 scope by product decision.",
    howItWorks: "Not written to CRM UI. Historical score columns unused.",
    pendingNotes: "Future phase only if product revisits.",
  },
  {
    name: "Custom microsite domains",
    status: "PENDING",
    summary: "Automatic DNS/TLS for dealer custom domains.",
    howItWorks: "Not production-complete; dealers use /site/[slug] today.",
    pendingNotes: "Planned for later production hardening.",
  },
  {
    name: "Full Meta Ad Preview API & carousel publish",
    status: "PENDING",
    summary: "Richer creative preview and carousel ads.",
    howItWorks: "Local HTML preview exists; Meta-generated preview and full carousel path incomplete.",
    pendingNotes: "Tracked under Ads Release follow-ups.",
  },
  {
    name: "Production portal API adapters (live listing publish)",
    status: "PENDING",
    summary: "Real 99acres/Housing/etc. publish after official API access.",
    howItWorks: "Capability matrix marks portals as placeholder until live verification.",
    pendingNotes: "Requires partner API credentials and per-portal certification.",
  },
];

function statusLabel(s: Status) {
  return s;
}

class DocWriter {
  doc: jsPDF;
  y = 20;
  page = 1;
  title: string;
  subtitle: string;
  margins = { left: 18, right: 18, top: 18, bottom: 18 };
  pageWidth: number;
  pageHeight: number;
  contentWidth: number;
  toc: { title: string; page: number }[] = [];

  constructor(title: string, subtitle: string) {
    this.doc = new jsPDF({ unit: "mm", format: "a4" });
    this.title = title;
    this.subtitle = subtitle;
    this.pageWidth = this.doc.internal.pageSize.getWidth();
    this.pageHeight = this.doc.internal.pageSize.getHeight();
    this.contentWidth = this.pageWidth - this.margins.left - this.margins.right;
  }

  footer() {
    this.doc.setFontSize(8);
    this.doc.setTextColor(120);
    this.doc.text(
      `${VERSION}  |  ${TODAY}  |  Page ${this.page}`,
      this.margins.left,
      this.pageHeight - 10,
    );
    this.doc.setTextColor(0);
  }

  newPage() {
    this.footer();
    this.doc.addPage();
    this.page += 1;
    this.y = this.margins.top + 4;
  }

  ensure(space = 16) {
    if (this.y + space > this.pageHeight - this.margins.bottom - 8) this.newPage();
  }

  cover() {
    this.doc.setFillColor(15, 40, 60);
    this.doc.rect(0, 0, this.pageWidth, 70, "F");
    this.doc.setTextColor(255);
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(22);
    this.doc.text("SAMBHAL", this.margins.left, 28);
    this.doc.setFontSize(14);
    this.doc.text("Property Dealer Operating System", this.margins.left, 38);
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(11);
    this.doc.text(this.title, this.margins.left, 52);
    this.doc.setTextColor(0);
    this.y = 85;
    this.doc.setFontSize(11);
    wrap(this, this.subtitle, 11);
    this.y += 6;
    this.doc.setFontSize(10);
    this.kv("Document version", VERSION);
    this.kv("Date", TODAY);
    this.kv("Audience", this.title);
    this.y += 4;
    noteBox(
      this,
      "Status legend: LIVE = available in product; PARTIAL = implemented but needs config/App Review/partner APIs; PENDING = planned / not built; EXTERNAL = depends on Meta/legal/ops outside code.",
    );
    this.newPage();
  }

  h1(text: string) {
    this.ensure(20);
    this.toc.push({ title: text, page: this.page });
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(14);
    this.doc.text(text, this.margins.left, this.y);
    this.y += 8;
    this.doc.setFont("helvetica", "normal");
  }

  h2(text: string) {
    this.ensure(16);
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(12);
    this.doc.text(text, this.margins.left, this.y);
    this.y += 6;
    this.doc.setFont("helvetica", "normal");
  }

  p(text: string, size = 10) {
    this.doc.setFontSize(size);
    wrap(this, text, size);
    this.y += 2;
  }

  kv(k: string, v: string) {
    this.ensure(8);
    this.doc.setFontSize(10);
    this.doc.setFont("helvetica", "bold");
    this.doc.text(`${k}:`, this.margins.left, this.y);
    this.doc.setFont("helvetica", "normal");
    const lines = this.doc.splitTextToSize(v, this.contentWidth - 45);
    this.doc.text(lines, this.margins.left + 42, this.y);
    this.y += Math.max(6, lines.length * 5);
  }

  bullet(text: string) {
    this.ensure(10);
    const lines = this.doc.splitTextToSize(`•  ${text}`, this.contentWidth);
    this.doc.setFontSize(10);
    this.doc.text(lines, this.margins.left, this.y);
    this.y += lines.length * 5 + 1;
  }

  featureBlock(f: Feature, mode: "full" | "business" | "tech" | "golive") {
    this.ensure(28);
    this.doc.setFont("helvetica", "bold");
    this.doc.setFontSize(11);
    this.doc.text(`${f.name}  [${statusLabel(f.status)}]`, this.margins.left, this.y);
    this.y += 6;
    this.doc.setFont("helvetica", "normal");
    this.doc.setFontSize(10);
    if (mode === "business") {
      wrap(this, f.summary, 10);
      wrap(this, `How dealers use it: ${f.howItWorks}`, 10);
      if (f.entitlement) wrap(this, `Requires plan feature: ${f.entitlement}`, 10);
      if (f.pendingNotes) wrap(this, `Coming soon / dependency: ${f.pendingNotes}`, 10);
    } else if (mode === "tech") {
      wrap(this, f.summary, 10);
      wrap(this, f.howItWorks, 10);
      if (f.entitlement) wrap(this, `Entitlement key: ${f.entitlement}`, 10);
      if (f.pendingNotes) wrap(this, `Gap: ${f.pendingNotes}`, 10);
    } else if (mode === "golive") {
      wrap(this, `${f.summary} Status=${f.status}.`, 10);
      if (f.pendingNotes) wrap(this, `Go-live action: ${f.pendingNotes}`, 10);
      else if (f.status === "LIVE")
        wrap(this, "Go-live action: include in UAT checklist; no blocker.", 10);
      else wrap(this, `Go-live action: complete PARTIAL/PENDING work before claiming production.`, 10);
      if (f.entitlement) wrap(this, `Enable via Super Admin entitlements: ${f.entitlement}`, 10);
    } else {
      wrap(this, f.summary, 10);
      wrap(this, `Functioning: ${f.howItWorks}`, 10);
      if (f.entitlement) wrap(this, `Subscription gate: ${f.entitlement}`, 10);
      if (f.pendingNotes) wrap(this, `Pending / planned: ${f.pendingNotes}`, 10);
    }
    this.y += 4;
  }

  finish() {
    this.footer();
    return this.doc;
  }
}

function wrap(w: DocWriter, text: string, size: number) {
  w.doc.setFontSize(size);
  const lines = w.doc.splitTextToSize(text, w.contentWidth);
  for (const line of lines) {
    w.ensure(6);
    w.doc.text(line, w.margins.left, w.y);
    w.y += 5;
  }
}

function noteBox(w: DocWriter, text: string) {
  w.ensure(28);
  const lines = w.doc.splitTextToSize(text, w.contentWidth - 8);
  const h = lines.length * 5 + 8;
  w.doc.setDrawColor(180);
  w.doc.setFillColor(245, 247, 250);
  w.doc.roundedRect(w.margins.left, w.y - 4, w.contentWidth, h, 2, 2, "FD");
  w.doc.setFontSize(9);
  w.doc.text(lines, w.margins.left + 4, w.y + 2);
  w.y += h + 4;
}

function drawArchitecture(w: DocWriter) {
  w.h2("System context diagram");
  w.p(
    "High-level runtime: Browser clients hit Next.js App Router. Dealer portal and public microsites share Postgres data with account_id isolation. Server-only integrations call Meta Graph (WhatsApp + Ads), optional Razorpay, and portal adapters. Background work uses database-backed job queues (no Redis required).",
  );
  w.ensure(80);
  const x = w.margins.left;
  let y = w.y;
  const box = (label: string, bx: number, by: number, bw: number, bh: number) => {
    w.doc.setDrawColor(30);
    w.doc.setFillColor(235, 242, 248);
    w.doc.roundedRect(bx, by, bw, bh, 2, 2, "FD");
    w.doc.setFontSize(8);
    const lines = w.doc.splitTextToSize(label, bw - 4);
    w.doc.text(lines, bx + 2, by + 5);
  };
  box("Marketing site\n/  /pricing  /register", x, y, 55, 16);
  box("Dealer portal\n/portal/*", x + 60, y, 55, 16);
  box("Public microsite\n/site/[slug]", x + 120, y, 55, 16);
  y += 22;
  box("Next.js App Router + API routes\nAuth · CSRF · Rate limits · Entitlements", x, y, 175, 16);
  y += 22;
  box("Postgres / PGlite\naccount_id isolation\njobs · CRM · inventory", x, y, 55, 20);
  box("Meta Graph\nWhatsApp Cloud API\nMarketing API / OAuth", x + 60, y, 55, 20);
  box("Billing & ops\nManual cash subs\nRazorpay (optional)", x + 120, y, 55, 20);
  w.y = y + 28;
  w.p(
    "Integration jobs: portal_publish_jobs, portal_webhook_jobs, automation_jobs, meta_insights_sync_jobs — processed with SKIP LOCKED and stale reclaim.",
  );
}

function buildAppGuide(): { pdf: jsPDF; md: string } {
  const w = new DocWriter(
    "1. Application Feature Guide",
    "Complete explanation of every Sambhal feature — what it does, how it functions, subscription gates, and planned/pending work.",
  );
  w.cover();
  w.h1("1. Product overview");
  w.p(
    "Sambhal is a multi-tenant SaaS operating system for Indian property dealers. It combines inventory CRM, lead management, WhatsApp engagement, Meta advertising foundations, portal distribution, microsites, and Super Admin billing/entitlements. V1 is property-only (EdTech/Fitness/Events are out of scope).",
  );
  w.h1("2. Feature catalogue (all statuses)");
  for (const f of FEATURES) w.featureBlock(f, "full");
  w.h1("3. Typical dealer journey");
  w.bullet("Register or receive Super Admin provisioning → login.");
  w.bullet("Complete onboarding; publish microsite; add brands/projects/listings.");
  w.bullet("Capture leads from microsite, WhatsApp, Meta Lead Ads, or portals.");
  w.bullet("Follow up via Smart follow-ups, visits, quotations, WhatsApp inbox.");
  w.bullet("If entitled: connect WhatsApp and/or Meta Ads; run campaigns.");
  w.bullet("Request plan upgrade via Billing; Admin verifies cash payment and enables features.");
  w.h1("4. Explicit non-claims");
  w.bullet("Demo never equals live Meta/WhatsApp/portal publication.");
  w.bullet("Sambhal does not collect Meta advertising budgets — Meta bills the dealer Ad Account.");
  w.bullet("No lead-scoring product in V1.");
  const md = toMarkdown("Application Feature Guide", FEATURES, "full");
  return { pdf: w.finish(), md };
}

function buildArchitecture(): { pdf: jsPDF; md: string } {
  const w = new DocWriter(
    "2. Technical Architecture & Feature Design",
    "Detailed technical architecture, stack, data isolation, integrations, and feature-level design including pending work.",
  );
  w.cover();
  w.h1("1. Stack");
  w.bullet("Next.js App Router, React 19, TypeScript, Tailwind, shadcn/ui.");
  w.bullet("Postgres (production) / PGlite (local demo) via SQL migrations.");
  w.bullet("Prisma generate for tooling; primary schema in migrations/*.sql.");
  w.bullet("Meta Graph API v21.0 default for WhatsApp and Marketing API.");
  w.h1("2. Architecture diagram");
  drawArchitecture(w);
  w.h1("3. Tenancy & security");
  w.bullet("Every business table carries account_id; APIs resolve tenant from session.");
  w.bullet("Secrets encrypted at rest (PORTAL_CREDENTIALS_KEY) for WA/Meta/portal credentials.");
  w.bullet("CSRF Origin/Referer checks; webhook signature verification where supported.");
  w.bullet("In-memory rate limits; distributed Redis/WAF documented as production config.");
  w.bullet("Postgres RLS assessed but not enabled — app-level isolation is the current guarantee.");
  w.h1("4. Feature technical notes");
  for (const f of FEATURES) w.featureBlock(f, "tech");
  w.h1("5. Key API surfaces");
  w.bullet("/api/ads/oauth/*, /api/ads/campaigns, /api/ads/creatives, /api/ads/insights, /api/webhooks/meta/leads");
  w.bullet("/api/whatsapp/config, /api/whatsapp/bot, /api/webhooks/whatsapp, /api/inbox");
  w.bullet("/api/portal/*, /api/webhooks/portals/[portal]");
  w.bullet("/api/billing/requests, /api/admin/subscription-requests, /api/admin/features");
  w.h1("6. Pending technical backlog");
  for (const f of FEATURES.filter((x) => x.status === "PENDING" || x.status === "PARTIAL")) {
    w.bullet(`${f.name}: ${f.pendingNotes || f.summary}`);
  }
  const md = toMarkdown("Technical Architecture", FEATURES, "tech");
  return { pdf: w.finish(), md };
}

function buildBusiness(): { pdf: jsPDF; md: string } {
  const w = new DocWriter(
    "3. Business Feature Guide for Dealers",
    "Client-facing explanation of Sambhal capabilities for property dealers — benefits, plan gates, and roadmap items — without internal implementation jargon.",
  );
  w.cover();
  w.h1("1. Why Sambhal");
  w.p(
    "Sambhal helps property dealers run inventory, enquiries, WhatsApp conversations, follow-ups, microsites, and advertising connections from one login. You pay Meta/WhatsApp providers directly for ads and messaging; Sambhal is the operating layer with plan-based modules.",
  );
  w.h1("2. Plans & add-on style modules");
  w.bullet("Starter: core CRM, inventory, microsite.");
  w.bullet("Growth: WhatsApp inbox/bot/campaigns, automations, Ads manager, multi-brand, CSV.");
  w.bullet("Business/Enterprise: portal integrations, higher limits, advanced reports.");
  w.bullet("Cash subscription: request upgrade → pay UPI/Bank/Cash → Super Admin verifies → features unlock.");
  w.h1("3. Features for dealers");
  for (const f of FEATURES.filter((x) => x.status !== "PENDING" || Boolean(x.pendingNotes))) {
    w.featureBlock(f, "business");
  }
  w.h1("4. Roadmap items dealers should know");
  w.bullet("Live portal listing publish after partner APIs are certified.");
  w.bullet("Custom domain for microsites.");
  w.bullet("Richer Meta creative preview and carousel ads.");
  w.bullet("EdTech/Fitness verticals are not part of this product.");
  w.h1("5. Demo honesty");
  w.p(
    "Demo tenants use sample data. Demo WhatsApp/Meta/portal actions are simulated and do not spend advertising budget or send live portal publications.",
  );
  const md = toMarkdown("Business Feature Guide", FEATURES, "business");
  return { pdf: w.finish(), md };
}

function buildGoLive(): { pdf: jsPDF; md: string } {
  const w = new DocWriter(
    "4. Implementation & Go-Live Plan",
    "Implementation status, production prerequisites, UAT checklist, pending development backlog, and recommended go-live sequence.",
  );
  w.cover();
  w.h1("1. Go-live principles");
  w.bullet("Do not claim LIVE Meta/WhatsApp/portal success without credentials and successful tests.");
  w.bullet("Enable dealer modules only after cash/manual subscription approval.");
  w.bullet("Keep demo and production tenants separated.");
  w.h1("2. Feature readiness matrix");
  for (const f of FEATURES) w.featureBlock(f, "golive");
  w.h1("3. Company production prerequisites");
  w.bullet("Postgres with backups; PORTAL_CREDENTIALS_KEY; APP_ORIGIN / public URL.");
  w.bullet("Meta App: META_APP_ID, META_APP_SECRET, OAuth redirect, lead webhook verify token, App Review.");
  w.bullet("WhatsApp Cloud API app + webhook endpoint.");
  w.bullet("Optional Razorpay keys if online billing is offered.");
  w.bullet("Monitoring/uptime, WAF/rate-limit strategy, incident contacts.");
  w.bullet("DPDP organisational process (DPO/counsel) alongside product consent ledger.");
  w.h1("4. Recommended rollout phases");
  w.bullet("Phase A — Core CRM + microsite + billing entitlements for pilot dealers.");
  w.bullet("Phase B — WhatsApp live for entitled dealers (test numbers → production).");
  w.bullet("Phase C — Meta OAuth + Lead Ads webhooks; then controlled Ads publish with PAUSED default.");
  w.bullet("Phase D — Portal integrations as each partner API is certified.");
  w.bullet("Phase E — Hardening: distributed rate limits, monitoring drains, custom domains.");
  w.h1("5. UAT checklist (minimum)");
  w.bullet("Dealer login, entitlement lock for Ads/WA/Portals when plan lacks feature.");
  w.bullet("Create listing, microsite enquiry → CRM lead.");
  w.bullet("WhatsApp demo + live test connection.");
  w.bullet("Meta Connect (sandbox roles) + demo campaign (no spend) + lead ingest dedupe.");
  w.bullet("Subscription request → Admin cash verify → approve → feature unlock.");
  w.bullet("Cross-tenant isolation smoke test.");
  w.h1("6. Pending development backlog (must appear in planning)");
  for (const f of FEATURES.filter((x) => x.status === "PENDING")) {
    w.bullet(`${f.name} — ${f.pendingNotes || f.summary}`);
  }
  w.h1("7. PARTIAL items that block full production claims");
  for (const f of FEATURES.filter((x) => x.status === "PARTIAL")) {
    w.bullet(`${f.name} — ${f.pendingNotes || "Complete external configuration and E2E verification."}`);
  }
  const md = toMarkdown("Implementation & Go-Live", FEATURES, "golive");
  return { pdf: w.finish(), md };
}

function toMarkdown(title: string, features: Feature[], mode: string) {
  const lines = [
    `# ${title}`,
    "",
    `_${VERSION} — ${TODAY}_`,
    "",
    "| Feature | Status | Entitlement | Notes |",
    "|---|---|---|---|",
  ];
  for (const f of features) {
    lines.push(
      `| ${f.name} | ${f.status} | ${f.entitlement || "—"} | ${(f.pendingNotes || f.summary).replace(/\|/g, "/")} |`,
    );
  }
  lines.push("", "## Details", "");
  for (const f of features) {
    lines.push(`### ${f.name} (${f.status})`);
    lines.push(f.summary);
    lines.push("");
    lines.push(f.howItWorks);
    if (f.entitlement) lines.push(`Entitlement: ${f.entitlement}`);
    if (f.pendingNotes) lines.push(`Pending: ${f.pendingNotes}`);
    lines.push("");
  }
  lines.push(`<!-- mode=${mode} -->`);
  return lines.join("\n");
}

function savePdf(doc: jsPDF, filename: string) {
  const arrayBuffer = doc.output("arraybuffer") as ArrayBuffer;
  writeFileSync(join(OUT_PDF, filename), Buffer.from(arrayBuffer));
}

function main() {
  mkdirSync(OUT_PDF, { recursive: true });
  mkdirSync(OUT_MD, { recursive: true });

  const app = buildAppGuide();
  const arch = buildArchitecture();
  const biz = buildBusiness();
  const go = buildGoLive();

  savePdf(app.pdf, "01-sambhal-application-feature-guide.pdf");
  savePdf(arch.pdf, "02-sambhal-technical-architecture.pdf");
  savePdf(biz.pdf, "03-sambhal-business-features-for-dealers.pdf");
  savePdf(go.pdf, "04-sambhal-implementation-and-golive.pdf");

  writeFileSync(join(OUT_MD, "01-application-feature-guide.md"), app.md);
  writeFileSync(join(OUT_MD, "02-technical-architecture.md"), arch.md);
  writeFileSync(join(OUT_MD, "03-business-features-for-dealers.md"), biz.md);
  writeFileSync(join(OUT_MD, "04-implementation-and-golive.md"), go.md);

  writeFileSync(
    join(OUT_PDF, "README.md"),
    `# Sambhal document pack (\`doc/\`)

Generated ${TODAY}.

## PDFs

1. \`01-sambhal-application-feature-guide.pdf\` — Whole application features & functioning
2. \`02-sambhal-technical-architecture.pdf\` — Technical architecture + detailed feature design
3. \`03-sambhal-business-features-for-dealers.pdf\` — Client/dealer-facing business features
4. \`04-sambhal-implementation-and-golive.pdf\` — Implementation status & go-live plan

## Markdown mirrors

- \`01-application-feature-guide.md\`
- \`02-technical-architecture.md\`
- \`03-business-features-for-dealers.md\`
- \`04-implementation-and-golive.md\`

Regenerate: \`npm run docs:pdf\`
`,
  );

  console.log("Wrote PDFs and markdown mirrors to doc/");
}

main();
