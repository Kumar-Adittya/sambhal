import type { Metadata } from "next";
import Link from "next/link";
import { BrandIcon, type BrandName } from "@/components/marketing/brand-icons";
import { CitySkyline } from "@/components/marketing/city-skyline";
import { BookDemoButton, DemoRequestDialog } from "@/components/marketing/demo-request";
import { HandoffVignette } from "@/components/marketing/handoff-vignette";
import { HeroFlow } from "@/components/marketing/hero-flow";
import { EnquiryIcon, PropertyIcon } from "@/components/marketing/hero-icons";
import { SiteHeader, Wordmark } from "@/components/marketing/site-header";
import { TourVideoButton } from "@/components/marketing/tour-video";
import {
  EnquiriesVignette,
  InventoryVignette,
  NextCallVignette,
  ShareVignette,
  VisitsVignette,
} from "@/components/marketing/vignettes";
import { CONTACT_EMAIL, PRODUCT_TOUR, SITE_URL } from "@/components/marketing/site-config";

const TITLE = "Sambhaal: the real estate CRM for property dealers and brokers";
const DESCRIPTION =
  "Sambhaal helps property dealers, brokers and their teams in India capture, understand, manage and convert every buyer enquiry, from first call to site visit to closed deal.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "Sambhaal",
    title: TITLE,
    description: DESCRIPTION,
    locale: "en_IN",
    images: [{ url: "/marketing/og.png", width: 1200, height: 630, alt: "Sambhaal: every property and enquiry, closer to a deal" }],
  },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/marketing/og.png"] },
};

/* ---------------------------------------------------------------- content */

const FEATURES = [
  { n: "01", title: "Inventory, matched to buyers", body: "Every listing with price and status, and matching properties suggested for each buyer.", Ill: InventoryVignette, wide: false },
  { n: "02", title: "Unified lead capture", body: "Portals, WhatsApp, Meta forms, QR boards and calls in one list, each tagged with its source.", Ill: EnquiriesVignette, wide: true },
  { n: "03", title: "Smart follow-ups", body: "Overdue callbacks, uncalled enquiries and upcoming visits, ranked so you know who to call first.", Ill: NextCallVignette, wide: true },
  { n: "04", title: "Site visits, start to finish", body: "Book the slot, record how it went and set the next step.", Ill: VisitsVignette, wide: false },
  { n: "05", title: "Share in a tap", body: "Your microsite, brochures, quotes, comparisons and QR posters.", Ill: ShareVignette, wide: false },
  { n: "06", title: "Lead distribution", body: "Give each buyer to the right agent, by hand or by rule, so everyone knows whose call it is.", Ill: HandoffVignette, wide: true },
];

