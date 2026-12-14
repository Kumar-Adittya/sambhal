"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Menu, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortalRole } from "@/lib/auth";
import { signalNavStart } from "@/components/portal/nav-progress";
import {
  NAV_GROUPS,
  SIDEBAR_COOKIE,
  findActiveItem,
  itemVisible,
  type NavGroup,
  type NavItem,
} from "@/components/portal/nav-config";

type SidebarProps = {
  businessName: string;
  role?: PortalRole;
  /** Effective boolean entitlements (plan ⊕ overrides). */
  features?: Record<string, boolean | number>;
  /** Hierarchical module ACL (superadmin → dealer → agent). */
  modules?: Record<string, boolean>;
};

function NavPendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className="nav-label ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-sidebar-primary"
      aria-hidden
    />
  );
}

/** Visible groups, the active item, and a pending state that clears on any URL change. */
function usePortalNav({ role, features, modules }: Pick<SidebarProps, "role" | "features" | "modules">) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tab = searchParams.get("tab");
  const search = searchParams.toString();
  const [pendingKey, setPendingKey] = useState<string | null>(null);

  // Clear on pathname *or* query change: `?tab=` links (Communication credits, Audiences…) keep
  // the same pathname, which used to leave the clicked item highlighted.
  useEffect(() => {
    setPendingKey(null);
  }, [pathname, search]);

  const groups = useMemo<NavGroup[]>(
    () =>
      NAV_GROUPS.map((g) => ({
        ...g,
        items: g.items.filter((i) => itemVisible(i, role, features, modules)),
      })).filter((g) => g.items.length > 0),
    [role, features, modules],
  );

  const activeKey = useMemo(
    () => findActiveItem(groups.flatMap((g) => g.items), pathname, tab)?.key ?? null,
    [groups, pathname, tab],
  );

  return { groups, activeKey, pendingKey, setPendingKey };
}

type NavState = ReturnType<typeof usePortalNav>;

type TooltipState = { label: string; top: number } | null;

