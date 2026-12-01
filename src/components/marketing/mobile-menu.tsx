"use client";

import Link from "next/link";
import { useRef } from "react";
import { NAV_LINKS } from "./nav-links";

/** Small-screen menu. <details> keeps it usable without JavaScript; the script only closes it after a link is chosen. */
export function MobileMenu() {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a") && ref.current) ref.current.open = false;
  };
  return (
    <details ref={ref} className="mk-menu relative">
      <summary
        className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#d4d4d8]"
        aria-label="Menu"
      >
        <svg className="mk-menu-open-icon" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M2 5h14M2 9h14M2 13h14" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        <svg className="mk-menu-close-icon" width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
          <path d="M4 4l10 10M14 4L4 14" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      </summary>
      <nav
        onClick={close}
        aria-label="Mobile"
        className="absolute right-0 top-12 w-[min(84vw,320px)] rounded-xl border border-[var(--mk-line)] bg-white p-2 shadow-[0_18px_40px_-20px_rgba(9,9,11,0.3)]"
      >
        <ul className="text-[1rem]">
          {NAV_LINKS.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="block rounded-lg px-3 py-2.5 hover:bg-[var(--mk-paper)]">
                {l.label}
              </a>
            </li>
          ))}
          <li className="my-2 border-t border-[var(--mk-line)]" aria-hidden="true" />
          <li>
            <Link href="/login" className="block rounded-lg px-3 py-2.5 hover:bg-[var(--mk-paper)]">
              Login
            </Link>
          </li>
          <li>
            <Link href="/register" className="block rounded-lg px-3 py-2.5 hover:bg-[var(--mk-paper)]">
              Create account
            </Link>
          </li>
        </ul>
      </nav>
    </details>
  );
}
