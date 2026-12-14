import {
  Activity,
  BarChart3,
  BookOpen,
  Bot,
  Building2,
  Calendar,
  ClipboardCheck,
  ClipboardList,
  CreditCard,
  FileText,
  GitCompare,
  Globe,
  History,
  Landmark,
  Layers,
  LayoutDashboard,
  LineChart,
  ListChecks,
  Megaphone,
  MessageSquare,
  MessagesSquare,
  Mic2,
  Phone,
  PhoneCall,
  PhoneIncoming,
  Plug,
  QrCode,
  ReceiptIndianRupee,
  Settings,
  Share2,
  Shield,
  ShieldCheck,
  Smartphone,
  Target,
  Users,
  UsersRound,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import type { PortalRole } from "@/lib/auth";

/**
 * Single source of truth for the portal's main navigation.
 *
 * Every entry points at a route that already exists. Labels, groups and icons are presentation
 * only: routes, entitlement keys (`feature`) and role gates are copied unchanged from the
 * previous sidebar, so visibility and permissions behave exactly as before. Pages still enforce
 * their own server-side checks; hiding a link here is never the security boundary.
 */

/** Settings Center category keys. Shared with `components/settings/settings-catalog.ts`. */
export type SettingsSectionKey =
  | "whatsapp"
  | "voice"
  | "campaigns"
  | "crm"
  | "property"
  | "billing"
  | "integrations"
  | "workspace";

export type NavItem = {
  /** Stable id, also used for pending/active state. */
  key: string;
  label: string;
  icon: LucideIcon;
  /** Existing route. Never invent one here. */
  href: string;
  /** Only shown to these roles (unchanged from the old sidebar). */
  roles?: PortalRole[];
  /** Subscription entitlement key: hidden when the plan does not include it. */
  feature?: string;
  /**
   * How the current URL selects this item:
   * - "prefix" (default): the route and everything below it (`/portal/leads/123`).
   * - "exact": only the route itself, so `/portal/whatsapp` does not light up on
   *   `/portal/whatsapp/templates`.
   * When several items match, the longest `href` wins, so nested routes never double-highlight.
   */
  match?: "prefix" | "exact";
  /**
   * For views that live on one page behind `?tab=` (the Communications page): the tab values
   * that select this item. The base path must match exactly.
   */
  tabs?: string[];
  /** Other existing routes that belong to this item (for example an alias that redirects here). */
  aliases?: string[];
  /** Settings Center section that owns this feature's configuration. */
  settings?: SettingsSectionKey;
};

export type NavGroup = { key: string; label: string; items: NavItem[] };

export const COMMUNICATIONS_BASE = "/portal/campaigns";

export const NAV_GROUPS: NavGroup[] = [
  {
    key: "overview",
    label: "Overview",
    items: [
      {
        key: "dashboard",
        href: "/portal",
        label: "Dashboard",
        icon: LayoutDashboard,
        match: "exact",
        roles: ["dealer_admin", "super_admin"],
      },
    ],
  },
  {
    key: "crm",
    label: "Property & CRM",
    items: [
      { key: "leads", href: "/portal/leads", label: "Leads", icon: Users, settings: "crm" },
      { key: "follow-ups", href: "/portal/follow-ups", label: "Smart follow-ups", icon: ListChecks, settings: "crm" },
      {
        key: "properties",
        href: "/portal/properties",
        label: "Properties",
        icon: Building2,
        settings: "property",
        roles: ["dealer_admin", "super_admin"],
      },
      { key: "visits", href: "/portal/visits", label: "Site visits", icon: Calendar, settings: "property" },
      { key: "callbacks", href: "/portal/callbacks", label: "Callbacks", icon: PhoneIncoming },
      {
        key: "quotations",
        href: "/portal/quotations",
        label: "Quotations",
        icon: FileText,
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "compare",
        href: "/portal/compare",
        label: "Comparisons",
        icon: GitCompare,
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "brochures",
        href: "/portal/brochures",
        label: "Brochures",
        icon: BookOpen,
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "brands",
        href: "/portal/brands",
        label: "Brands & projects",
        icon: Layers,
        feature: "multi_brand",
        settings: "property",
        roles: ["dealer_admin", "super_admin"],
      },
    ],
  },
  {
    key: "whatsapp",
    label: "WhatsApp & messaging",
    items: [
      {
        key: "inbox",
        href: "/portal/inbox",
        label: "WhatsApp inbox",
        icon: MessageSquare,
        feature: "whatsapp_inbox",
        settings: "whatsapp",
      },
      {
        key: "whatsapp",
        // Was /portal/settings/integrations/whatsapp, which only redirects here.
        href: "/portal/whatsapp",
        aliases: ["/portal/settings/integrations/whatsapp"],
        match: "exact",
        label: "WhatsApp",
        icon: Smartphone,
        feature: "whatsapp_inbox",
        settings: "whatsapp",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "wa-templates",
        href: "/portal/whatsapp/templates",
        label: "WhatsApp templates",
        icon: MessagesSquare,
        feature: "whatsapp_inbox",
        settings: "whatsapp",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "bot",
        href: "/portal/whatsapp/bot",
        label: "Bot Builder",
        icon: Bot,
        feature: "whatsapp_bot",
        settings: "whatsapp",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "campaigns",
        href: COMMUNICATIONS_BASE,
        tabs: ["overview", "campaigns", "messages"],
        label: "Campaigns",
        icon: Megaphone,
        settings: "campaigns",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "audiences",
        href: `${COMMUNICATIONS_BASE}?tab=audiences`,
        tabs: ["audiences"],
        label: "Audiences",
        icon: UsersRound,
        settings: "campaigns",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "templates",
        href: `${COMMUNICATIONS_BASE}?tab=templates`,
        tabs: ["templates"],
        label: "Templates",
        icon: FileText,
        settings: "campaigns",
        roles: ["dealer_admin", "super_admin"],
      },
    ],
  },
  {
    key: "voice",
    label: "Voice communication",
    items: [
      {
        key: "call-campaigns",
        href: "/portal/communication/call-campaigns",
        label: "Call campaigns",
        icon: Phone,
        feature: "call_campaigns",
        settings: "voice",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "call-queue",
        href: "/portal/communication/call-queue",
        label: "Agent queue",
        icon: PhoneCall,
        feature: "agent_calling",
        settings: "voice",
      },
      {
        key: "call-history",
        href: "/portal/communication/call-history",
        label: "Call history",
        icon: History,
        feature: "call_campaigns",
        settings: "voice",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "call-reports",
        href: "/portal/communication/call-reports",
        label: "Call reports",
        icon: BarChart3,
        roles: ["dealer_admin", "super_admin"],
        feature: "call_analytics",
        settings: "voice",
      },
      {
        key: "voice-settings",
        href: "/portal/communication/voice-settings",
        label: "Voice settings",
        icon: Mic2,
        feature: "call_campaigns",
        settings: "voice",
        roles: ["dealer_admin", "super_admin"],
      },
    ],
  },
  {
    key: "marketing",
    label: "Marketing & growth",
    items: [
      {
        key: "microsite",
        href: "/portal/microsite",
        label: "Microsite",
        icon: Globe,
        settings: "property",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "ads",
        href: "/portal/ads",
        label: "Ads manager",
        icon: Target,
        feature: "ad_manager",
        settings: "integrations",
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "qr",
        href: "/portal/qr",
        label: "QR codes",
        icon: QrCode,
        roles: ["dealer_admin", "super_admin"],
      },
      {
        key: "automations",
        href: "/portal/automations",
        label: "Automations",
        icon: Workflow,
        feature: "automations",
        settings: "campaigns",
        roles: ["dealer_admin", "super_admin"],
      },
    ],
  },
  {
    key: "portals",
    label: "Property portals",
    items: [
      {
        key: "integrations",
        href: "/portal/integrations",
        label: "Portal integrations",
        icon: Plug,
        feature: "portal_integrations",
        settings: "integrations",
      },
      {
        key: "portal-onboarding",
        href: "/portal/integrations/onboarding",
        label: "Portal onboarding",
        icon: ClipboardCheck,
        feature: "portal_integrations",
        settings: "integrations",
      },
      {
        key: "distribution",
        href: "/portal/distribution",
        label: "Distribution",
        icon: Share2,
        feature: "portal_integrations",
      },
      {
        key: "sync-monitor",
        href: "/portal/sync-monitor",
        label: "Sync monitor",
        icon: Activity,
        feature: "portal_integrations",
        settings: "integrations",
      },
    ],
  },
  {
    key: "insights",
    label: "Insights & analytics",
    items: [
      { key: "reports", href: "/portal/reports", label: "Reports", icon: BarChart3 },
      {
        key: "portal-analytics",
        href: "/portal/portal-analytics",
        label: "Portal analytics",
        icon: LineChart,
        feature: "portal_integrations",
      },
    ],
  },
  {
    key: "workspace",
    label: "Workspace & billing",
    items: [
      { key: "billing", href: "/portal/billing", label: "Plan & billing", icon: CreditCard, settings: "billing" },
      {
        key: "credits",
        href: `${COMMUNICATIONS_BASE}?tab=credits`,
        tabs: ["credits"],
        label: "Communication credits",
        icon: Wallet,
        settings: "billing",
      },
      { key: "onboarding", href: "/portal/onboarding", label: "Onboarding", icon: ClipboardList, settings: "workspace" },
      { key: "settings", href: "/portal/settings", label: "Settings", icon: Settings },
    ],
  },
  {
    key: "platform",
    label: "Platform admin",
    items: [
      { key: "admin", href: "/admin", label: "Super admin", icon: Shield, roles: ["super_admin"], match: "exact" },
      { key: "admin-billing", href: "/admin/billing", label: "Billing console", icon: Landmark, roles: ["super_admin"] },
      {
        key: "admin-wallet",
        href: "/admin/communications-wallet",
        label: "Comm wallet",
        icon: Wallet,
        roles: ["super_admin"],
      },
      {
        key: "admin-pricing",
        href: "/admin/communications-pricing",
        label: "Comm pricing",
        icon: ReceiptIndianRupee,
        roles: ["super_admin"],
      },
      { key: "admin-voice", href: "/admin/communication/voice", label: "Voice ops", icon: Phone, roles: ["super_admin"] },
      {
        key: "admin-subscriptions",
        href: "/admin/subscriptions",
        label: "Sub requests",
        icon: CreditCard,
        roles: ["super_admin"],
      },
      {
        key: "admin-entitlements",
        href: "/admin/entitlements",
        label: "Entitlements",
        icon: ShieldCheck,
        roles: ["super_admin"],
      },
      {
        key: "admin-access",
        href: "/admin/access",
        label: "Module access",
        icon: Shield,
        roles: ["super_admin"],
      },
    ],
  },
];

export const ALL_NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

/** Path part of an href (drops `?tab=`). */
export function hrefPath(href: string) {
  const i = href.indexOf("?");
  return i === -1 ? href : href.slice(0, i);
}

/** Same tab resolution as the Communications page: default overview, legacy `messages` → campaigns. */
export function resolveCommunicationsTab(raw: string | null | undefined) {
  return raw || "overview";
}

/** Entitlement check used by the sidebar. Fails open only when the matrix was not loaded. */
export function featureEnabled(features: Record<string, boolean | number> | undefined, key?: string) {
  if (!key) return true;
  if (!features) return true;
  const v = features[key];
  return typeof v === "number" ? v > 0 : Boolean(v);
}

export function itemVisible(
  item: NavItem,
  role: PortalRole | undefined,
  features: Record<string, boolean | number> | undefined,
  modules?: Record<string, boolean>,
) {
  if (item.roles && !(role && item.roles.includes(role))) return false;
  if (modules && item.key in modules && !modules[item.key]) return false;
  return featureEnabled(features, item.feature);
}

/** Specificity of a match for one item, or -1 when the URL does not select it. */
function matchScore(item: NavItem, pathname: string, tab: string | null) {
  const path = hrefPath(item.href);
  if (item.tabs) {
    if (pathname !== path) return -1;
    return item.tabs.includes(resolveCommunicationsTab(tab)) ? path.length + 1 : -1;
  }
  const candidates = [path, ...(item.aliases ?? [])];
  let best = -1;
  for (const p of candidates) {
    const hit = item.match === "exact" ? pathname === p : pathname === p || pathname.startsWith(`${p}/`);
    if (hit) best = Math.max(best, p.length);
  }
  return best;
}

/**
 * The one item the current URL selects, among `items`. The most specific match wins, so
 * `/portal/integrations/onboarding` selects Portal onboarding (not Portal integrations too), and
 * `/portal/leads/abc` selects Leads.
 */
export function findActiveItem(items: NavItem[], pathname: string, tab: string | null) {
  let best: NavItem | null = null;
  let bestScore = -1;
  for (const item of items) {
    const s = matchScore(item, pathname, tab);
    if (s > bestScore) {
      best = item;
      bestScore = s;
    }
  }
  return best;
}

/** Cookie that remembers the desktop sidebar state. Read on the server to avoid a hydration flash. */
export const SIDEBAR_COOKIE = "sambhaal-sidebar";