function NavGroups({
  nav,
  onNavigate,
  onTooltip,
}: {
  nav: NavState;
  onNavigate?: () => void;
  onTooltip?: (t: TooltipState) => void;
}) {
  const { groups, activeKey, pendingKey, setPendingKey } = nav;
  const shownKey = pendingKey ?? activeKey;

  const showTip = (item: NavItem, el: HTMLElement) => {
    if (!onTooltip) return;
    const aside = el.closest("[data-portal-sidebar]");
    // Tooltips only make sense while labels are hidden (rail).
    if (!aside || aside.getAttribute("data-rail") !== "true") return;
    const r = el.getBoundingClientRect();
    onTooltip({ label: item.label, top: r.top + r.height / 2 });
  };

  return (
    <>
      {groups.map((group) => {
        const groupActive = group.items.some((i) => i.key === shownKey);
        return (
          <div key={group.key} className="nav-group mt-4 first:mt-1">
            <p
              className={cn(
                "nav-heading mb-1 flex items-center gap-1.5 px-2 text-[11px] font-medium uppercase leading-5 tracking-[0.06em]",
                groupActive ? "text-sidebar-accent-foreground" : "text-sidebar-muted",
              )}
            >
              <span className="truncate">{group.label}</span>
              {groupActive ? (
                <span aria-hidden className="h-1 w-1 shrink-0 rounded-full bg-sidebar-primary" />
              ) : null}
            </p>
            <span aria-hidden className="nav-divider mx-auto mb-2 hidden h-px w-6 bg-sidebar-border" />
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const routeActive = item.key === activeKey;
                const active = item.key === shownKey;
                const navigating = pendingKey === item.key && !routeActive;
                const Icon = item.icon;
                return (
                  <li key={item.key}>
                    <Link
                      href={item.href}
                      prefetch
                      onClick={() => {
                        onNavigate?.();
                        onTooltip?.(null);
                        if (routeActive) return;
                        setPendingKey(item.key);
                        signalNavStart();
                      }}
                      onMouseEnter={(e) => showTip(item, e.currentTarget)}
                      onMouseLeave={() => onTooltip?.(null)}
                      onFocus={(e) => showTip(item, e.currentTarget)}
                      onBlur={() => onTooltip?.(null)}
                      aria-current={routeActive ? "page" : undefined}
                      aria-busy={navigating || undefined}
                      data-active={active || undefined}
                      className={cn(
                        "nav-link group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-sm outline-none transition-colors",
                        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-sidebar",
                        active
                          ? "bg-brand-soft font-medium text-brand-soft-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        navigating && "opacity-90",
                      )}
                    >
                      {/* Active indicator bar: stays visible in the collapsed rail. */}
                      <span
                        aria-hidden
                        className={cn(
                          "absolute -left-3 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary transition-opacity",
                          active ? "opacity-100" : "opacity-0",
                        )}
                      />
                      <Icon
                        aria-hidden
                        strokeWidth={1.75}
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active
                            ? "text-primary"
                            : "text-sidebar-muted group-hover:text-sidebar-accent-foreground",
                          navigating && "animate-pulse",
                        )}
                      />
                      <span className="nav-label min-w-0 flex-1 truncate">
                        {item.label}
                      </span>
                      <NavPendingDot />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </>
  );
}

function writeSidebarCookie(collapsed: boolean) {
  document.cookie = `${SIDEBAR_COOKIE}=${collapsed ? "collapsed" : "expanded"}; path=/; max-age=31536000; samesite=lax`;
}

/**
 * Desktop/tablet sidebar.
 * - lg+ (≥1024px): expanded (248px) or collapsed rail (68px); the choice is kept in a cookie
 *   that the portal layout reads on the server, so the first paint already matches (no flash,
 *   no hydration mismatch).
 * - md–lg (tablet): always the compact rail; the header menu button opens the full drawer.
 * - below md: hidden; the header menu button opens the drawer.
 */
export function PortalSidebar({
  businessName,
  role,
  features,
  modules,
  initialCollapsed = false,
}: SidebarProps & { initialCollapsed?: boolean }) {
  const nav = usePortalNav({ role, features, modules });
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [tooltip, setTooltip] = useState<TooltipState>(null);
  const [isLg, setIsLg] = useState(true);
  const initial = businessName.trim().charAt(0).toUpperCase() || "S";

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const sync = () => setIsLg(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const toggle = () => {
    setTooltip(null);
    setCollapsed((c) => {
      writeSidebarCookie(!c);
      return !c;
    });
  };

  const rail = collapsed || !isLg;
  const navRef = useRef<HTMLElement>(null);

  // Keep the active item in view on direct loads and refreshes (the list is longer than a laptop screen).
  useEffect(() => {
    const el = navRef.current?.querySelector<HTMLElement>('a[aria-current="page"]');
    el?.scrollIntoView({ block: "nearest" });
  }, [nav.activeKey]);

  return (
    <aside
      data-portal-sidebar
      data-collapsed={collapsed ? "true" : "false"}
      data-rail={rail ? "true" : "false"}
      className="portal-sidebar flex h-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground"
    >
      <div className="nav-brand m-3 mb-1 flex items-center gap-3 rounded-md p-2">
        <div
          className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sm font-semibold text-primary-foreground"
          title={businessName}
        >
          {initial}
        </div>
        <div className="nav-label min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-[18px] text-sidebar-accent-foreground">
            {businessName}
          </p>
          <p className="text-xs leading-4 text-sidebar-muted">Sambhaal · Dealer OS</p>
        </div>
      </div>
      <nav
        ref={navRef}
        className="flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3"
        aria-label="Portal"
        onScroll={() => setTooltip(null)}
      >
        <NavGroups nav={nav} onTooltip={setTooltip} />
      </nav>
      <div className="nav-footer hidden border-t border-sidebar-border p-3 lg:block">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="flex h-8 w-full items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-muted outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          {collapsed ? (
            <PanelLeftOpen aria-hidden strokeWidth={1.75} className="h-4 w-4 shrink-0" />
          ) : (
            <PanelLeftClose aria-hidden strokeWidth={1.75} className="h-4 w-4 shrink-0" />
          )}
          <span className="nav-label truncate">Collapse</span>
        </button>
      </div>
      {tooltip ? (
        <div
          role="presentation"
          aria-hidden
          className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-md"
          style={{ top: tooltip.top, left: 76 }}
        >
          {tooltip.label}
        </div>
      ) : null}
    </aside>
  );
}

/** Header menu button + accessible navigation drawer, used below lg (tablet and mobile). */
export function PortalNavDrawer({ businessName, role, features, modules }: SidebarProps) {
  const nav = usePortalNav({ role, features, modules });
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const search = searchParams.toString();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Close after navigation (also covers browser back/forward while open).
  useEffect(() => {
    setOpen(false);
  }, [pathname, search]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open navigation"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-md border border-border bg-card text-foreground shadow-xs outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        <Menu aria-hidden strokeWidth={1.75} className="h-4 w-4" />
      </button>
      <dialog
        ref={dialogRef}
        aria-label="Portal navigation"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
        className="portal-drawer m-0 mr-auto h-dvh max-h-dvh w-[min(288px,86vw)] max-w-none border-r border-sidebar-border bg-sidebar p-0 text-sidebar-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex h-14 items-center justify-between gap-3 border-b border-sidebar-border px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-sidebar-primary text-xs font-semibold text-primary-foreground">
              {businessName.trim().charAt(0).toUpperCase() || "S"}
            </div>
            <p className="truncate text-sm font-semibold text-sidebar-accent-foreground">{businessName}</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close navigation"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-sidebar-muted outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X aria-hidden strokeWidth={1.75} className="h-4 w-4" />
          </button>
        </div>
        <nav aria-label="Portal" className="drawer-nav overflow-y-auto px-3 pb-6 pt-3" style={{ maxHeight: "calc(100dvh - 3.5rem)" }}>
          <NavGroups nav={nav} onNavigate={() => setOpen(false)} />
        </nav>
      </dialog>
    </>
  );
}
