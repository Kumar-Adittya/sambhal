import type { Metadata } from "next";
import Link from "next/link";
import { HeroFlow } from "@/components/marketing/hero-flow";
import { SiteHeader, Wordmark } from "@/components/marketing/site-header";
import { TourVideoButton } from "@/components/marketing/tour-video";
import {
  EnquiriesVignette,
  InventoryVignette,
  NextCallVignette,
  ShareVignette,
  TeamVignette,
  VisitsVignette,
} from "@/components/marketing/vignettes";
import { CONTACT_EMAIL, DEMO_BOOKING_URL, PRODUCT_TOUR, SITE_URL } from "@/components/marketing/site-config";

const TITLE = "Sambhal: listings, enquiries and site visits for property dealers";
const DESCRIPTION =
  "Sambhal helps property dealers and agents in India keep every listing, enquiry, callback and site visit in one place.";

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
    images: [{ url: "/marketing/og.png", width: 1200, height: 630, alt: "Sambhal: keep every property and enquiry close at hand" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/marketing/og.png"] },
};

/* ---------------------------------------------------------------- content */

const FEATURES = [
  { n: "01", title: "List once", body: "Every flat, villa and office, with price and status.", Ill: InventoryVignette, wide: false },
  { n: "02", title: "Every enquiry, one list", body: "Portals, WhatsApp, Meta, QR boards. Each with its source.", Ill: EnquiriesVignette, wide: true },
  { n: "03", title: "Know who to call", body: "Callbacks and new leads, in order, every morning.", Ill: NextCallVignette, wide: true },
  { n: "04", title: "Book the visit", body: "Slots, reminders and how it went.", Ill: VisitsVignette, wide: false },
  { n: "05", title: "Share in a tap", body: "Your microsite, brochures, quotes and QR posters.", Ill: ShareVignette, wide: false },
  { n: "06", title: "Hand off cleanly", body: "Give each buyer to the right agent.", Ill: TeamVignette, wide: true },
];

const AUDIENCES = [
  { title: "Solo agents", body: "Your listings and callbacks, out of the notebook.", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" },
  { title: "Small teams", body: "One pool of buyers. Nobody calls twice.", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7-1a3 3 0 1 0 0-6M3 20a6 6 0 0 1 12 0m2-6a5 5 0 0 1 4 6" },
  { title: "Multi-project agencies", body: "Brands and projects kept apart, under one login.", icon: "M4 20V8l6-4v16M10 20V10l10-3v13M3 20h18M14 12h2m-2 4h2" },
];

const COMPARE = [
  "Every enquiry in one list",
  "Today's calls, in order",
  "Visit outcomes on record",
  "Branded microsite and brochures",
  "Buyers assigned to agents",
];

type Status = "available" | "setup" | "progress";
const STATUS_LABEL: Record<Status, string> = { available: "Available", setup: "Requires setup", progress: "In progress" };
const INTEGRATIONS: { name: string; mark: string; color: string; status: Status }[] = [
  { name: "Microsite & QR", mark: "S", color: "#0b0d12", status: "available" },
  { name: "WhatsApp inbox", mark: "W", color: "#1fa855", status: "setup" },
  { name: "Meta lead forms", mark: "f", color: "#1877f2", status: "setup" },
  { name: "Meta ad campaigns", mark: "f", color: "#1877f2", status: "progress" },
  { name: "99acres, Housing.com & more", mark: "99", color: "#1e6fd9", status: "progress" },
];

const PLANS = [
  { name: "Starter", line: "CRM, inventory, microsite" },
  { name: "Growth", line: "+ WhatsApp, visits, quotes, automations" },
  { name: "Business", line: "+ Portals, bigger teams, reports" },
  { name: "Enterprise", line: "Custom limits and integrations" },
];

const FAQS = [
  {
    q: "How do I get started?",
    a: "Book a demo. We walk you through Sambhal with the kind of properties you sell, then set up your account.",
  },
  {
    q: "Is my buyers' data private?",
    a: "Each agency has its own account, and access across accounts is blocked on the server. WhatsApp, Meta and portal keys are encrypted. Formal certifications are not complete yet.",
  },
  {
    q: "Do I need WhatsApp Business?",
    a: "Only for the WhatsApp inbox and campaigns. You connect your own WhatsApp Business number through Meta, and Meta approves production messaging.",
  },
  {
    q: "Does it publish to 99acres or Housing.com?",
    a: "Not yet. Portal listing publish is waiting on each portal's official partner API.",
  },
  {
    q: "How do I pay?",
    a: "UPI, bank transfer or cash. Features switch on once we verify the payment. Meta bills your ad spend to your own ad account.",
  },
];

/* ------------------------------------------------------------- components */

function Icon({ d, className = "" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}

function Tick({ on = true }: { on?: boolean }) {
  return on ? (
    <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-[var(--mk-blue)] text-white">
      <svg viewBox="0 0 12 12" width="11" height="11" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M2.5 6.5l2.2 2L9.5 3.5" />
      </svg>
      <span className="sr-only">Yes</span>
    </span>
  ) : (
    <span className="inline-grid h-6 w-6 place-items-center rounded-full bg-[#eceff4] text-[var(--mk-faint)]">
      <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
        <path d="M3 6h6" />
      </svg>
      <span className="sr-only">No</span>
    </span>
  );
}

function SectionHead({ tag, title, sub, id }: { tag: string; title: React.ReactNode; sub?: string; id: string }) {
  return (
    <div className="mx-auto max-w-[760px] text-center">
      <span className="mk-eyebrow">{tag}</span>
      <h2 id={id} className="mk-h2 mt-4">
        {title}
      </h2>
      {sub && <p className="mx-auto mt-4 max-w-[34rem] text-[1.05rem] text-[var(--mk-soft)]">{sub}</p>}
    </div>
  );
}

const ICONS = {
  home: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z",
  chat: "M4 5h16v11H8l-4 4z",
  bolt: "M13 2L4 14h7l-1 8 9-12h-7z",
};

function InlineIcon({ d }: { d: string }) {
  return (
    <span className="mk-inline-icon" aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d={d} />
      </svg>
    </span>
  );
}

/* ------------------------------------------------------------------- page */

export default function HomePage() {
  const jsonLd = { "@context": "https://schema.org", "@type": "Organization", name: "Sambhal", url: SITE_URL, email: CONTACT_EMAIL, description: DESCRIPTION };

  return (
    <>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:shadow"
      >
        Skip to content
      </a>
      <SiteHeader />

      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden pb-0 pt-14 md:pt-20" aria-labelledby="hero-title">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[38%] h-[520px] w-[1100px] -translate-x-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(31,79,209,0.10),transparent)]"
          />
          <div className="relative mx-auto max-w-[1120px] px-5 text-center">
            <span className="mk-pill">
              <span className="mk-pill-dot">
                <Icon d={ICONS.home} className="h-3 w-3" />
              </span>
              Built for property dealers in India
            </span>
            <h1 id="hero-title" className="mk-hero-title mx-auto mt-6 max-w-[16ch] lg:max-w-none">
              <span className="lg:whitespace-nowrap">
                Every <InlineIcon d={ICONS.home} /> property and <InlineIcon d={ICONS.chat} /> enquiry,
              </span>{" "}
              <br className="hidden sm:block" />
              <span className="mk-accent">close at hand.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[30rem] text-[1.1rem] text-[var(--mk-soft)]">
              Listings, leads, follow-ups and site visits for your desk, in one calm place.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-primary">
                Book a demo
                <Icon d="M5 12h14m-5-5l5 5-5 5" className="h-4 w-4" />
              </a>
              <TourVideoButton className="mk-btn mk-btn-quiet">
                <span className="grid h-6 w-6 place-items-center rounded-full bg-[var(--mk-blue-soft)] text-[var(--mk-blue)]">
                  <svg width="9" height="10" viewBox="0 0 9 10" aria-hidden="true">
                    <path d="M0 0l9 5-9 5z" fill="currentColor" />
                  </svg>
                </span>
                Watch the tour
                <span className="text-[var(--mk-faint)]">{PRODUCT_TOUR.duration}</span>
              </TourVideoButton>
            </div>
          </div>

          <div className="relative mx-auto mt-10 max-w-[1120px] px-3 md:mt-6 md:px-5">
            <HeroFlow />
            <p className="sr-only">
              Illustration: enquiries from 99acres, Housing.com, WhatsApp, Meta lead forms, your microsite and QR boards flow
              into Sambhal and come out as clear next steps, such as a new lead, a callback due today and a booked site visit.
            </p>
          </div>
        </section>

        {/* Features as a workflow */}
        <section id="product" className="pb-20 pt-12 md:pb-28 md:pt-16" aria-labelledby="product-title">
          <div className="mx-auto max-w-[1120px] px-5">
            <SectionHead
              id="product-title"
              tag="Product"
              title={
                <>
                  Your whole day, <span className="mk-accent">in six moves</span>
                </>
              }
              sub="From a new listing to a booked visit, without the chasing."
            />
            <ul className="mt-14 grid gap-4 md:grid-cols-3">
              {FEATURES.map(({ n, title, body, Ill, wide }) => (
                <li key={n} className={`mk-card flex flex-col p-3 ${wide ? "md:col-span-2" : ""}`}>
                  <Ill />
                  <div className="flex items-start gap-3 px-2 pb-2 pt-4">
                    <span className="mk-display-font pt-[3px] text-[0.8rem] font-semibold text-[var(--mk-blue)]">{n}</span>
                    <div>
                      <h3 className="text-[1.2rem] leading-tight">{title}</h3>
                      <p className="mt-1 text-[0.94rem] text-[var(--mk-soft)]">{body}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Who it's for */}
        <section id="solutions" className="pb-20 md:pb-28" aria-labelledby="solutions-title">
          <div className="mx-auto max-w-[1120px] px-5">
            <SectionHead id="solutions-title" tag="Solutions" title={<>Made for how dealers <span className="mk-accent">really work</span></>} />
            <ul className="mt-12 grid gap-4 md:grid-cols-3">
              {AUDIENCES.map((a) => (
                <li key={a.title} className="mk-card p-7">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-[var(--mk-blue-soft)] text-[var(--mk-blue)]">
                    <Icon d={a.icon} className="h-5 w-5" />
                  </span>
                  <h3 className="mt-6 text-[1.35rem] leading-tight">{a.title}</h3>
                  <p className="mt-2 text-[var(--mk-soft)]">{a.body}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Comparison */}
        <section className="bg-white py-20 md:py-28" aria-labelledby="compare-title">
          <div className="mx-auto grid max-w-[1120px] items-center gap-12 px-5 lg:grid-cols-[1fr_1.15fr]">
            <div>
              <span className="mk-eyebrow">Why switch</span>
              <h2 id="compare-title" className="mk-h2 mt-4 max-w-[13ch]">
                The notebook did its best.
              </h2>
              <p className="mt-4 max-w-[26rem] text-[1.05rem] text-[var(--mk-soft)]">
                Diaries, chat threads and spreadsheets lose buyers between them. Sambhal keeps the thread.
              </p>
              <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-primary mt-8">
                Book a demo
              </a>
            </div>
            <div className="mk-card overflow-hidden p-2">
              <table className="w-full text-left text-[0.95rem]">
                <caption className="sr-only">Sambhal compared with notebooks, chat apps and spreadsheets</caption>
                <thead>
                  <tr className="text-[0.8rem] text-[var(--mk-soft)]">
                    <th scope="col" className="px-4 py-3 font-medium">
                      <span className="sr-only">Task</span>
                    </th>
                    <th scope="col" className="w-[26%] px-2 py-3 text-center font-medium">
                      Notebook &amp; chats
                    </th>
                    <th scope="col" className="w-[24%] rounded-t-xl bg-[var(--mk-blue)] px-2 py-3 text-center font-semibold text-white">
                      Sambhal
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map((row, i) => (
                    <tr key={row} className="border-t border-[var(--mk-line)]">
                      <th scope="row" className="px-4 py-3.5 font-medium">
                        {row}
                      </th>
                      <td className="px-2 text-center">
                        <Tick on={false} />
                      </td>
                      <td className={`bg-[#f3f6ff] px-2 text-center ${i === COMPARE.length - 1 ? "rounded-b-xl" : ""}`}>
                        <Tick />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Integrations */}
        <section id="integrations" className="py-20 md:py-28" aria-labelledby="integrations-title">
          <div className="mx-auto max-w-[1120px] px-5">
            <SectionHead
              id="integrations-title"
              tag="Connections"
              title={<>Where your <span className="mk-accent">buyers already are</span></>}
              sub="Honest status, today. Some need your own Meta or portal account."
            />
            <ul className="mx-auto mt-12 flex max-w-[940px] flex-wrap justify-center gap-3">
              {INTEGRATIONS.map((it) => (
                <li key={it.name} className="mk-card flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 sm:w-[300px]">
                  <span
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-[12px] font-bold text-white"
                    style={{ background: it.color }}
                    aria-hidden="true"
                  >
                    {it.mark}
                  </span>
                  <span className="min-w-0 flex-1 text-[0.95rem] font-medium leading-tight">{it.name}</span>
                  <span className={`mk-status mk-status-${it.status}`}>{STATUS_LABEL[it.status]}</span>
                </li>
              ))}
            </ul>
            <p className="mt-6 text-center text-[0.85rem] text-[var(--mk-faint)]">
              In demos, WhatsApp, Meta and portal actions are simulated. Nothing is sent or charged.
            </p>
          </div>
        </section>

        {/* Pricing */}
        <section id="pricing" className="px-3 md:px-5" aria-labelledby="pricing-title">
          <div className="mx-auto grid max-w-[1120px] gap-10 overflow-hidden rounded-[28px] bg-[var(--mk-blue)] p-8 text-white md:p-14 lg:grid-cols-[1fr_1.05fr] lg:items-center">
            <div>
              <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[0.76rem] font-medium">Pricing</span>
              <h2 id="pricing-title" className="mk-h2 mt-4 max-w-[12ch] text-white">
                Start small. Grow when you&apos;re ready.
              </h2>
              <p className="mt-4 max-w-[24rem] text-white/75">Four plans, from one desk to a full agency. Pay by UPI, bank or cash.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href={DEMO_BOOKING_URL} className="mk-btn bg-white text-[var(--mk-ink)] hover:bg-white/90">
                  Book a demo
                </a>
                <Link href="/pricing" className="mk-btn border border-white/30 text-white hover:border-white/60">
                  See prices
                </Link>
              </div>
            </div>
            <ul className="rounded-2xl bg-white p-2 text-[var(--mk-ink)] shadow-[0_30px_60px_-30px_rgba(0,0,0,0.5)]">
              {PLANS.map((p, i) => (
                <li key={p.name} className={`flex items-center justify-between gap-4 rounded-xl px-5 py-4 ${i === 1 ? "bg-[var(--mk-blue-soft)]" : ""}`}>
                  <div>
                    <p className="mk-display-font text-[1.15rem] font-semibold tracking-[-0.02em]">{p.name}</p>
                    <p className="text-[0.88rem] text-[var(--mk-soft)]">{p.line}</p>
                  </div>
                  {i === 1 && <span className="mk-status mk-status-setup">Most teams</span>}
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Customers */}
        <section id="customers" className="py-20 md:py-24" aria-labelledby="customers-title">
          <div className="mx-auto max-w-[1120px] px-5 text-center">
            <span className="mk-eyebrow">Customers</span>
            <h2 id="customers-title" className="mk-h2 mx-auto mt-4 max-w-[18ch]">
              Your story could be the <span className="mk-accent">first one here.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-[28rem] text-[var(--mk-soft)]">We are onboarding our first dealers now. Stories go up once they say yes.</p>
          </div>
        </section>

        {/* Resources: tour + FAQ */}
        <section id="resources" className="pb-20 md:pb-28" aria-labelledby="resources-title">
          <div className="mx-auto grid max-w-[1120px] gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <span className="mk-eyebrow">Resources</span>
              <h2 id="resources-title" className="mk-h2 mt-4 max-w-[10ch]">
                Questions, answered.
              </h2>
              <div className="mk-card mt-8 p-5">
                <p className="font-medium">See it in {PRODUCT_TOUR.duration}</p>
                <p className="mt-1 text-[0.9rem] text-[var(--mk-soft)]">The core of Sambhal, start to finish.</p>
                <TourVideoButton className="mk-btn mk-btn-quiet mk-btn-sm mt-4">Watch the tour</TourVideoButton>
              </div>
            </div>
            <div className="mk-card divide-y divide-[var(--mk-line)] px-6">
              {FAQS.map((f) => (
                <details key={f.q} className="mk-faq group py-1">
                  <summary className="flex items-center justify-between gap-4 py-4 text-[1.02rem] font-medium">
                    {f.q}
                    <span className="mk-faq-plus grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[var(--mk-line)] text-[var(--mk-soft)]" aria-hidden="true">
                      <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.6">
                        <path d="M6 1v10M1 6h10" />
                      </svg>
                    </span>
                  </summary>
                  <p className="pb-5 pr-10 text-[0.95rem] text-[var(--mk-soft)]">{f.a}</p>
                </details>
              ))}
            </div>
          </div>
        </section>

        {/* Closing CTA */}
        <section id="book-demo" className="px-3 pb-6 md:px-5" aria-labelledby="cta-title">
          <div className="relative mx-auto max-w-[1120px] overflow-hidden rounded-[28px] bg-[var(--mk-ink)] px-8 py-16 text-center text-white md:py-24">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-0 h-[360px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-[50%] bg-[radial-gradient(closest-side,rgba(31,79,209,0.55),transparent)]"
            />
            <h2 id="cta-title" className="mk-h2 relative mx-auto max-w-[16ch] text-white">
              See Sambhal with your own listings.
            </h2>
            <p className="relative mx-auto mt-4 max-w-[26rem] text-white/70">A short call. We set up your account after.</p>
            <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-blue relative mt-8">
              Book a demo
              <Icon d="M5 12h14m-5-5l5 5-5 5" className="h-4 w-4" />
            </a>
          </div>
        </section>
      </main>

      <footer className="overflow-hidden">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-5 pb-6 pt-14 md:flex-row md:items-start md:justify-between">
          <div>
            <Wordmark />
            <p className="mt-3 max-w-[18rem] text-[0.9rem] text-[var(--mk-soft)]">Every property, every next step.</p>
            <a href={`mailto:${CONTACT_EMAIL}`} className="mk-link mt-3 inline-block text-[0.9rem]">
              {CONTACT_EMAIL}
            </a>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-14 gap-y-2 text-[0.9rem] text-[var(--mk-soft)] sm:grid-cols-3">
            <a href="#product" className="hover:text-[var(--mk-ink)]">Product</a>
            <a href="#pricing" className="hover:text-[var(--mk-ink)]">Pricing</a>
            <Link href="/privacy" className="hover:text-[var(--mk-ink)]">Privacy policy</Link>
            <a href="#solutions" className="hover:text-[var(--mk-ink)]">Solutions</a>
            <Link href="/login" className="hover:text-[var(--mk-ink)]">Login</Link>
            <Link href="/terms" className="hover:text-[var(--mk-ink)]">Terms of service</Link>
            <a href="#resources" className="hover:text-[var(--mk-ink)]">FAQ</a>
            <a href={DEMO_BOOKING_URL} className="hover:text-[var(--mk-ink)]">Book a demo</a>
          </nav>
        </div>
        <div className="mx-auto max-w-[1120px] px-5">
          <p
            aria-hidden="true"
            className="mk-display-font select-none bg-gradient-to-b from-[#dfe3ea] to-transparent bg-clip-text text-center text-[24vw] font-bold leading-[0.8] tracking-[-0.06em] text-transparent lg:text-[270px]"
          >
            Sambhal
          </p>
          <p className="border-t border-[var(--mk-line)] py-5 text-[0.8rem] text-[var(--mk-faint)]">© {new Date().getFullYear()} Sambhal</p>
        </div>
      </footer>

      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
