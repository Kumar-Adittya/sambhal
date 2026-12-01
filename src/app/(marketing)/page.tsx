import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { PlanDrawing } from "@/components/marketing/plan-drawing";
import { SiteHeader, Wordmark } from "@/components/marketing/site-header";
import { TourVideoButton } from "@/components/marketing/tour-video";
import {
  CONTACT_EMAIL,
  DEMO_BOOKING_URL,
  DEMO_MICROSITES,
  PRODUCT_TOUR,
  SITE_URL,
} from "@/components/marketing/site-config";

const TITLE = "Sambhal: listings, enquiries and site visits for property dealers";
const DESCRIPTION =
  "Sambhal helps property dealers and agents in India keep listings, buyer enquiries, callbacks and site visits in one place, and share properties through a branded microsite.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Sambhal",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_IN",
    images: [
      {
        url: "/marketing/og.png",
        width: 1200,
        height: 630,
        alt: "Sambhal dealer dashboard showing new leads, follow-ups and upcoming site visits",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
    images: ["/marketing/og.png"],
  },
};

/* ---------------------------------------------------------------- content */

const VALUES = [
  {
    title: "Keep listings and projects organised",
    body: "Every flat, villa, plot and office with its price, status and project, in one inventory.",
  },
  {
    title: "See new enquiries and who needs a call",
    body: "Fresh leads arrive with their source, and the ones nobody has called back stay on top.",
  },
  {
    title: "Coordinate callbacks, visits and handoffs",
    body: "Book a site visit, note how it went, and pass the buyer to the right agent.",
  },
  {
    title: "Share properties that look ready",
    body: "Send a microsite link, brochure, quotation or comparison while the buyer is still interested.",
  },
];

const STEPS = [
  {
    n: "01",
    title: "Organise your inventory",
    body: "Add listings one at a time or import a CSV after checking a preview. Each listing keeps its price, availability, location and photos. Group them under brands and projects, so a Bandra resale never gets mixed up with a new launch in Pune.",
    points: ["Sale and rent listings", "CSV import with preview, and export", "Brands and projects on Growth and above"],
    image: { src: "/marketing/properties.webp", alt: "Inventory screen listing five properties in Mumbai with code, location, price in rupees and availability status" },
  },
  {
    n: "02",
    title: "Track every enquiry",
    body: "Enquiries from your microsite, QR posters, WhatsApp, Meta lead forms and property portals land in one list, each with its source. Open a lead to see its requirement, stage, agent and a timeline of everything that has happened.",
    points: ["Stages from New to Converted", "Source and agent on every lead", "Search by name, mobile or locality"],
    image: { src: "/marketing/leads.webp", alt: "Leads screen showing enquiries grouped by portal and agent, with stage, source and assigned agent for each buyer" },
  },
  {
    n: "03",
    title: "Take the next action",
    body: "Smart follow-ups puts today's callbacks and uncontacted enquiries at the top, in order of priority. The order comes from activity in your own CRM, not from a guess about buyer intent. Book the visit, log the outcome and move on.",
    points: ["Callbacks with a preferred time", "Site visit calendar with outcomes", "Agent assignment and queueing"],
    image: { src: "/marketing/follow-ups.webp", alt: "Smart follow-ups screen with today's callback and a list of uncontacted enquiries, each with a priority band" },
  },
  {
    n: "04",
    title: "Share a property",
    body: "Publish a microsite with your name, colours and listings, in one of three templates. Send buyers a link, a brochure, a quotation or a side-by-side comparison. Enquiries from any of them come back to your lead list.",
    points: ["Branded microsite on every plan", "Quotations, brochures and comparisons", "QR posters for boards and visiting cards"],
    image: { src: "/marketing/microsite-editor.webp", alt: "Microsite editor with template choices, brand colours and a live preview of the dealer's public site" },
  },
];

const USE_CASES = [
  {
    title: "Solo agents",
    lead: "You are the sales team, the back office and often the driver too.",
    body: "Keep your listings, callbacks and visit times in one place instead of a notebook and three chat apps. Your microsite carries your name and number, so buyers know who they are dealing with.",
    points: ["Your own microsite and QR posters", "A daily list of who to call", "Quotations and visit booking on Growth"],
  },
  {
    title: "Small dealer teams",
    lead: "A few people, one pool of buyers.",
    body: "Assign each enquiry to an agent, see who has followed up, and stop two people calling the same buyer. When nobody is free, new work waits in a queue instead of getting lost.",
    points: ["Agent assignment and routing on Growth", "One timeline per buyer", "Visit outcomes everyone can see"],
  },
  {
    title: "Agencies with several brands or projects",
    lead: "Different projects, different buyers, one account.",
    body: "Keep each brand and project separate, with its own inventory and lead attribution, while you still see the whole business from one login.",
    points: ["Brands, projects and properties", "Lead source by project", "Reports across the business"],
  },
];