const AUDIENCES = [
  { title: "Independent agents", body: "Your listings, buyers and callbacks, out of the notebook and in one place.", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" },
  { title: "Dealer offices and teams", body: "One shared pool of buyers, each with a clear owner. Nobody calls twice.", icon: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zm7-1a3 3 0 1 0 0-6M3 20a6 6 0 0 1 12 0m2-6a5 5 0 0 1 4 6" },
  { title: "Growing brokerages", body: "Brands and projects kept apart, with one view of the whole pipeline.", icon: "M4 20V8l6-4v16M10 20V10l10-3v13M3 20h18M14 12h2m-2 4h2" },
];

/** Why switch: what a busy day does to enquiries, and what Sambhaal keeps in one place. */
const PRESSURES = [
  {
    when: "Enquiries land in different apps",
    then: "Capture: one lead list, each enquiry tagged with where it came from and the property it was about.",
    icon: "M4 6h16M4 12h16M4 18h10",
  },
  {
    when: "The details live in someone's memory",
    then: "Understand: one buyer profile with budget, area, requirement and every past note and visit.",
    icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0",
  },
  {
    when: "Follow-ups slip on a full day",
    then: "Follow up: every buyer has a stage and a next step, and today's calls come up in priority order.",
    icon: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  },
  {
    when: "Two people call the same buyer",
    then: "Coordinate: each buyer has one owner, and the whole team can see who it is.",
    icon: "M16 11l2 2 4-4M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0",
  },
  {
    when: "Nobody knows which ads or portals pay off",
    then: "Convert: reports show which sources bring enquiries, and how many reach a visit and a deal.",
    icon: "M4 20V10m6 10V4m6 16v-7m4 7H3",
  },
];

/**
 * Where enquiries come from. Copy describes the workflow Sambhaal supports for
 * each source, not a live connection: WhatsApp, Meta and portal connections
 * depend on the dealer's own accounts and partner approvals.
 */
type Channel = { name: string; body: string; brands?: BrandName[]; mark?: { d: string; bg: string } };
const CHANNELS: Channel[] = [
  { name: "WhatsApp", body: "Keep buyer chats next to their requirement and the next follow-up.", brands: ["whatsapp"] },
  { name: "Facebook & Instagram lead forms", body: "Ad enquiries join the same list as everything else, with the form they came from.", brands: ["facebook", "instagram"] },
  {
    name: "Property portals",
    body: "99acres, Housing.com and more: each portal enquiry kept with the listing it was about.",
    mark: { d: "M4 20V9l8-5 8 5v11M9 20v-6h6v6M3 20h18", bg: "#1e6fd9" },
  },
  {
    name: "Your microsite",
    body: "Buyers enquire on your own listing pages, and it goes straight to your list.",
    mark: { d: "M4 5h16v14H4zM4 9h16M8 7h.01M11 7h.01", bg: "#0b0d12" },
  },
  {
    name: "QR boards",
    body: "Scan-to-enquire posters for sites and hoardings, so you know which board worked.",
    mark: { d: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM18 14h2v2h-2zM14 18h2v2h-2z", bg: "#d97706" },
  },
  {
    name: "Calls and walk-ins",
    body: "Add a phone or walk-in enquiry in a few taps, with what they asked for.",
    mark: { d: "M5 4h3l2 5-2 1.5a11 11 0 0 0 5.5 5.5L15 14l5 2v3a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z", bg: "#15803d" },
  },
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
    a: "Book a demo. We walk you through Sambhaal with the kind of properties you sell, then set up your account.",
  },
  {
    q: "Does Sambhaal use AI to score my leads?",
    a: "No. Smart follow-ups rank buyers from what has actually happened: overdue callbacks, enquiries nobody has called yet, visits coming up and how long since the last contact. Property suggestions come from the buyer's budget, location and property type.",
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

/* ------------------------------------------------------------------- page */

export default function HomePage() {
  const jsonLd = { "@context": "https://schema.org", "@type": "Organization", name: "Sambhaal", url: SITE_URL, email: CONTACT_EMAIL, description: DESCRIPTION };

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
              Real estate CRM for dealers and brokers in India
            </span>
            <h1 id="hero-title" className="mk-hero-title mx-auto mt-6 max-w-[16ch] lg:max-w-none">
              <span className="lg:whitespace-nowrap">
                Every <PropertyIcon /> property and <EnquiryIcon /> enquiry,
              </span>{" "}
              <br className="hidden sm:block" />
              <span className="mk-accent">closer to a deal.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-[30rem] text-[1.1rem] text-[var(--mk-soft)]">
              Capture every buyer enquiry, know what each buyer wants, and follow up until the deal is done.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <BookDemoButton className="mk-btn mk-btn-primary" placement="hero">
                Book a demo
                <Icon d="M5 12h14m-5-5l5 5-5 5" className="h-4 w-4" />
              </BookDemoButton>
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
              into Sambhaal and come out as clear next steps, such as a new lead, a callback due today and a booked site visit.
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
                  Enquiry to deal, <span className="mk-accent">in six moves</span>
                </>
              }
              sub="Capture, understand, follow up and convert, with your whole team working from the same buyer record."
            />
            <ul className="mt-14 grid gap-4 md:grid-cols-3">
              {FEATURES.map(({ n, title, body, Ill, wide }) => (
                <li key={n} className={`mk-card flex flex-col p-3 ${wide ? "md:col-span-2" : ""}`}>
                  <Ill />
                  <div className="flex items-start gap-3 px-2 pb-2 pt-4">
                    <span className="mk-display-font w-5 shrink-0 pt-[3px] text-[0.8rem] font-semibold tabular-nums text-[var(--mk-blue)]">{n}</span>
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

        {/* Why switch: the day-to-day problem */}
        <section className="bg-white py-20 md:py-28" aria-labelledby="why-title">
          <div className="mx-auto grid max-w-[1120px] items-center gap-12 px-5 lg:grid-cols-[1fr_1.1fr] lg:gap-16">
            <div>
              <span className="mk-eyebrow">Why switch</span>
              <h2 id="why-title" className="mk-h2 mt-4 max-w-[14ch]">
                Enquiries don&apos;t wait for <span className="mk-accent">a quiet moment.</span>
              </h2>
              <div className="mt-5 max-w-[30rem] space-y-4 text-[1.05rem] text-[var(--mk-soft)]">
                <p>
                  A buyer asks about a 2BHK on a portal while you&apos;re showing a flat across town. Two more message on WhatsApp,
                  someone fills your Instagram form, and a call comes in from the board outside the site.
                </p>
                <p>
                  By evening, who wanted what, who was promised a callback and who is taking Saturday&apos;s visit is spread across
                  phones, apps and memory. The busier the team, the easier it is for a buyer to slip through.
                </p>
                <p className="text-[var(--mk-ink)]">
                  Sambhaal keeps the whole sales cycle in one place your team shares: every enquiry captured, every buyer&apos;s
                  requirement on one profile, and every next step owned by someone. So fewer enquiries slip, follow-ups go out sooner
                  and more conversations turn into visits and deals.
                </p>
              </div>
              <BookDemoButton className="mk-btn mk-btn-primary mt-8" placement="why-switch">
                Book a demo
              </BookDemoButton>
            </div>

            <div className="mk-card overflow-hidden">
              <div className="hidden grid-cols-[0.85fr_1.15fr] border-b border-[var(--mk-line)] bg-[var(--mk-canvas)] px-6 py-3 text-[0.78rem] font-medium text-[var(--mk-soft)] sm:grid">
                <span>On a busy day</span>
                <span className="text-[var(--mk-blue)]">With Sambhaal</span>
              </div>
              <ul className="divide-y divide-[var(--mk-line)]">
                {PRESSURES.map((p) => (
                  <li key={p.when} className="grid gap-2 px-6 py-5 sm:grid-cols-[0.85fr_1.15fr] sm:gap-6">
                    <p className="flex items-start gap-2.5 text-[0.95rem] text-[var(--mk-soft)]">
                      <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-[#e0a04a]" aria-hidden="true" />
                      <span>
                        <span className="sr-only">On a busy day: </span>
                        {p.when}
                      </span>
                    </p>
                    <p className="flex items-start gap-3 text-[0.95rem] font-medium leading-snug">
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-[var(--mk-blue-soft)] text-[var(--mk-blue)]">
                        <Icon d={p.icon} className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="sr-only">With Sambhaal: </span>
                        {p.then}
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* Where enquiries come from */}
        <section id="integrations" className="py-20 md:py-28" aria-labelledby="integrations-title">
          <div className="mx-auto max-w-[1120px] px-5">
            <SectionHead
              id="integrations-title"
              tag="Connections"
              title={<>Where your <span className="mk-accent">buyers already are</span></>}
              sub="Bring enquiries from the places buyers reach you into one list, each tagged with its source, so you can see which channels bring real buyers."
            />
            <ul className="mt-12 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {CHANNELS.map((c) => (
                <li key={c.name} className="mk-card flex items-start gap-4 p-5">
                  <span className="flex shrink-0 -space-x-1.5">
                    {c.brands
                      ? c.brands.map((b) => (
                          <span key={b} className="grid h-10 w-10 place-items-center rounded-xl border border-[var(--mk-line)] bg-white">
                            <BrandIcon name={b} size={22} />
                          </span>
                        ))
                      : c.mark && (
                          <span className="grid h-10 w-10 place-items-center rounded-xl text-white" style={{ background: c.mark.bg }} aria-hidden="true">
                            <Icon d={c.mark.d} className="h-5 w-5" />
                          </span>
                        )}
                  </span>
                  <span className="min-w-0">
                    <h3 className="text-[1.08rem] leading-tight">{c.name}</h3>
                    <p className="mt-1.5 text-[0.92rem] text-[var(--mk-soft)]">{c.body}</p>
                  </span>
                </li>
              ))}
            </ul>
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
                <BookDemoButton className="mk-btn bg-white text-[var(--mk-ink)] hover:bg-white/90" placement="pricing">
                  Book a demo
                </BookDemoButton>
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

        {/* Resources: tour + FAQ */}
        <section id="resources" className="py-20 md:py-28" aria-labelledby="resources-title">
          <div className="mx-auto grid max-w-[1120px] gap-10 px-5 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <span className="mk-eyebrow">Resources</span>
              <h2 id="resources-title" className="mk-h2 mt-4 max-w-[10ch]">
                Questions, answered.
              </h2>
              <TourVideoButton className="mk-tour-thumb group mt-8 block w-full rounded-[18px] text-left" ariaLabel={`Play the Sambhaal product tour, ${PRODUCT_TOUR.duration}`}>
                <span className="relative block overflow-hidden rounded-[18px] border border-[var(--mk-line)] bg-white">
                  {/* eslint-disable-next-line @next/next/no-img-element -- static frame from the tour video */}
                  <img
                    src={PRODUCT_TOUR.thumbnail}
                    alt=""
                    width={960}
                    height={540}
                    loading="lazy"
                    decoding="async"
                    className="block aspect-video w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                  />
                  <span className="absolute inset-0 bg-gradient-to-t from-[rgba(11,13,18,0.14)] via-transparent to-transparent" aria-hidden="true" />
                  <span className="mk-play absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[var(--mk-blue)] text-white" aria-hidden="true">
                    <svg width="18" height="20" viewBox="0 0 9 10" aria-hidden="true">
                      <path d="M1 0.6l7.4 4.4L1 9.4z" fill="currentColor" />
                    </svg>
                  </span>
                  <span className="absolute bottom-3 right-3 rounded-full bg-[rgba(11,13,18,0.72)] px-2.5 py-1 text-[0.75rem] font-medium tabular-nums text-white">
                    0:40
                  </span>
                </span>
                <span className="mt-4 flex items-center justify-between gap-3">
                  <span>
                    <span className="block font-medium">Watch the tour</span>
                    <span className="block text-[0.9rem] text-[var(--mk-soft)]">The core of Sambhaal, start to finish, in {PRODUCT_TOUR.duration}.</span>
                  </span>
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[var(--mk-line)] bg-white text-[var(--mk-ink)] transition-colors group-hover:border-[var(--mk-ink)]" aria-hidden="true">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12h14m-5-5l5 5-5 5" />
                    </svg>
                  </span>
                </span>
              </TourVideoButton>
            </div>
            <div className="mk-card divide-y divide-[var(--mk-line)] self-start px-6">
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
              See Sambhaal with your own listings.
            </h2>
            <p className="relative mx-auto mt-4 max-w-[26rem] text-white/70">A short call with the kind of properties you sell. We set up your account after.</p>
            <BookDemoButton className="mk-btn mk-btn-blue relative mt-8" placement="closing">
              Book a demo
              <Icon d="M5 12h14m-5-5l5 5-5 5" className="h-4 w-4" />
            </BookDemoButton>
          </div>
        </section>
      </main>

      <footer className="overflow-hidden">
        <div className="mx-auto flex max-w-[1120px] flex-col gap-8 px-5 pb-6 pt-14 md:flex-row md:items-start md:justify-between">
          <div>
            <Wordmark uid="sl-foot" />
            <p className="mt-3 max-w-[18rem] text-[0.9rem] text-[var(--mk-soft)]">Every enquiry, every property, every next step.</p>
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
            <BookDemoButton className="text-left hover:text-[var(--mk-ink)]" placement="footer">Book a demo</BookDemoButton>
          </nav>
        </div>
        <div className="mx-auto max-w-[1120px] px-5">
          <CitySkyline className="mt-6 block h-[120px] w-full sm:h-[170px] lg:h-[210px]" />
          <p className="border-t border-[var(--mk-line)] py-5 text-[0.8rem] text-[var(--mk-faint)]">© {new Date().getFullYear()} Sambhaal</p>
        </div>
      </footer>

      <DemoRequestDialog />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
    </>
  );
}
