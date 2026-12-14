import { ALL_NAV_ITEMS, NAV_GROUPS, type NavItem } from "@/components/portal/nav-config";
import type { PortalRole } from "@/lib/auth";

export type PortalModuleDef = {
  key: string;
  label: string;
  group: string;
  href: string;
  /** Plan entitlement key that must also be on (optional). */
  feature?: string;
  /** Default when no ACL row exists for a dealer account. */
  dealerDefault: boolean;
  /** Default when no ACL row exists for an agent (and account allows it). */
  agentDefault: boolean;
};

/** Extra modules that are not top-level nav items but still need ACL. */
const EXTRA_MODULES: PortalModuleDef[] = [
  {
    key: "team",
    label: "Team agents",
    group: "WhatsApp & messaging",
    href: "/portal/team",
    feature: "whatsapp_inbox",
    dealerDefault: true,
    agentDefault: false,
  },
];

function roleAllows(item: NavItem, role: PortalRole) {
  if (!item.roles) return true;
  return item.roles.includes(role);
}

/** Portal modules managed by ACL (excludes platform /admin nav). */
export function listPortalModules(): PortalModuleDef[] {
  const out: PortalModuleDef[] = [];
  for (const group of NAV_GROUPS) {
    if (group.key === "platform") continue;
    for (const item of group.items) {
      out.push({
        key: item.key,
        label: item.label,
        group: group.label,
        href: item.href,
        feature: item.feature,
        dealerDefault: roleAllows(item, "dealer_admin"),
        agentDefault: roleAllows(item, "agent"),
      });
    }
  }
  for (const extra of EXTRA_MODULES) {
    if (!out.some((m) => m.key === extra.key)) out.push(extra);
  }
  return out;
}

export const PORTAL_MODULE_KEYS = listPortalModules().map((m) => m.key);

export function isKnownModule(key: string) {
  return PORTAL_MODULE_KEYS.includes(key);
}

/** Map a portal pathname to the controlling module key (longest href wins). */
export function moduleKeyForPath(pathname: string): string | null {
  const modules = listPortalModules();
  let best: PortalModuleDef | null = null;
  let bestLen = -1;
  for (const m of modules) {
    const path = m.href.split("?")[0] || m.href;
    const hit = pathname === path || pathname.startsWith(`${path}/`);
    if (hit && path.length > bestLen) {
      best = m;
      bestLen = path.length;
    }
  }
  // Exact dashboard
  if (pathname === "/portal" || pathname === "/portal/") return "dashboard";
  return best?.key ?? null;
}

/** Nav items that participate in ACL (same keys as modules). */
export function navModuleKey(item: Pick<NavItem, "key">) {
  return item.key;
}

export function defaultModuleMap(role: "dealer" | "agent"): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  for (const m of listPortalModules()) {
    map[m.key] = role === "dealer" ? m.dealerDefault : m.agentDefault;
  }
  return map;
}

/** All nav items flattened (for tests / tooling). */
export function allAclNavItems() {
  return ALL_NAV_ITEMS.filter((i) => !i.href.startsWith("/admin"));
}