const FEATURE_GROUPS = [
  {
    title: "Leads, follow-ups and visits",
    body: "A lead pipeline with operational stages, callbacks with a preferred time, and a site visit calendar where you mark each visit completed, no-show or cancelled.",
    image: { src: "/marketing/visits.webp", alt: "Site visits screen with a December calendar and a visit booked for 8:30 am at a Juhu villa" },
  },
  {
    title: "Selling material",
    body: "Quotations with templates, shareable brochures, two to four property comparisons, and QR posters for flyers, boards and visiting cards that open the right page.",
    image: { src: "/marketing/qr.webp", alt: "QR codes screen listing property, microsite and visiting card codes with their scans and enquiries" },
  },
  {
    title: "WhatsApp inbox",
    body: "Every WhatsApp conversation in one inbox, with labels and status. An agent can take over from automated replies and hand back. Needs your WhatsApp Business number connected.",
    image: { src: "/marketing/inbox.webp", alt: "WhatsApp inbox showing a buyer asking for a 3BHK near Bandra and a reply offering two matching listings" },
  },
  {
    title: "Reports",
    body: "An overall report for leads, visits, quotations and QR scans, plus custom reports you can extract as CSV or Excel.",
    image: { src: "/marketing/reports.webp", alt: "Reports screen with conversion rate, total leads, visits, QR scans and other counts" },
  },
];

type Status = "available" | "setup" | "progress";
const STATUS_LABEL: Record<Status, string> = {
  available: "Available",
  setup: "Requires setup",
  progress: "In progress",
};

const INTEGRATIONS: { name: string; status: Status; body: string; plan: string }[] = [
  {
    name: "Microsite and QR enquiries",
    status: "available",
    body: "Enquiries from your Sambhal microsite and QR posters become leads with their source attached. No outside account needed.",
    plan: "All plans",
  },
  {
    name: "WhatsApp inbox and human takeover",
    status: "setup",
    body: "Connect your WhatsApp Business number through Meta's Cloud API. Conversations land in the Sambhal inbox, and an agent can take over from automated replies at any point. Production messaging needs a Meta WhatsApp Business app and Meta's approval.",
    plan: "Growth and above",
  },
  {
    name: "WhatsApp property replies",
    status: "setup",
    body: "Automated answers drawn from your own listings and projects. Prices always come from your inventory, never invented. Works once your WhatsApp number is connected.",
    plan: "Growth and above",
  },
  {
    name: "WhatsApp campaigns",
    status: "setup",
    body: "Send approved message templates to a chosen list of leads. Opt-outs and consent are checked before anything is sent.",
    plan: "Growth and above",
  },
  {
    name: "Meta lead forms into your CRM",
    status: "setup",
    body: "Leads from Facebook and Instagram lead forms arrive in Sambhal with the campaign and ad they came from. Needs your Meta business account connected.",
    plan: "Growth and above",
  },
  {
    name: "Meta ad campaigns from Sambhal",
    status: "progress",
    body: "Create and manage Facebook and Instagram campaigns with India's housing ad rules applied. Live use on paid ad accounts is still being completed and needs Meta's app review. Meta bills your own ad account directly.",
    plan: "Growth and above",
  },
  {
    name: "Property portals: 99acres, Housing.com, Magicbricks, Justdial, NoBroker",
    status: "progress",
    body: "Listing distribution and lead import are built, but live publishing to each portal waits on their official partner APIs and verification.",
    plan: "Business and above",
  },
];

const TRUST_POINTS = [
  {
    title: "Your data stays in your account",
    body: "Each agency has its own account. Listings, leads and conversations are scoped to it, and access across accounts is blocked on the server.",
  },
  {
    title: "Connection keys are encrypted",
    body: "WhatsApp, Meta and portal credentials are encrypted on the server and never sent to the browser.",
  },
  {
    title: "Buyer consent is recorded",
    body: "When a buyer sends an enquiry through your microsite or a lead form, their consent is recorded with it. Opt-outs are checked before WhatsApp messages go out.",
  },
  {
    title: "Nothing unlocks on its own",
    body: "Paid features switch on only after a payment is verified. A plan request by itself changes nothing.",
  },
];

