import Link from "next/link";
import { ensureSeeded, sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSeeded();
  const dealers = await sql<{ slug: string; business_name: string; city: string; template_id: string }>(
    `select a.slug, p.business_name, p.city, m.template_id
     from accounts a
     join dealer_profiles p on p.account_id = a.id
     join microsite_settings m on m.account_id = a.id
     where a.is_demo = true and a.slug <> 'sambhal-admin'
     order by p.business_name`,
  );

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <div className="relative overflow-hidden">
        <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
          <div className="text-xl font-semibold tracking-tight text-foreground">Sambhal</div>
          <div className="flex gap-2">
            <Link
              href="/pricing"
              className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium"
            >
              Pricing
            </Link>
            <Link
              href="/login"
              className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white"
            >
              Start free
            </Link>
          </div>
        </header>

        <section className="mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-8 md:grid-cols-[1.1fr_0.9fr] md:items-center md:pt-14">
          <div className="animate-rise">
            <p className="mb-3 text-sm font-medium text-[var(--primary)]">
              Property dealer OS
            </p>
            <h1 className="font-display text-4xl leading-tight text-[var(--foreground)] md:text-5xl">
              Sambhal runs your listings, leads, WhatsApp and site visits from one desk.
            </h1>
            <p className="mt-4 max-w-xl text-lg text-[var(--muted-foreground)]">
              Launch a professional microsite in minutes, capture every enquiry, qualify buyers on
              WhatsApp, schedule visits, send quotations, and follow up automatically.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-md bg-[var(--primary)] px-5 py-3 text-sm font-semibold text-white"
              >
                Register your agency
              </Link>
              <Link
                href="/pricing"
                className="rounded-md border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold"
              >
                View plans
              </Link>
              <Link
                href="/login?next=/portal"
                className="rounded-md border border-[var(--border)] bg-white px-5 py-3 text-sm font-semibold"
              >
                Sign in to dashboard
              </Link>
            </div>
          </div>
          <div className="animate-rise rounded-2xl border border-[var(--border)] bg-white/80 p-5 shadow-sm backdrop-blur">
            <p className="text-sm font-medium text-[var(--muted-foreground)]">Live demo microsites</p>
            <ul className="mt-4 space-y-3">
              {dealers.map((d) => (
                <li key={d.slug}>
                  <Link
                    href={`/site/${d.slug}`}
                    className="flex items-center justify-between rounded-xl border border-[var(--border)] px-4 py-3 transition hover:bg-[var(--muted)]"
                  >
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">{d.business_name}</p>
                      <p className="text-sm text-[var(--muted-foreground)]">
                        {d.city} · {d.template_id} template
                      </p>
                    </div>
                    <span className="text-sm text-[var(--primary)]">Open →</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <section className="mx-auto max-w-6xl px-5 py-12">
        <h2 className="font-display text-3xl text-[var(--foreground)]">Everything a dealer needs</h2>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {[
            ["Microsite builder", "Three distinct website templates with live preview and SEO."],
            ["WhatsApp CRM", "Inbox, AI qualification, human handover, and nurture workflows."],
            ["Deal desk", "Visits, callbacks, quotations, brochures, QR codes, and campaigns."],
          ].map(([title, body]) => (
            <div key={title} className="rounded-xl border border-[var(--border)] bg-white p-5">
              <h3 className="font-display text-xl">{title}</h3>
              <p className="mt-2 text-sm text-[var(--muted-foreground)]">{body}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
