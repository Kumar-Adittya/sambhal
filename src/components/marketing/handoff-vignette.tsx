"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { BrandIcon } from "./brand-icons";

/**
 * 06 Hand off cleanly: a buyer enquiry is matched to the right agent, the
 * owner is set and the next action appears.
 *
 * The finished state is what renders by default (no JavaScript, reduced
 * motion, screenshots). With motion allowed, the sequence plays once, about
 * 2.6 s, the first time the card scrolls into view, and then stays still.
 * Names and details are illustrative.
 */

const useIsoLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

const AGENTS = [
  { i: "MK", c: "#1f4fd1", n: "Meera", d: "Rentals · Powai", load: 6 },
  { i: "RS", c: "#15803d", n: "Rakesh", d: "Plots · Lonavala", load: 4, pick: true },
  { i: "AP", c: "#d97706", n: "Arjun", d: "Offices · BKC", load: 7 },
];

export function HandoffVignette() {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState<"idle" | "pending" | "run">("idle");

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setPlay("pending");
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPlay("run");
          io.disconnect();
        }
      },
      { threshold: 0.45 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      data-play={play === "idle" ? undefined : play}
      role="img"
      aria-label="Example: a WhatsApp enquiry from Vikram Singh about a plot in Lonavala is matched to Rakesh, who looks after plots in Lonavala. Rakesh becomes the owner and the next step is set: call back today by 4:00 PM."
      className="mk-ill mk-ho flex min-h-[220px] flex-col items-stretch justify-center gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-0 sm:px-6"
    >
      {/* Enquiry */}
      <div className="mk-ho-card mk-mini relative z-10 w-full shrink-0 p-3 sm:w-[218px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--mk-faint)]">New enquiry</span>
          <span className="inline-flex items-center gap-1 text-[10px] text-[var(--mk-soft)]">
            <BrandIcon name="whatsapp" size={11} />
            WhatsApp
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <span className="mk-avatar bg-[#6c3fd1]">VS</span>
          <div className="min-w-0 leading-tight">
            <p className="truncate font-semibold">Vikram Singh</p>
            <p className="truncate text-[10.5px] text-[var(--mk-soft)]">Plot · Lonavala · under ₹60 L</p>
          </div>
        </div>
        <div className="mt-2.5 grid items-center border-t border-[#eef0f4] pt-2 text-[10.5px]">
          <span className="mk-ho-unassigned col-start-1 row-start-1 inline-flex items-center gap-1.5 text-[var(--mk-faint)]">
            <span className="h-5 w-5 rounded-full border border-dashed border-[#c9ced8]" />
            Unassigned
          </span>
          <span className="mk-ho-owner col-start-1 row-start-1 inline-flex items-center gap-1.5">
            <span className="mk-avatar h-5 w-5 text-[8.5px]" style={{ background: "#15803d" }}>
              RS
            </span>
            <span>
              <span className="text-[var(--mk-soft)]">Owner </span>
              <span className="font-semibold">Rakesh</span>
            </span>
          </span>
        </div>
        <div className="mk-ho-next mt-2 flex items-center gap-1.5 rounded-lg bg-[var(--mk-blue-soft)] px-2 py-1.5 text-[10.5px] text-[var(--mk-blue)]">
          <svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <circle cx="8" cy="8" r="6" />
            <path d="M8 5v3.2l2 1.3" strokeLinecap="round" />
          </svg>
          <span>
            <span className="font-semibold">Next:</span> call back today, 4:00 PM
          </span>
        </div>
      </div>

      {/* Match */}
      <div className="relative hidden min-w-[90px] flex-1 items-center sm:flex" aria-hidden="true">
        <span className="mk-ho-link block h-[2px] w-full rounded-full bg-[linear-gradient(90deg,#c9d3e6,#1f4fd1)]" />
        <span className="mk-ho-dot absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-[var(--mk-blue)]" />
        <span className="mk-ho-rule absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-[calc(100%+10px)] whitespace-nowrap rounded-full border border-[#dfe5f3] bg-white px-2 py-[3px] text-[9.5px] font-medium text-[var(--mk-soft)] shadow-[0_4px_10px_-6px_rgba(16,24,40,0.3)]">
          Matches <span className="text-[var(--mk-ink)]">plots · Lonavala</span>
        </span>
      </div>

      {/* Team */}
      <div className="mk-mini relative w-full shrink-0 p-1.5 sm:w-[218px]">
        <p className="px-1.5 pb-1 pt-0.5 text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--mk-faint)]">Team</p>
        {AGENTS.map((a) => (
          <div key={a.i} className="relative flex items-center gap-2 rounded-lg px-1.5 py-1.5">
            {a.pick && <span className="mk-ho-pick absolute inset-0 rounded-lg bg-[var(--mk-blue-soft)] ring-1 ring-[color-mix(in_srgb,var(--mk-blue)_35%,transparent)]" />}
            <span className="mk-avatar relative" style={{ background: a.c }}>
              {a.i}
            </span>
            <div className="relative min-w-0 flex-1 leading-tight">
              <p className="truncate font-semibold">{a.n}</p>
              <p className="truncate text-[10px] text-[var(--mk-soft)]">{a.d}</p>
            </div>
            <span className="relative grid text-[10px] tabular-nums text-[var(--mk-faint)]">
              {a.pick ? (
                <>
                  <span className="mk-ho-unassigned col-start-1 row-start-1 text-right">{a.load} open</span>
                  <span className="mk-ho-owner col-start-1 row-start-1 text-right font-semibold text-[var(--mk-blue)]">{a.load + 1} open</span>
                </>
              ) : (
                <span>{a.load} open</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