const PLANS = [
  {
    name: "Starter",
    for: "One dealer desk getting organised",
    items: ["Lead CRM and smart follow-ups", "Property inventory", "Branded microsite", "QR codes"],
  },
  {
    name: "Growth",
    for: "Teams working WhatsApp and Meta leads",
    items: [
      "Everything in Starter",
      "Site visits, quotations and lead assignment",
      "WhatsApp inbox, replies and campaigns",
      "Automations for follow-ups",
      "Ads manager and Meta lead forms",
      "Multiple brands, CSV import and all three microsite templates",
    ],
  },
  {
    name: "Business",
    for: "Larger teams and agencies",
    items: ["Everything in Growth", "Property portal integrations", "Higher listing and agent limits", "Advanced reports"],
  },
  {
    name: "Enterprise",
    for: "Custom limits and integrations",
    items: ["Limits set for your team", "Custom integrations", "Priority support"],
  },
];

/* ------------------------------------------------------------- components */

function ProductShot({
  src,
  alt,
  priority = false,
  sizes,
  width = 1600,
  height = 1131,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  sizes: string;
  width?: number;
  height?: number;
}) {
  return (
    <figure className="mk-frame">
      <div className="mk-frame-bar" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>
      <Image src={src} alt={alt} width={width} height={height} sizes={sizes} priority={priority} className="block h-auto w-full" />
    </figure>
  );
}

function StatusPill({ status }: { status: Status }) {
  return <span className={`mk-status mk-status-${status}`}>{STATUS_LABEL[status]}</span>;
}

function Check() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" className="mt-[0.3rem] shrink-0 text-[var(--primary)]">
      <path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function SectionIntro({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[680px]">
      <p className="mk-eyebrow">{eyebrow}</p>
      <h2 className="mk-h2 mt-3">{title}</h2>
      {children && <div className="mt-4 text-[1.06rem] text-[var(--mk-soft)]">{children}</div>}
    </div>
  );
}

/* ------------------------------------------------------------------- page */

