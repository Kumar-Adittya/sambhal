import Link from "next/link";
import { SambhalLogo } from "@/components/brand/sambhal-logo";
import { getSessionUser, signedInAppPath } from "@/lib/auth";
import { BookDemoButton } from "./demo-request";
import { MobileMenu } from "./mobile-menu";
import { NAV_LINKS } from "./nav-links";

export function Wordmark({ className = "", uid = "sl-head" }: { className?: string; uid?: string }) {
  return <SambhalLogo uid={uid} className={`h-7 w-auto text-[var(--mk-ink)] ${className}`} />;
}

export async function accountEntry() {
  const user = await getSessionUser();
  if (!user) return { href: "/login", label: "Login" };
  return {
    href: signedInAppPath(user.role),
    label: user.role === "super_admin" ? "Admin" : "Portal",
  };
}

export async function AccountEntryLink({ className }: { className?: string }) {
  const entry = await accountEntry();
  return (
    <Link href={entry.href} className={className}>
      {entry.label}
    </Link>
  );
}

export async function SiteHeader() {
  const entry = await accountEntry();
  return (
    <header className="sticky top-0 z-40 px-3 pt-3 md:px-5">
      <div className="mx-auto flex h-14 max-w-[1120px] items-center gap-6 rounded-full border border-[var(--mk-line)] bg-white/90 pl-4 pr-2 shadow-[0_10px_30px_-18px_rgba(16,24,40,0.25)] backdrop-blur supports-[backdrop-filter]:bg-white/80">
        <Link href="/" aria-label="Sambhaal home" className="shrink-0">
          <Wordmark />
        </Link>

        <nav aria-label="Main" className="hidden flex-1 justify-center lg:flex">
          <ul className="flex items-center gap-1 text-[0.9rem] text-[var(--mk-soft)]">
            {NAV_LINKS.map((l) => (
              <li key={l.label}>
                {l.action === "demo" ? (
                  <BookDemoButton
                    className="rounded-full px-3 py-1.5 transition-colors hover:bg-[var(--mk-canvas)] hover:text-[var(--mk-ink)]"
                    placement={`nav-${l.label.toLowerCase()}`}
                  >
                    {l.label}
                  </BookDemoButton>
                ) : (
                  <a href={l.href} className="rounded-full px-3 py-1.5 transition-colors hover:bg-[var(--mk-canvas)] hover:text-[var(--mk-ink)]">
                    {l.label}
                  </a>
                )}
              </li>
            ))}
          </ul>
        </nav>

        <div className="ml-auto hidden items-center gap-1 lg:flex">
          <Link href={entry.href} className="rounded-full px-3 py-1.5 text-[0.9rem] text-[var(--mk-soft)] hover:text-[var(--mk-ink)]">
            {entry.label}
          </Link>
          <BookDemoButton className="mk-btn mk-btn-primary mk-btn-sm" placement="header">
            Book a demo
          </BookDemoButton>
        </div>

        <div className="ml-auto flex items-center gap-2 lg:hidden">
          <BookDemoButton className="mk-btn mk-btn-primary mk-btn-sm" placement="header-mobile">
            Book a demo
          </BookDemoButton>
          <MobileMenu accountHref={entry.href} accountLabel={entry.label} />
        </div>
      </div>
    </header>
  );
}
