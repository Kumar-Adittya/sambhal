"use client";

import Link from "next/link";
import { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Building2,
  Users,
  MessageSquare,
  Calendar,
  PhoneCall,
  FileText,
  Settings,
  Globe,
  BarChart3,
  QrCode,
  Megaphone,
  Target,
  GitCompare,
  BookOpen,
  Bot,
  Shield,
  ClipboardList,
  Plug,
  Share2,
  Activity,
  LineChart,
  ListChecks,
  Smartphone,
  CreditCard,
  Layers,
  Phone,
  History,
  Mic2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortalRole } from "@/lib/auth";
import { signalNavStart } from "@/components/portal/nav-progress";

type NavItem = {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: PortalRole[];
  /** Subscription entitlement key — hide setup/nav when plan does not include it. */
  feature?: string;
};

const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Overview",
    items: [
      { href: "/portal", label: "Dashboard", icon: LayoutDashboard },
      {
        href: "/portal/inbox",
        label: "WhatsApp inbox",
        icon: MessageSquare,
        feature: "whatsapp_inbox",
      },
      {
        href: "/portal/settings/integrations/whatsapp",
        label: "WhatsApp",
        icon: Smartphone,
        feature: "whatsapp_inbox",
      },
      {
        href: "/portal/whatsapp/templates",
        label: "WA templates",
        icon: FileText,
        feature: "whatsapp_inbox",
      },
      {
        href: "/portal/whatsapp/bot",
        label: "Bot Builder",
        icon: Bot,
        feature: "whatsapp_bot",
      },
      { href: "/portal/leads", label: "Leads", icon: Users },
      { href: "/portal/follow-ups", label: "Smart follow-ups", icon: ListChecks },
      { href: "/portal/visits", label: "Site visits", icon: Calendar },
      { href: "/portal/callbacks", label: "Callbacks", icon: PhoneCall },
    ],
  },
  {
    label: "Inventory",
    items: [
      { href: "/portal/properties", label: "Properties", icon: Building2 },
      { href: "/portal/brands", label: "Brands & projects", icon: Layers, feature: "multi_brand" },
      {
        href: "/portal/integrations",
        label: "Integrations",
        icon: Plug,
        feature: "portal_integrations",
      },
      {
        href: "/portal/integrations/onboarding",
        label: "Portal onboarding",
        icon: ClipboardList,
        feature: "portal_integrations",
      },
      {
        href: "/portal/distribution",
        label: "Distribution",
        icon: Share2,
        feature: "portal_integrations",
      },
      { href: "/portal/quotations", label: "Quotations", icon: FileText },
      { href: "/portal/compare", label: "Comparisons", icon: GitCompare },
      { href: "/portal/brochures", label: "Brochures", icon: BookOpen },
    ],
  },
  {
    label: "Growth",
    items: [
      { href: "/portal/microsite", label: "Microsite", icon: Globe },
      {
        href: "/portal/campaigns",
        label: "Communications",
        icon: Megaphone,
      },
      { href: "/portal/ads", label: "Ads manager", icon: Target, feature: "ad_manager" },
      { href: "/portal/qr", label: "QR codes", icon: QrCode },
      { href: "/portal/automations", label: "Automations", icon: Bot, feature: "automations" },
    ],
  },
  {
    label: "Communication",
    items: [
      {
        href: "/portal/communication/call-campaigns",
        label: "Call Campaigns",
        icon: Phone,
        feature: "call_campaigns",
      },
      {
        href: "/portal/communication/call-queue",
        label: "Agent queue",
        icon: PhoneCall,
        feature: "agent_calling",
      },
      {
        href: "/portal/communication/call-history",
        label: "Call History",
        icon: History,
        feature: "call_campaigns",
      },
      {
        href: "/portal/communication/call-reports",
        label: "Call Reports",
        icon: BarChart3,
        feature: "call_analytics",
      },
      {
        href: "/portal/communication/voice-settings",
        label: "Voice Settings",
        icon: Mic2,
        feature: "call_campaigns",
      },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/portal/reports", label: "Reports", icon: BarChart3 },
      {
        href: "/portal/portal-analytics",
        label: "Portal analytics",
        icon: LineChart,
        feature: "portal_integrations",
      },
      {
        href: "/portal/sync-monitor",
        label: "Sync monitor",
        icon: Activity,
        feature: "portal_integrations",
      },
    ],
  },
  {
    label: "Workspace",
    items: [
      { href: "/portal/billing", label: "Plan billing", icon: CreditCard },
      {
        href: "/portal/campaigns?tab=credits",
        label: "Comm credits",
        icon: Megaphone,
      },
      { href: "/portal/onboarding", label: "Onboarding", icon: ClipboardList },
      { href: "/portal/settings", label: "Settings", icon: Settings },
      { href: "/admin", label: "Super admin", icon: Shield, roles: ["super_admin"] },
      {
        href: "/admin/billing",
        label: "Billing console",
        icon: CreditCard,
        roles: ["super_admin"],
      },
      {
        href: "/admin/communications-wallet",
        label: "Comm wallet",
        icon: CreditCard,
        roles: ["super_admin"],
      },
      {
        href: "/admin/communications-pricing",
        label: "Comm pricing",
        icon: BarChart3,
        roles: ["super_admin"],
      },
      {
        href: "/admin/communication/voice",
        label: "Voice ops",
        icon: Phone,
        roles: ["super_admin"],
      },
      {
        href: "/admin/subscriptions",
        label: "Sub requests",
        icon: CreditCard,
        roles: ["super_admin"],
      },
      {
        href: "/admin/entitlements",
        label: "Entitlements",
        icon: Shield,
        roles: ["super_admin"],
      },
    ],
  },
];

function NavPendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-sidebar-primary"
      aria-hidden
    />
  );
}

function isActivePath(pathname: string, href: string) {
  if (href === "/portal") return pathname === "/portal";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function PortalSidebar({
  businessName,
  role,
  features,
}: {
  businessName: string;
  role?: PortalRole;
  /** Effective boolean entitlements (plan ⊕ overrides). */
  features?: Record<string, boolean | number>;
}) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const featureOn = (key?: string) => {
    if (!key) return true;
    if (!features) return true; // fail-open only if matrix not loaded
    const v = features[key];
    return typeof v === "number" ? v > 0 : Boolean(v);
  };

  const visible = (item: NavItem) => {
    if (item.roles && !(role && item.roles.includes(role))) return false;
    if (!featureOn(item.feature)) return false;
    return true;
  };
  const initial = businessName.trim().charAt(0).toUpperCase() || "S";

  return (
    <aside className="flex h-full w-[248px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="m-3 flex items-center gap-3 rounded-md p-2">
        <div className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-sidebar-primary text-sm font-semibold text-primary-foreground">
          {initial}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold leading-[18px] text-sidebar-accent-foreground">
            {businessName}
          </p>
          <p className="text-xs leading-4 text-sidebar-muted">Sambhaal · Dealer OS</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-3" aria-label="Portal">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter(visible);
          if (items.length === 0) return null;
          return (
            <div key={group.label} className="mt-4 first:mt-1">
              <p className="mb-1 px-2 text-xs font-medium leading-6 text-sidebar-muted">{group.label}</p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const pathActive = isActivePath(pathname, item.href);
                  const active = pendingHref ? pendingHref === item.href : pathActive;
                  const navigating = pendingHref === item.href && !pathActive;
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      prefetch
                      onClick={() => {
                        if (pathActive) return;
                        setPendingHref(item.href);
                        signalNavStart();
                      }}
                      aria-current={active ? "page" : undefined}
                      aria-busy={navigating || undefined}
                      className={cn(
                        "flex h-8 items-center gap-2 rounded-md px-2 text-sm transition-colors",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        navigating && "opacity-90",
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active && "text-sidebar-primary",
                          navigating && "animate-pulse",
                        )}
                        strokeWidth={1.75}
                      />
                      <span className="min-w-0 flex-1 truncate">{item.label}</span>
                      <NavPendingDot />
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