export default function HomePage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Sambhal",
    url: SITE_URL,
    email: CONTACT_EMAIL,
    description: DESCRIPTION,
  };

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <SiteHeader />

      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden border-b border-[var(--mk-line)]" aria-labelledby="hero-title">
          <PlanDrawing className="pointer-events-none absolute -right-40 -top-24 hidden w-[820px] opacity-50 lg:block" />
          <div className="relative mx-auto grid max-w-[1200px] gap-12 px-5 pb-12 pt-14 md:px-8 lg:grid-cols-[0.92fr_1.08fr] lg:items-center lg:gap-14 lg:pb-14 lg:pt-16">
            <div>
              <p className="mk-eyebrow">For property dealers and agents in India</p>
              <h1 id="hero-title" className="mk-display mt-4 max-w-[14ch]">
                Keep every property, enquiry and next step <em className="italic">close at hand.</em>
              </h1>
              <p className="mt-6 max-w-[34rem] text-[1.12rem] leading-relaxed text-[var(--mk-soft)]">
                Sambhal is where your listings, buyer enquiries, callbacks and site visits live together. Open it in the
                morning and you know who to call, what to show and where you need to be.
              </p>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-primary">
                  Book a demo
                </a>
                <TourVideoButton className="mk-btn mk-btn-quiet">
                  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
                    <path d="M3 1.8v10.4L12 7z" fill="currentColor" />
                  </svg>
                  Watch the product tour
                  <span className="text-[var(--mk-soft)]">· {PRODUCT_TOUR.duration}</span>
                </TourVideoButton>
              </div>
              <p className="mt-5 text-[0.92rem] text-[var(--mk-soft)]">
                Ready to set up?{" "}
                <Link href="/register" className="mk-link">
                  Create your agency account
                </Link>
                .
              </p>
            </div>

            <div>
              <ProductShot
                src="/marketing/dashboard.webp"
                width={1800}
                height={1125}
                priority
                sizes="(min-width: 1200px) 640px, (min-width: 1024px) 54vw, 100vw"
                alt="Sambhal dashboard for a demo agency: six new leads not yet contacted, a lead inflow chart, open pipeline of ₹28.86 crore and an upcoming site visit"
              />
              <p className="mt-3 text-[0.82rem] text-[var(--mk-soft)]">
                The demo workspace. Agencies, buyers and listings shown are fictional.
              </p>
            </div>
          </div>

          {/* Four value propositions */}
          <div className="relative border-t border-[var(--mk-line)] bg-white">
            <ul className="mx-auto grid max-w-[1200px] gap-px px-5 sm:grid-cols-2 md:px-8 lg:grid-cols-4">
              {VALUES.map((v, i) => (
                <li key={v.title} className={`py-7 lg:px-6 ${i === 0 ? "lg:pl-0" : "lg:border-l lg:border-[var(--mk-line)]"}`}>
                  <h2 className="mk-sans-heading text-[1rem] font-semibold leading-snug">{v.title}</h2>
                  <p className="mt-2 text-[0.94rem] leading-relaxed text-[var(--mk-soft)]">{v.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Walkthrough */}
        <section id="product" className="mk-paper py-20 md:py-28" aria-labelledby="product-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <div className="max-w-[680px]">
              <p className="mk-eyebrow">How it works</p>
              <h2 id="product-title" className="mk-h2 mt-3">
                From a new listing to a booked visit
              </h2>
              <p className="mt-4 text-[1.06rem] text-[var(--mk-soft)]">
                Most dealers already have the work figured out. What goes wrong is the handover: an enquiry nobody called
                back, a visit nobody confirmed. Sambhal follows the way the work already moves.
              </p>
            </div>

            <ol className="mt-16 space-y-20 md:space-y-28">
              {STEPS.map((s, i) => (
                <li key={s.n} className="grid gap-8 lg:grid-cols-12 lg:items-center lg:gap-12">
                  <div className={`lg:col-span-5 ${i % 2 === 1 ? "lg:order-2" : ""}`}>
                    <p className="mk-serif text-[1.1rem] text-[var(--primary)]">{s.n}</p>
                    <h3 className="mt-2 text-[1.85rem] leading-tight">{s.title}</h3>
                    <p className="mt-4 text-[var(--mk-soft)]">{s.body}</p>
                    <ul className="mt-5 space-y-2 text-[0.95rem]">
                      {s.points.map((p) => (
                        <li key={p} className="flex gap-2.5">
                          <Check />
                          <span>{p}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className={`lg:col-span-7 ${i % 2 === 1 ? "lg:order-1" : ""}`}>
                    <ProductShot src={s.image.src} alt={s.image.alt} sizes="(min-width: 1200px) 680px, (min-width: 1024px) 56vw, 100vw" />
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Use cases */}
        <section id="solutions" className="py-20 md:py-28" aria-labelledby="solutions-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <div className="max-w-[680px]">
              <p className="mk-eyebrow">Who it&apos;s for</p>
              <h2 id="solutions-title" className="mk-h2 mt-3">
                Built around how dealers actually work
              </h2>
            </div>
            <div className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
              {USE_CASES.map((u) => (
                <article key={u.title} className="border-t border-[var(--mk-ink)] pt-6">
                  <h3 className="text-[1.6rem] leading-tight">{u.title}</h3>
                  <p className="mt-3 font-medium">{u.lead}</p>
                  <p className="mt-3 text-[0.98rem] text-[var(--mk-soft)]">{u.body}</p>
                  <ul className="mt-5 space-y-2 text-[0.94rem]">
                    {u.points.map((p) => (
                      <li key={p} className="flex gap-2.5">
                        <Check />
                        <span>{p}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Feature groups */}
        <section id="features" className="border-t border-[var(--mk-line)] py-20 md:py-28" aria-labelledby="features-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <div className="max-w-[680px]">
              <p className="mk-eyebrow">What&apos;s inside</p>
              <h2 id="features-title" className="mk-h2 mt-3">
                The day-to-day, in four parts
              </h2>
            </div>
            <div className="mt-12 grid gap-x-10 gap-y-16 md:grid-cols-2">
              {FEATURE_GROUPS.map((f) => (
                <article key={f.title}>
                  <ProductShot src={f.image.src} alt={f.image.alt} height={1000} sizes="(min-width: 1200px) 560px, (min-width: 768px) 46vw, 100vw" />
                  <h3 className="mk-sans-heading mt-6 text-[1.12rem]">{f.title}</h3>
                  <p className="mt-2 max-w-[34rem] text-[0.98rem] text-[var(--mk-soft)]">{f.body}</p>
                </article>
              ))}
            </div>
            <p className="mt-14 max-w-[680px] text-[0.98rem] text-[var(--mk-soft)]">
              Also included: brands and projects, CSV import and export for inventory, and rule-based automations for
              follow-ups. Which modules you see depends on your plan.
            </p>
          </div>
        </section>

        {/* Integrations */}
        <section id="integrations" className="mk-paper py-20 md:py-28" aria-labelledby="integrations-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-4">
                <p className="mk-eyebrow">WhatsApp, Meta and portals</p>
                <h2 id="integrations-title" className="mk-h2 mt-3">
                  Where each connection stands today
                </h2>
                <p className="mt-4 text-[var(--mk-soft)]">
                  These connections depend on your plan, your own accounts with Meta and the portals, and their approval. We
                  would rather tell you plainly what is ready.
                </p>
                <dl className="mt-8 space-y-3 text-[0.92rem]">
                  <div className="flex items-start gap-3">
                    <dt className="shrink-0">
                      <StatusPill status="available" />
                    </dt>
                    <dd className="text-[var(--mk-soft)]">Works in Sambhal today.</dd>
                  </div>
                  <div className="flex items-start gap-3">
                    <dt className="shrink-0">
                      <StatusPill status="setup" />
                    </dt>
                    <dd className="text-[var(--mk-soft)]">Built. Needs your account connected and, in some cases, Meta&apos;s approval.</dd>
                  </div>
                  <div className="flex items-start gap-3">
                    <dt className="shrink-0">
                      <StatusPill status="progress" />
                    </dt>
                    <dd className="text-[var(--mk-soft)]">Partly built. Waiting on partner APIs, approval or live testing.</dd>
                  </div>
                </dl>
              </div>

              <div className="lg:col-span-8">
                <ul className="divide-y divide-[var(--mk-line)] rounded-xl border border-[var(--mk-line)] bg-white">
                  {INTEGRATIONS.map((it) => (
                    <li key={it.name} className="grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:gap-6 md:p-6">
                      <div>
                        <h3 className="mk-sans-heading text-[1.02rem]">{it.name}</h3>
                        <p className="mt-1.5 text-[0.94rem] text-[var(--mk-soft)]">{it.body}</p>
                        <p className="mt-2 text-[0.82rem] text-[var(--mk-soft)]">Plan: {it.plan}</p>
                      </div>
                      <div className="sm:pt-0.5">
                        <StatusPill status={it.status} />
                      </div>
                    </li>
                  ))}
                </ul>
                <p className="mt-5 rounded-lg border border-[#fde68a] bg-[#fffbeb] px-4 py-3 text-[0.92rem] text-[#78350f]">
                  In the demo workspace, WhatsApp, Meta, portal and payment actions are simulated. Nothing is sent,
                  published or charged.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Trust and privacy */}
        <section id="trust" className="py-20 md:py-28" aria-labelledby="trust-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <SectionIntro eyebrow="Trust and privacy" title="Your buyers' details are your business">
              <p>Here is what Sambhal does with the data you put into it today.</p>
            </SectionIntro>
            <div className="mt-12 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST_POINTS.map((t) => (
                <div key={t.title}>
                  <h3 className="mk-sans-heading text-[1rem]">{t.title}</h3>
                  <p className="mt-2 text-[0.95rem] text-[var(--mk-soft)]">{t.body}</p>
                </div>
              ))}
            </div>
            <p className="mt-12 max-w-[720px] text-[0.95rem] text-[var(--mk-soft)]">
              A full data protection review and formal certifications are not complete yet. We will list them here when
              they are. Read our{" "}
              <Link href="/privacy" className="mk-link">
                privacy policy
              </Link>{" "}
              and{" "}
              <Link href="/terms" className="mk-link">
                terms of service
              </Link>
              .
            </p>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="mk-paper py-20 md:py-28" aria-labelledby="pricing-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-[640px]">
                <p className="mk-eyebrow">Pricing</p>
                <h2 id="pricing-title" className="mk-h2 mt-3">
                  Plans that grow with your desk
                </h2>
                <p className="mt-4 text-[var(--mk-soft)]">
                  Start with the basics and add WhatsApp, Meta and portal work when you need it. Current prices and limits
                  are on the pricing page.
                </p>
              </div>
              <Link href="/pricing" className="mk-btn mk-btn-quiet">
                See current prices
              </Link>
            </div>

            <div className="mt-12 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
              {PLANS.map((p) => (
                <article key={p.name} className="flex flex-col rounded-xl border border-[var(--mk-line)] bg-white p-6">
                  <h3 className="text-[1.6rem] leading-none">{p.name}</h3>
                  <p className="mt-2 text-[0.92rem] text-[var(--mk-soft)]">{p.for}</p>
                  <ul className="mt-6 flex-1 space-y-2 text-[0.94rem]">
                    {p.items.map((it) => (
                      <li key={it} className="flex gap-2.5">
                        <Check />
                        <span>{it}</span>
                      </li>
                    ))}
                  </ul>
                  {p.name === "Enterprise" ? (
                    <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-quiet mt-8 w-full">
                      Talk to us
                    </a>
                  ) : (
                    <Link href="/pricing" className="mk-btn mk-btn-quiet mt-8 w-full">
                      See price
                    </Link>
                  )}
                </article>
              ))}
            </div>

            <div className="mt-10 grid gap-6 text-[0.94rem] text-[var(--mk-soft)] md:grid-cols-2">
              <p>
                <span className="font-medium text-[var(--mk-ink)]">How payment works.</span> Request a plan from Billing
                inside Sambhal and pay by UPI, bank transfer or cash. Features switch on once the payment is verified.
                Online card and UPI checkout is available where it has been set up.
              </p>
              <p>
                <span className="font-medium text-[var(--mk-ink)]">What you pay others directly.</span> Meta bills ad
                spend to your own ad account, and WhatsApp messaging is billed by your provider. Sambhal does not collect
                your ad budget.
              </p>
            </div>
          </div>
        </section>

        {/* Customers */}
        <section id="customers" className="py-20 md:py-28" aria-labelledby="customers-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <div className="grid gap-10 lg:grid-cols-12">
              <div className="lg:col-span-5">
                <p className="mk-eyebrow">Customers</p>
                <h2 id="customers-title" className="mk-h2 mt-3">
                  Dealer stories, when they are ready
                </h2>
                <p className="mt-4 text-[var(--mk-soft)]">
                  We will share stories from dealers using Sambhal once they have agreed to it. Until then, look around the
                  demo microsites. The agencies, people and listings in them are made up for the demo.
                </p>
              </div>
              <ul className="grid gap-3 lg:col-span-7">
                {DEMO_MICROSITES.map((m) => (
                  <li key={m.slug}>
                    <Link
                      href={`/site/${m.slug}`}
                      className="group flex items-center justify-between gap-4 rounded-xl border border-[var(--mk-line)] px-5 py-4 transition-colors hover:border-[#c4c4cc]"
                    >
                      <span>
                        <span className="mk-serif block text-[1.3rem] leading-tight">{m.name}</span>
                        <span className="text-[0.88rem] text-[var(--mk-soft)]">
                          {m.city} · {m.template} · Demo microsite
                        </span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-[0.9rem] text-[var(--primary)]">
                        Open<span className="sr-only"> {m.name} demo microsite</span>
                        <span aria-hidden="true" className="ml-1 inline-block transition-transform group-hover:translate-x-0.5">
                          →
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Resources */}
        <section id="resources" className="border-t border-[var(--mk-line)] py-20 md:py-24" aria-labelledby="resources-title">
          <div className="mx-auto max-w-[1200px] px-5 md:px-8">
            <SectionIntro eyebrow="Resources" title="See it for yourself" />
            <div className="mt-10 grid gap-5 md:grid-cols-3">
              <div className="flex flex-col rounded-xl border border-[var(--mk-line)] p-6">
                <h3 className="mk-sans-heading text-[1.02rem]">Product tour</h3>
                <p className="mt-2 flex-1 text-[0.94rem] text-[var(--mk-soft)]">
                  A {PRODUCT_TOUR.duration} walk through the dashboard, leads, follow-ups, visits, inventory and microsite.
                </p>
                <TourVideoButton className="mk-link mt-5 self-start text-[0.94rem]">Watch the tour</TourVideoButton>
              </div>
              <div className="flex flex-col rounded-xl border border-[var(--mk-line)] p-6">
                <h3 className="mk-sans-heading text-[1.02rem]">Demo workspace</h3>
                <p className="mt-2 flex-1 text-[0.94rem] text-[var(--mk-soft)]">
                  Sign in with the demo dealer details shown on the login page and try it with sample data.
                </p>
                <Link href="/login" className="mk-link mt-5 self-start text-[0.94rem]">
                  Open the demo login
                </Link>
              </div>
              <div className="flex flex-col rounded-xl border border-dashed border-[#d4d4d8] p-6">
                <h3 className="mk-sans-heading text-[1.02rem]">Guides for dealers</h3>
                <p className="mt-2 flex-1 text-[0.94rem] text-[var(--mk-soft)]">
                  Setup guides for microsites, WhatsApp and Meta are being written. Until they are published, ask us and
                  we will walk you through it.
                </p>
                <a href={`mailto:${CONTACT_EMAIL}`} className="mk-link mt-5 self-start text-[0.94rem]">
                  {CONTACT_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section className="relative overflow-hidden bg-[#0f1115] text-white" aria-labelledby="cta-title">
          <div className="mx-auto grid max-w-[1200px] gap-8 px-5 py-20 md:px-8 md:py-24 lg:grid-cols-[1.3fr_1fr] lg:items-end">
            <div>
              <h2 id="cta-title" className="mk-h2 max-w-[24ch] text-white">
                See Sambhal with the kind of properties you sell.
              </h2>
              <p className="mt-4 max-w-[34rem] text-[1.04rem] text-[#c4c4cc]">
                Tell us a little about your business and we will show you how your listings, enquiries and visits would
                look in Sambhal.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-primary">
                Book a demo
              </a>
              <Link href="/register" className="mk-btn border border-[#3f3f46] text-white hover:border-[#71717a]">
                Create account
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[var(--mk-line)] bg-white">
        <div className="mx-auto grid max-w-[1200px] gap-10 px-5 py-14 md:grid-cols-[1.4fr_1fr_1fr_1fr] md:px-8">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-[22rem] text-[0.92rem] text-[var(--mk-soft)]">
              Listings, enquiries, follow-ups and site visits for property dealers in India.
            </p>
            <p className="mt-4 text-[0.92rem]">
              <a href={`mailto:${CONTACT_EMAIL}`} className="mk-link">
                {CONTACT_EMAIL}
              </a>
            </p>
          </div>
          <nav aria-label="Product links">
            <h2 className="mk-sans-heading text-[0.85rem] font-semibold">Product</h2>
            <ul className="mt-3 space-y-2 text-[0.92rem] text-[var(--mk-soft)]">
              <li><a href="#product" className="hover:text-[var(--mk-ink)]">How it works</a></li>
              <li><a href="#solutions" className="hover:text-[var(--mk-ink)]">Who it&apos;s for</a></li>
              <li><a href="#integrations" className="hover:text-[var(--mk-ink)]">Integrations</a></li>
              <li><Link href="/pricing" className="hover:text-[var(--mk-ink)]">Pricing</Link></li>
            </ul>
          </nav>
          <nav aria-label="Account links">
            <h2 className="mk-sans-heading text-[0.85rem] font-semibold">Account</h2>
            <ul className="mt-3 space-y-2 text-[0.92rem] text-[var(--mk-soft)]">
              <li><Link href="/login" className="hover:text-[var(--mk-ink)]">Login</Link></li>
              <li><Link href="/register" className="hover:text-[var(--mk-ink)]">Create account</Link></li>
              <li><a href={DEMO_BOOKING_URL} className="hover:text-[var(--mk-ink)]">Book a demo</a></li>
            </ul>
          </nav>
          <nav aria-label="Legal links">
            <h2 className="mk-sans-heading text-[0.85rem] font-semibold">Legal</h2>
            <ul className="mt-3 space-y-2 text-[0.92rem] text-[var(--mk-soft)]">
              <li><Link href="/privacy" className="hover:text-[var(--mk-ink)]">Privacy policy</Link></li>
              <li><Link href="/terms" className="hover:text-[var(--mk-ink)]">Terms of service</Link></li>
            </ul>
          </nav>
        </div>
        <div className="border-t border-[var(--mk-line)]">
          <p className="mx-auto max-w-[1200px] px-5 py-5 text-[0.82rem] text-[var(--mk-soft)] md:px-8">
            © {new Date().getFullYear()} Sambhal
          </p>
        </div>
      </footer>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
