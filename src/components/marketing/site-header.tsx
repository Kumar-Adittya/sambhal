import Link from "next/link";
import { DEMO_BOOKING_URL } from "./site-config";
import { MobileMenu } from "./mobile-menu";
import { NAV_LINKS } from "./nav-links";

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <span className="mk-display-font grid h-7 w-7 place-items-center rounded-[9px] bg-[var(--mk-blue)] text-[15px] font-bold text-white">
        S
      </span>
      <span className="mk-display-font text-[1.3rem] font-semibold tracking-[-0.03em] text-[var(--mk-ink)]">Sambhal</span>
    </span>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 md:px-5">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-6 rounded-full border border-[var(--mk-line)] bg-white/90 pl-4 pr-2 shadow-[0_10px_30px_-18px_rgba(16,24,40,0.25)] backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <Link href="/" aria-label="Sambhal home" className="shrink-0">
          <Wordmark />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1 text-[0.9rem] text-[var(--mk-soft)]">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="rounded-full px-3 py-1.5 transition-colors hover:bg-[var(--mk-canvas)] hover:text-[var(--mk-ink)]">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-1 lg:flex">
          <Link href="/login" className="rounded-full px-3 py-1.5 text-[0.9rem] text-[var(--mk-soft)] hover:text-[var(--mk-ink)]">
            Login
          </Link>
          <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-primary mk-btn-sm">
            Book a demo
          </a>
        </div>

        <div className="ml-auto flex items-center gap-2 lg:hidden">
          <a href={DEMO_BOOKING_URL} className="mk-btn mk-btn-primary mk-btn-sm">
            Book a demo
          </a>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}
