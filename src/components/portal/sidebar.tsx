"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
  GitCompare,
  BookOpen,
  Bot,
  Shield,
  ClipboardList,
} from "lucide-react";
import { cn } from "@/lib/utils";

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
  { href: "/portal/reports", label: "Reports", icon: BarChart3 },
  { href: "/portal/settings", label: "Settings", icon: Settings },
  { href: "/admin", label: "Super Admin", icon: Shield },
];

export function PortalSidebar({ businessName }: { businessName: string }) {
  const pathname = usePathname();
  return (
    <aside className="flex h-full w-64 flex-col bg-[var(--sidebar)] text-[var(--sidebar-ink)]">
      <div className="border-b border-white/10 px-5 py-5">
        <p className="font-display text-xl tracking-tight">Sambhal</p>
        <p className="mt-1 truncate text-xs text-white/60">{businessName}</p>
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
        {NAV.map((item) => {
          const active =
            item.href === "/portal"
              ? pathname === "/portal"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors",
                active ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4 text-xs text-white/50">
        Property dealer OS · Demo mode
      </div>
    </aside>
  );
}
