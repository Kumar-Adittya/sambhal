"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { SambhalMark } from "@/components/brand/sambhal-logo";
import { NAV_START_EVENT } from "@/components/portal/nav-progress";
import { cn } from "@/lib/utils";

/** Show the logo only when a load runs past this; quicker loads get just the progress bar. */
const SHOW_AFTER_MS = 500;

/** Animated Ghar bubble with an accessible status label. Purely presentational. */
export function SambhalLoaderMark({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="route-loader flex flex-col items-center gap-3">
      <span aria-hidden className="route-loader-mark">
        <SambhalMark uid="route-loader" className="h-14 w-14" />
      </span>
      <span className="text-sm text-muted-foreground">{label}…</span>
    </div>
  );
}

/** Route-level fallback (loading.tsx): fades in only if the page takes longer than 500ms. */
export function SambhalPageLoader() {
  return (
    <div className="route-loader-page route-loader-delayed flex min-h-[60vh] items-center justify-center">
      <SambhalLoaderMark />
    </div>
  );
}

/**
 * Overlay for navigations where Next keeps the old page on screen (for example a new
 * search while already on Leads). Starts on the same signal as the progress bar,
 * appears after 500ms, and clears as soon as the new route renders.
 */
export function RouteLoaderOverlay() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const prevRoute = useRef(routeKey);
  const timer = useRef<number | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onStart = () => {
      if (timer.current) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setShow(true), SHOW_AFTER_MS);
    };
    window.addEventListener(NAV_START_EVENT, onStart);
    return () => {
      window.removeEventListener(NAV_START_EVENT, onStart);
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  useEffect(() => {
    if (prevRoute.current === routeKey) return;
    prevRoute.current = routeKey;
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = null;
    setShow(false);
  }, [routeKey]);

  return (
    <div
      className={cn(
        "route-loader-overlay pointer-events-none absolute inset-0 z-10 bg-background/75 backdrop-blur-[2px]",
        show ? "is-visible" : "hidden",
      )}
      aria-hidden={!show}
    >
      {show ? (
        <div className="sticky top-0 flex h-[calc(100vh-3.5rem)] items-center justify-center">
          <SambhalLoaderMark />
        </div>
      ) : null}
    </div>
  );
}
