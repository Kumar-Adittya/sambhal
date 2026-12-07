"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Lock, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortalRole } from "@/lib/auth";
import { Badge } from "@/components/ui/badge";
import { featureEnabled, type SettingsSectionKey } from "@/components/portal/nav-config";
import { signalNavStart } from "@/components/portal/nav-progress";
import {
  SETTINGS_CATEGORIES,
  settingsHref,
  type SettingsEntry,
} from "@/components/settings/settings-catalog";

export type EntryStatus = { label: string; tone: string };

type Props = {
  section: SettingsSectionKey;
  role?: PortalRole;
  features?: Record<string, boolean | number>;
  /** Live status badges per entry key, computed on the server from existing reads. */
  statuses?: Record<string, EntryStatus>;
  /** Inline content for entries marked `inline` (rendered by the server page). */
  inline?: Partial<Record<string, ReactNode>>;
};

type EntryAccess = "ok" | "locked";

function entryAccess(entry: SettingsEntry, features: Props["features"]): EntryAccess {
  return featureEnabled(features, entry.feature) ? "ok" : "locked";
}

function visibleCategories(role: PortalRole | undefined) {
  return SETTINGS_CATEGORIES.map((c) => ({
    ...c,
    // Role-gated entries (platform settings) are hidden from everyone else, as in the sidebar.
    entries: c.entries.filter((e) => !e.roles || (role && e.roles.includes(role))),
  })).filter((c) => c.entries.length > 0);
}

function matches(entry: SettingsEntry, q: string) {
  const hay = [entry.title, entry.description, ...(entry.keywords ?? [])]
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

function EntryRow({
  entry,
  features,
  status,
  showCategory,
}: {
  entry: SettingsEntry;
  features: Props["features"];
  status?: EntryStatus;
  showCategory?: string;
}) {
  const access = entryAccess(entry, features);
  const platform = Boolean(entry.roles?.length);
  const body = (
    <>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium text-foreground">{entry.title}</p>
          {status ? <Badge tone={status.tone}>{status.label}</Badge> : null}
          {platform ? <Badge tone="outline">Super admin</Badge> : null}
          {access === "locked" ? (
            <Badge tone="warning">
              <Lock aria-hidden className="h-3 w-3" strokeWidth={2} />
              Not in your plan
            </Badge>
          ) : null}
        </div>
        <p className="mt-0.5 text-[13px] leading-5 text-muted-foreground">{entry.description}</p>
        {entry.note || entry.saves || showCategory ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {showCategory ? <span>{showCategory}</span> : null}
            {showCategory && (entry.saves || entry.note) ? " · " : null}
            {entry.saves ? <span>Saves via: {entry.saves}</span> : null}
            {entry.saves && entry.note ? " · " : null}
            {entry.note ? <span>{entry.note}</span> : null}
          </p>
        ) : null}
      </div>
      <ArrowRight
        aria-hidden
        strokeWidth={1.75}
        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground"
      />
    </>
  );
  return (
    <li>
      <Link
        href={entry.href}
        prefetch={false}
        onClick={() => {
          if (!entry.href.startsWith("/portal/settings")) signalNavStart();
        }}
        className="group flex items-start gap-3 px-4 py-3.5 outline-none transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {body}
      </Link>
    </li>
  );
}

/**
 * Settings Center. Category navigation on the left (a selector on small screens), the active
 * category's settings on the right, and a search across every category. Entries link to the page
 * that already owns each setting; the only settings edited here are the ones this page always had
 * (Business profile, Account details), passed in as `inline` content.
 */
