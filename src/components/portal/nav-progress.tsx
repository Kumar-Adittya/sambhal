"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export const NAV_START_EVENT = "sambhal:navstart";

export function signalNavStart() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(NAV_START_EVENT));
}

/**
 * Thin top progress bar that starts on nav click and finishes when the route settles.
 */
export function NavProgress() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const prevRoute = useRef(routeKey);
  const timers = useRef<number[]>([]);
  const active = useRef(false);

  function clearTimers() {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
  }

  function start() {
    clearTimers();
    active.current = true;
    setVisible(true);
    setWidth(18);
    timers.current = [
      window.setTimeout(() => setWidth(42), 80),
      window.setTimeout(() => setWidth(68), 240),
      window.setTimeout(() => setWidth(82), 700),
    ];
  }

  function finish() {
    if (!active.current && !visible) return;
    clearTimers();
    active.current = false;
    setWidth(100);
    timers.current = [
      window.setTimeout(() => {
        setVisible(false);
        setWidth(0);
      }, 200),
    ];
  }

  useEffect(() => {
    const onStart = () => start();
    window.addEventListener(NAV_START_EVENT, onStart);
    return () => {
      window.removeEventListener(NAV_START_EVENT, onStart);
      clearTimers();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-only NAV_START listener
  }, []);

  useEffect(() => {
    if (prevRoute.current === routeKey) return;
    prevRoute.current = routeKey;
    finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- finish on route settle only
  }, [routeKey]);

  if (!visible) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 top-0 z-[60] h-0.5 bg-transparent"
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
      aria-label="Navigating"
    >
      <div
        className="h-full bg-[var(--primary)] transition-[width] duration-150 ease-out"
        style={{ width: `${width}%` }}
      />
    </div>
  );
}
