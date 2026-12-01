import Link from "next/link";
import { DEMO_BOOKING_URL } from "./site-config";
import { MobileMenu } from "./mobile-menu";
import { NAV_LINKS } from "./nav-links";

export function Wordmark() {
  return (
    <span className="mk-serif text-[1.6rem] leading-none tracking-[-0.02em] text-[var(--mk-ink)]">Sambhal</span>
  );
}

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-[var(--mk-line)] bg-white/95 backdrop-blur-[2px] supports-[backdrop-filter]:bg-white/90">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center gap-6 px-5 md:px-8">
        <Link href="/" aria-label="Sambhal home" className="shrink-0">
          <Wordmark />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 lg:block">
          <ul className="flex items-center gap-7 text-[0.94rem] text-[var(--mk-soft)]">
            {NAV_LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="transition-colors hover:text-[var(--mk-ink)]">
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-2 lg:flex">
          <Link href="/login" className="px-3 text-[0.94rem] text-[var(--mk-soft)] hover:text-[var(--mk-ink)]">
            Login
          </Link>
          <Link href="/register" className="mk-btn mk-btn-quiet mk-btn-sm">
            Create account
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