export function SettingsCenter({ section, role, features, statuses = {}, inline = {} }: Props) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const categories = useMemo(() => visibleCategories(role), [role]);
  const active = categories.find((c) => c.key === section) ?? categories[0];
  const q = query.trim();

  const results = useMemo(() => {
    if (!q) return [];
    return categories.flatMap((c) =>
      c.entries.filter((e) => matches(e, q)).map((e) => ({ entry: e, category: c })),
    );
  }, [categories, q]);

  const ActiveIcon = active.icon;
  const linkEntries = active.entries.filter((e) => !e.inline);
  const inlineEntries = active.entries.filter((e) => e.inline && inline[e.key]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every setting, grouped by feature. Each one opens the page that already manages it.
          </p>
        </div>
        <label className="flex h-9 w-full items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground shadow-xs focus-within:ring-2 focus-within:ring-ring sm:w-72">
          <Search aria-hidden className="h-4 w-4 shrink-0" strokeWidth={1.75} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search settings"
            aria-label="Search settings"
            className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="grid h-5 w-5 place-items-center rounded-sm hover:text-foreground"
            >
              <X aria-hidden className="h-3.5 w-3.5" strokeWidth={2} />
            </button>
          ) : null}
        </label>
      </div>

      <div className="grid gap-6 lg:grid-cols-[236px_minmax(0,1fr)]">
        {/* Category navigation: list on lg+, native selector below. */}
        <div className="lg:hidden">
          <label htmlFor="settings-category" className="mb-1.5 block text-xs font-medium text-muted-foreground">
            Category
          </label>
          <select
            id="settings-category"
            value={active.key}
            onChange={(e) => {
              setQuery("");
              router.push(settingsHref(e.target.value as SettingsSectionKey), { scroll: false });
            }}
            className="h-10 w-full rounded-md border border-border bg-card px-3 text-sm text-foreground shadow-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {categories.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
        <nav aria-label="Settings categories" className="hidden lg:block">
          <ul className="sticky top-20 space-y-0.5">
            {categories.map((c) => {
              const Icon = c.icon;
              const isActive = !q && c.key === active.key;
              return (
                <li key={c.key}>
                  <Link
                    href={settingsHref(c.key)}
                    scroll={false}
                    onClick={() => setQuery("")}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
                      isActive
                        ? "bg-brand-soft font-medium text-brand-soft-foreground"
                        : "text-foreground/80 hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <Icon
                      aria-hidden
                      strokeWidth={1.75}
                      className={cn("h-4 w-4 shrink-0", isActive ? "text-primary" : "text-muted-foreground")}
                    />
                    <span className="min-w-0 flex-1 truncate">{c.label}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{c.entries.length}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="min-w-0">
          {q ? (
            <section aria-live="polite">
              <h2 className="text-base font-semibold">
                {results.length === 0
                  ? `No settings match “${q}”`
                  : `${results.length} ${results.length === 1 ? "setting" : "settings"} match “${q}”`}
              </h2>
              {results.length > 0 ? (
                <ul className="mt-3 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                  {results.map(({ entry, category }) => (
                    <EntryRow
                      key={`${category.key}-${entry.key}`}
                      entry={entry}
                      features={features}
                      status={statuses[entry.key]}
                      showCategory={category.label}
                    />
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">
                  Try a feature name such as WhatsApp, voice, microsite or invoices.
                </p>
              )}
            </section>
          ) : (
            <section aria-labelledby="settings-category-title">
              <div className="flex items-start gap-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-brand-soft text-primary">
                  <ActiveIcon aria-hidden className="h-[18px] w-[18px]" strokeWidth={1.75} />
                </div>
                <div>
                  <h2 id="settings-category-title" className="text-lg font-semibold leading-7">
                    {active.label}
                  </h2>
                  <p className="text-sm text-muted-foreground">{active.description}</p>
                </div>
              </div>

              {inlineEntries.map((e) => (
                <div key={e.key} id={e.key} className="mt-6 scroll-mt-20">
                  {inline[e.key]}
                </div>
              ))}

              {linkEntries.length > 0 ? (
                <div className="mt-6">
                  {inlineEntries.length > 0 ? (
                    <h3 className="mb-2 text-sm font-semibold">More {active.label.toLowerCase()} settings</h3>
                  ) : null}
                  <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                    {linkEntries.map((e) => (
                      <EntryRow key={e.key} entry={e} features={features} status={statuses[e.key]} />
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Wraps an existing settings form to warn before leaving with unsaved edits and to offer
 * "Discard changes". It never touches the form's submit handler or payload.
 */
export function UnsavedChangesGuard({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || ref.current?.contains(a) || a.target === "_blank") return;
      if (!window.confirm("You have unsaved changes. Leave without saving?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onBeforeUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty]);

  return (
    <div
      ref={ref}
      onInput={() => setDirty(true)}
      onChange={() => setDirty(true)}
      onSubmit={() => setDirty(false)}
    >
      {dirty ? (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-warning-soft px-3 py-2 text-sm text-warning"
        >
          <span>Unsaved changes</span>
          <button
            type="button"
            onClick={() => {
              ref.current?.querySelector("form")?.reset();
              setDirty(false);
            }}
            className="rounded-sm text-sm font-medium underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Discard changes
          </button>
        </div>
      ) : null}
      {children}
    </div>
  );
}
