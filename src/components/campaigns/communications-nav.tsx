"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  ChevronDown,
  FileText,
  LayoutGrid,
  Megaphone,
  MessageSquareText,
  Users,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { signalNavStart } from "@/components/portal/nav-progress";

/** Base route of the Communications module. Sections are `?tab=` views of this one page. */
export const COMMUNICATIONS_PATH = "/portal/campaigns";

/**
 * Campaign list filters and pagination. They are carried across section switches so that
 * returning to Campaigns restores the same filtered page. Other sections ignore them.
 */
const CARRIED_PARAMS = ["q", "channel", "source", "page"] as const;

type CommsNavItem = {
  key: string;
  label: string;
  icon: LucideIcon;
  /** `?tab=` value on the Communications page. */
  tab?: string;
  /** Existing route outside this page (reused, not duplicated). */
  href?: string;
  /** Hide unless this entitlement is on, matching the main sidebar. */
  feature?: string;
};

type CommsNavGroup = { label: string; items: CommsNavItem[] };

/** Single source of truth for Communications sections. Only real, working views are listed. */
export const COMMUNICATIONS_NAV: CommsNavGroup[] = [
  {
    label: "Communications",
    items: [{ key: "overview", tab: "overview", label: "Overview", icon: LayoutGrid }],
  },
  {
    label: "Campaign management",
    items: [{ key: "campaigns", tab: "campaigns", label: "Campaigns", icon: Megaphone }],
  },
  {
    label: "Audience management",
    items: [{ key: "audiences", tab: "audiences", label: "Audiences", icon: Users }],
  },
  {
    label: "Billing & credits",
    items: [{ key: "credits", tab: "credits", label: "Credits", icon: Wallet }],
  },
  {
    label: "Template management",
    items: [
      { key: "templates", tab: "templates", label: "Templates", icon: FileText },
      {
        key: "wa-templates",
        href: "/portal/whatsapp/templates",
        label: "WhatsApp templates",
        icon: MessageSquareText,
        feature: "whatsapp_inbox",
      },
    ],
  },
];

const ALL_ITEMS = COMMUNICATIONS_NAV.flatMap((g) => g.items);

/** Same tab resolution as the page: default overview, legacy `messages` maps to campaigns. */
function resolveTab(raw: string | null) {
  const tab = raw || "overview";
  return tab === "messages" ? "campaigns" : tab;
}

function useCommsNav(features: Record<string, boolean>) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const search = searchParams.toString();

  useEffect(() => {
    setPendingKey(null);
  }, [pathname, search]);

  const groups = COMMUNICATIONS_NAV.map((g) => ({
    ...g,
    items: g.items.filter((i) => !i.feature || features[i.feature]),
  })).filter((g) => g.items.length > 0);

  const currentTab = resolveTab(searchParams.get("tab"));
  const isActive = (item: CommsNavItem) => {
    if (item.href) return pathname === item.href || pathname.startsWith(`${item.href}/`);
    return pathname === COMMUNICATIONS_PATH && currentTab === item.tab;
  };

  const hrefFor = (item: CommsNavItem) => {
    if (item.href) return item.href;
    const params = new URLSearchParams();
    params.set("tab", item.tab!);
    for (const key of CARRIED_PARAMS) {
      const value = searchParams.get(key);
      if (value && value !== "all") params.set(key, value);
    }
    return `${COMMUNICATIONS_PATH}?${params.toString()}`;
  };

  const activeItem = ALL_ITEMS.find(isActive) ?? ALL_ITEMS[0];

  return { groups, isActive, hrefFor, activeItem, pendingKey, setPendingKey };
}

function NavList({
  nav,
  onNavigate,
}: {
  nav: ReturnType<typeof useCommsNav>;
  onNavigate?: () => void;
}) {
  const { groups, isActive, hrefFor, pendingKey, setPendingKey } = nav;
  return (
    <div className="space-y-5">
      {groups.map((group) => (
        <div key={group.label}>
          <p className="mb-1 px-2 text-[11px] font-medium uppercase leading-5 tracking-[0.06em] text-sidebar-muted">
            {group.label}
          </p>
          <ul className="space-y-0.5">
            {group.items.map((item) => {
              const routeActive = isActive(item);
              const active = pendingKey ? pendingKey === item.key : routeActive;
              const Icon = item.icon;
              const leavesModule = Boolean(item.href);
              return (
                <li key={item.key}>
                  <Link
                    href={hrefFor(item)}
                    prefetch
                    aria-current={routeActive ? "page" : undefined}
                    onClick={() => {
                      onNavigate?.();
                      if (routeActive) return;
                      setPendingKey(item.key);
                      signalNavStart();
                    }}
                    className={cn(
                      "group flex h-9 items-center gap-2.5 rounded-md px-2 text-sm outline-none transition-colors",
                      "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
                      active
                        ? "bg-brand-soft font-medium text-brand-soft-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    )}
                  >
                    <Icon
                      aria-hidden
                      strokeWidth={1.75}
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active
                          ? "text-primary"
                          : "text-sidebar-muted group-hover:text-sidebar-accent-foreground",
                      )}
                    />
                    <span className="min-w-0 flex-1 truncate">{item.label}</span>
                    {leavesModule ? (
                      <>
                        <ArrowUpRight
                          aria-hidden
                          strokeWidth={1.75}
                          className="h-3.5 w-3.5 shrink-0 text-sidebar-muted"
                        />
                        <span className="sr-only">(opens WhatsApp section)</span>
                      </>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

/** Desktop and tablet: permanent right-hand panel. Hidden below `xl`. */
export function CommunicationsSideNav({ features }: { features: Record<string, boolean> }) {
  const nav = useCommsNav(features);
  return (
    <nav aria-label="Communications sections" className="px-3 py-6">
      <NavList nav={nav} />
    </nav>
  );
}

/** Below `xl`: a section selector that opens the same navigation in a drawer. */
export function CommunicationsSectionPicker({
  features,
}: {
  features: Record<string, boolean>;
}) {
  const nav = useCommsNav(features);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const ActiveIcon = nav.activeItem.icon;

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex h-10 w-full items-center gap-2.5 rounded-md border border-border bg-card px-3 text-left text-sm shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ActiveIcon aria-hidden strokeWidth={1.75} className="h-4 w-4 shrink-0 text-primary" />
        <span className="text-muted-foreground">Section</span>
        <span className="min-w-0 flex-1 truncate font-medium text-foreground">
          {nav.activeItem.label}
        </span>
        <ChevronDown aria-hidden strokeWidth={1.75} className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>

      <dialog
        ref={dialogRef}
        aria-label="Communications sections"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="comms-drawer m-0 ml-auto h-dvh max-h-dvh w-[min(300px,86vw)] max-w-none border-l border-sidebar-border bg-sidebar p-0 text-sidebar-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
          <p className="text-sm font-semibold text-sidebar-accent-foreground">Communications</p>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close sections"
            className="grid h-8 w-8 place-items-center rounded-md text-sidebar-muted outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden strokeWidth={1.75} className="h-4 w-4" />
          </button>
        </div>
        <nav aria-label="Communications sections" className="px-3 py-4">
          <NavList nav={nav} onNavigate={() => setOpen(false)} />
        </nav>
      </dialog>
    </>
  );
}
