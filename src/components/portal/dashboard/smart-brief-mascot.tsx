"use client";

import { useEffect, useRef, useState } from "react";
import { Mascot, type MascotState } from "@/components/mascot/mascot";

/**
 * Smart Brief companion: looks over the numbers when the dashboard opens, smiles once the
 * brief is ready, then settles. Clicking it gets a happy bounce.
 */
export function SmartBriefMascot({ size = 44 }: { size?: number }) {
  const [state, setState] = useState<MascotState>("idle");
  const timers = useRef<number[]>([]);

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = timers.current;
    t.push(window.setTimeout(() => setState("thinking"), 300));
    t.push(window.setTimeout(() => setState("success"), 1700));
    t.push(window.setTimeout(() => setState("idle"), 3300));
    return () => {
      t.forEach((id) => window.clearTimeout(id));
      t.length = 0;
    };
  }, []);

  function celebrate() {
    timers.current.forEach((id) => window.clearTimeout(id));
    timers.current = [];
    setState("success");
    timers.current.push(window.setTimeout(() => setState("idle"), 1600));
  }

  return <Mascot character="ghar" state={state} size={size} label="Smart brief assistant" onClick={celebrate} />;
}
