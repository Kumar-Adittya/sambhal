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
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { PortalRole } from "@/lib/auth";
import { signalNavStart } from "@/components/portal/nav-progress";

const NAV = [
  { href: "/portal", label: "Dashboard", icon: LayoutDashboard },
  { href: "/portal/onboarding", label: "Onboarding", icon: ClipboardList },
  { href: "/portal/properties", label: "Inventory", icon: Building2 },
  { href: "/portal/leads", label: "Leads CRM", icon: Users },
  { href: "/portal/inbox", label: "WhatsApp Inbox", icon: MessageSquare },
  { href: "/portal/automations", label: "Automations", icon: Bot },
  { href: "/portal/visits", label: "Site Visits", icon: Calendar },
  { href: "/portal/callbacks", label: "Callbacks", icon: PhoneCall },
  { href: "/portal/quotations", label: "Quotations", icon: FileText },
  { href: "/portal/microsite", label: "Microsite", icon: Globe },
  { href: "/portal/compare", label: "Comparisons", icon: GitCompare },
  { href: "/portal/brochures", label: "Brochures", icon: BookOpen },
  { href: "/portal/qr", label: "QR Codes", icon: QrCode },
  { href: "/portal/campaigns", label: "Campaigns", icon: Megaphone },
  { href: "/portal/ads", label: "Ads Manager", icon: Target },
  { href: "/portal/reports", label: "Reports", icon: BarChart3 },
  { href: "/portal/settings", label: "Settings", icon: Settings },
  { href: "/admin", label: "Super Admin", icon: Shield, roles: ["super_admin"] as PortalRole[] },
];

function NavPendingDot() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span
      className="ml-auto h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-white"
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
}: {
  businessName: string;
  role?: PortalRole;
}) {
  const pathname = usePathname();
  const [pendingHref, setPendingHref] = useState<string | null>(null);

  useEffect(() => {
    setPendingHref(null);
  }, [pathname]);

  const items = NAV.filter((item) => {
    if (!item.roles) return true;
    return role ? item.roles.includes(role) : false;
  });

  return (
    <aside className="flex h-full w-64 flex-col bg-[var(--nav)] text-[var(--nav-ink)]">
      <div className="border-b border-[var(--nav-border)] px-5 py-5">
        <p className="font-display text-xl tracking-tight">Sambhal</p>
        <p className="mt-1 truncate text-xs text-[var(--nav-muted)]">{businessName}</p>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4" aria-label="Portal">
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
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                active
                  ? "bg-[var(--nav-active)] font-medium text-white shadow-sm"
                  : "text-[var(--nav-muted)] hover:bg-[var(--nav-hover)] hover:text-white",
                navigating && "opacity-90",
              )}
            >
              <Icon className={cn("h-4 w-4 shrink-0", navigating && "animate-pulse")} />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              <NavPendingDot />
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-[var(--nav-border)] p-4 text-xs text-[var(--nav-muted)]">
        Property dealer OS · Demo mode
      </div>
    </aside>
  );
}
