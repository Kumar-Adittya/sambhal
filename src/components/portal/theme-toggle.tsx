"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export type ThemePref = "light" | "dark" | "system";

const STORAGE_KEY = "sambhal-theme";

function readPref(): ThemePref {
  try {
    const v = window.localStorage.getItem(STORAGE_KEY);
    if (v === "light" || v === "dark" || v === "system") return v;
  } catch {}
  return "system";
}

function apply(pref: ThemePref) {
  const dark =
    pref === "dark" || (pref === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
}

/**
 * Inline script for <head>: applies the saved theme before first paint on portal and admin routes,
 * so dealer microsites always render in their own light theme.
 */
export const themeInitScript = `(function(){try{var p=location.pathname;if(!/^\\/(portal|admin)(\\/|$)/.test(p))return;var v=localStorage.getItem("${STORAGE_KEY}")||"system";var d=v==="dark"||(v==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d)document.documentElement.classList.add("dark")}catch(e){}})();`;

const OPTIONS: { value: ThemePref; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
];

/** Keeps <html class="dark"> in sync while the portal is mounted, and removes it on the way out. */
export function ThemeToggle({ className }: { className?: string }) {
  const [pref, setPref] = useState<ThemePref>("system");

  useEffect(() => {
    const initial = readPref();
    setPref(initial);
    apply(initial);
    return () => {
      document.documentElement.classList.remove("dark");
    };
  }, []);

  useEffect(() => {
    if (pref !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [pref]);

  function choose(next: ThemePref) {
    setPref(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {}
    apply(next);
  }

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className={cn("inline-flex h-8 items-center gap-0.5 rounded-md bg-muted p-[3px]", className)}
    >
      {OPTIONS.map((o) => {
        const Icon = o.icon;
        const active = pref === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={`${o.label} theme`}
            title={`${o.label} theme`}
            onClick={() => choose(o.value)}
            className={cn(
              "grid h-[26px] w-7 place-items-center rounded-[5px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Icon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
          </button>
        );
      })}
    </div>
  );
}
