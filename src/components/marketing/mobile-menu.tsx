"use client";

import Link from "next/link";
import { useRef } from "react";
import { BookDemoButton } from "./demo-request";
import { NAV_LINKS } from "./nav-links";

/** Small-screen menu. <details> keeps it usable without JavaScript; the script only closes it after a link is chosen. */
export function MobileMenu({
  accountHref = "/login",
  accountLabel = "Login",
}: {
  accountHref?: string;
  accountLabel?: string;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest("a,button") && ref.current) ref.current.open = false;
  };
  return (
    <details ref={ref} className="mk-menu relative">
      <summary
        className="flex h-10 w-10 items-center justify-center rounded-full border border-[#dadde3] bg-white"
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
        className="absolute right-0 top-14 w-[min(84vw,320px)] rounded-xl border border-[var(--mk-line)] bg-white p-2 shadow-[0_18px_40px_-20px_rgba(9,9,11,0.3)]"
      >
        <ul className="text-[1rem]">
          {NAV_LINKS.map((l) => (
            <li key={l.label}>
              {l.action === "demo" ? (
                <BookDemoButton
                  className="block w-full rounded-lg px-3 py-2.5 text-left hover:bg-[var(--mk-canvas)]"
                  placement={`nav-mobile-${l.label.toLowerCase()}`}
                >
                  {l.label}
                </BookDemoButton>
              ) : (
                <a href={l.href} className="block rounded-lg px-3 py-2.5 hover:bg-[var(--mk-canvas)]">
                  {l.label}
                </a>
              )}
            </li>
          ))}
          <li className="my-2 border-t border-[var(--mk-line)]" aria-hidden="true" />
          <li>
            <Link href={accountHref} className="block rounded-lg px-3 py-2.5 hover:bg-[var(--mk-canvas)]">
              {accountLabel}
            </Link>
          </li>
        </ul>
      </nav>
    </details>
  );
}
