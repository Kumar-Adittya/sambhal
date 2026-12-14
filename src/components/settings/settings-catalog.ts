import {
  Building2,
  CreditCard,
  Megaphone,
  Mic2,
  Plug,
  Settings,
  Smartphone,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { PortalRole } from "@/lib/auth";
import type { SettingsSectionKey } from "@/components/portal/nav-config";

/**
 * Settings Center catalog: a map of where every existing setting already lives.
 *
 * It does not store or save anything. Each entry links to the one page that owns that
 * configuration (its existing form, API and permission checks), so the Settings Center and the
 * feature-page shortcuts always open the same source of truth. Only settings that exist in the
 * product today are listed; nothing here is a placeholder.
 */

export type SettingsEntry = {
  key: string;
  title: string;
  description: string;
  /** Existing route that owns the setting. */
  href: string;
  /** Extra words for search. */
  keywords?: string[];
  /** Entitlement key, same as the sidebar: hidden when the plan does not include it. */
  feature?: string;
  /** Only these roles see the entry (platform settings stay with Super Admin). */
  roles?: PortalRole[];
  /** How it saves today, so nobody expects a Save button that does not exist. */
  saves?: string;
  /** Overlaps worth knowing about. Documented, never silently merged. */
  note?: string;
  /** Shown inline on the Settings page itself instead of linking away. */
  inline?: boolean;
};

export type SettingsCategory = {
  key: SettingsSectionKey;
  label: string;
  description: string;
  icon: LucideIcon;
  entries: SettingsEntry[];
};

export const SETTINGS_CATEGORIES: SettingsCategory[] = [
  {
    key: "workspace",
    label: "Workspace & account",
    description: "Business profile, account details and setup.",
    icon: Settings,
    entries: [
      {
        key: "business-profile",
        title: "Business profile",
        description: "Business and owner name, contact numbers, email, city, address, map link and description.",
        href: "/portal/settings?section=workspace#business-profile",
        keywords: ["dealer", "owner", "phone", "mobile", "email", "address", "city", "maps"],
        saves: "Save button",
        inline: true,
        note: "The same fields also appear in Onboarding step 1. Both save to the same business profile.",
      },
      {
        key: "account",
        title: "Account details",
        description: "Workspace slug, product, demo flag, account status and owner email. Read-only.",
        href: "/portal/settings?section=workspace#account",
        keywords: ["slug", "status", "owner", "demo"],
        inline: true,
      },
      {
        key: "password",
        title: "Password",
        description: "Change the password used to sign in to the portal (including after a temporary password).",
        href: "/portal/settings?section=workspace#password",
        keywords: ["password", "login", "security", "temp", "reset"],
        saves: "Update password button",
        inline: true,
      },
      {
        key: "onboarding",
        title: "Onboarding wizard",
        description:
          "Six-step setup: business profile, service areas, WhatsApp, first listing, microsite and go-live. Each step can be revisited.",
        href: "/portal/onboarding",
        keywords: ["setup", "service areas", "cities", "localities", "languages", "segments"],
        saves: "Saves each step",
      },
    ],
  },
  {
    key: "whatsapp",
    label: "WhatsApp & messaging",
    description: "Connection, phone lines, templates, bot behaviour and inbox agents.",
    icon: Smartphone,
    entries: [
      {
        key: "wa-connection",
        title: "WhatsApp connection",
        description:
          "Connect with Meta (Embedded Signup), reconnect, WABA and phone number IDs, token expiry, connection test and webhook status. Secrets are masked.",
        href: "/portal/whatsapp",
        feature: "whatsapp_inbox",
        keywords: ["waba", "meta", "embedded signup", "reconnect", "webhook", "token", "cloud api", "diagnostics"],
      },
      {
        key: "team",
        title: "Team agents",
        description: "Create agent logins for WhatsApp inbox and chat handling.",
        href: "/portal/team",
        feature: "whatsapp_inbox",
        keywords: ["agent", "user", "inbox", "credentials", "staff", "team"],
        roles: ["dealer_admin", "super_admin"],
        saves: "Create agent on Team page",
      },
      {
        key: "wa-lines",
        title: "Connections & phone lines",
        description: "Every connected WhatsApp number for this workspace and its status.",
        href: "/portal/whatsapp",
        feature: "whatsapp_inbox",
        keywords: ["multiple numbers", "phone number", "lines"],
      },
      {
        key: "wa-templates",
        title: "WhatsApp templates",
        description: "Approved message templates and sync with Meta.",
        href: "/portal/whatsapp/templates",
        feature: "whatsapp_inbox",
        keywords: ["template sync", "approval", "meta templates"],
      },
      {
        key: "wa-bot",
        title: "Bot & routing",
        description:
          "Bot on/off, language, tone, instructions, agent handover, working hours and outside-hours fallback message.",
        href: "/portal/whatsapp/bot",
        feature: "whatsapp_bot",
        keywords: [
          "auto reply",
          "handover",
          "ai",
          "prompt",
          "routing",
          "working hours",
          "fallback",
          "offline",
        ],
        saves: "Save button",
      },
      {
        key: "wa-welcome",
        title: "Welcome message & lead capture toggles",
        description:
          "Welcome message, auto-replies, lead qualification, appointment booking, callback and quotation automation.",
        href: "/portal/onboarding",
        keywords: ["welcome", "auto replies", "qualification", "appointment", "callback", "quotation"],
        saves: "Onboarding step 3",
        note: "Bot & routing has its own on/off switch, stored separately from this auto-replies toggle. Kept as two settings.",
      },
    ],
  },
  {
    key: "voice",
    label: "Voice & calls",
    description: "Voice provider, IVR and runtime mode for call campaigns.",
    icon: Mic2,
    entries: [
      {
        key: "voice-settings",
        title: "Voice settings",
        description: "Runtime mode, provider credentials (masked, server-side), IVR builder and provider capabilities.",
        href: "/portal/communication/voice-settings",
        feature: "call_campaigns",
        keywords: ["exotel", "provider", "ivr", "caller id", "credentials", "runtime", "routing"],
      },
      {
        key: "voice-ops",
        title: "Voice operations (platform)",
        description: "Platform-wide voice provider administration and certification.",
        href: "/admin/communication/voice",
        roles: ["super_admin"],
        keywords: ["exotel", "certification", "provider admin"],
      },
    ],
  },
  {
    key: "campaigns",
    label: "Campaigns & marketing",
    description: "Automation rules, campaign templates and audiences.",
    icon: Megaphone,
    entries: [
      {
        key: "automations",
        title: "Automation rules",
        description: "Turn rules on or off, add rules, and review the job queue and execution log.",
        href: "/portal/automations",
        feature: "automations",
        keywords: ["journeys", "rules", "jobs", "follow-up automation"],
      },
      {
        key: "comm-templates",
        title: "Campaign templates",
        description: "Reusable SMS, email and WhatsApp message templates for campaigns.",
        href: "/portal/campaigns?tab=templates",
        keywords: ["sms", "email", "message templates"],
      },
      {
        key: "audiences",
        title: "Audiences",
        description: "Saved CRM segments used when sending campaigns.",
        href: "/portal/campaigns?tab=audiences",
        keywords: ["segments", "lists"],
      },
    ],
  },
  {
    key: "crm",
    label: "CRM & leads",
    description: "Where lead capture and follow-up behaviour is configured.",
    icon: Users,
    entries: [
      {
        key: "crm-capture",
        title: "Lead capture on WhatsApp",
        description: "Lead qualification, appointment booking and callback capture toggles for incoming chats.",
        href: "/portal/onboarding",
        keywords: ["qualification", "callbacks", "appointments", "lead source"],
        saves: "Onboarding step 3",
      },
      {
        key: "crm-automations",
        title: "Follow-up automation rules",
        description: "Rules that create follow-ups and reminders automatically.",
        href: "/portal/automations",
        feature: "automations",
        keywords: ["follow-ups", "reminders", "rules"],
      },
      {
        key: "crm-sources",
        title: "Lead sources from property portals",
        description: "Connect 99acres, Housing.com, Magicbricks, Justdial and NoBroker to bring their enquiries in as leads.",
        href: "/portal/integrations",
        feature: "portal_integrations",
        keywords: ["99acres", "housing", "magicbricks", "justdial", "nobroker", "lead source"],
      },
    ],
  },
  {
    key: "property",
    label: "Property & site visits",
    description: "Microsite, brands and the markets you serve.",
    icon: Building2,
    entries: [
      {
        key: "microsite",
        title: "Microsite",
        description: "Template, colours, hero text, sections and publish status of your property website.",
        href: "/portal/microsite",
        keywords: ["website", "template", "colours", "publish", "hero"],
        note: "Onboarding step 5 edits the same microsite settings.",
      },
      {
        key: "brands",
        title: "Brands & projects",
        description: "Brands and projects that listings and leads are grouped under.",
        href: "/portal/brands",
        feature: "multi_brand",
        keywords: ["projects", "multi brand"],
      },
      {
        key: "service-areas",
        title: "Service areas & property segments",
        description: "Business type, cities, localities, property segments and languages.",
        href: "/portal/onboarding",
        keywords: ["cities", "localities", "segments", "languages", "business type"],
        saves: "Onboarding step 2",
      },
    ],
  },
  {
    key: "billing",
    label: "Billing & wallet",
    description: "Subscription, invoices and prepaid communication credits.",
    icon: CreditCard,
    entries: [
      {
        key: "plan",
        title: "Plan & billing",
        description: "Subscription status, current plan and usage, plan comparison, payment history and invoices.",
        href: "/portal/billing",
        keywords: ["subscription", "invoice", "payment", "upgrade", "plan"],
      },
      {
        key: "credits",
        title: "Communication credits",
        description: "Prepaid wallet for SMS, email and WhatsApp messages: balance, top-up and transactions.",
        href: "/portal/campaigns?tab=credits",
        keywords: ["wallet", "top up", "balance", "transactions"],
      },
      {
        key: "admin-pricing",
        title: "Communication pricing (platform)",
        description: "Global per-message pricing.",
        href: "/admin/communications-pricing",
        roles: ["super_admin"],
        keywords: ["pricing", "rates"],
      },
      {
        key: "admin-wallet",
        title: "Communication wallets (platform)",
        description: "Credit adjustments across workspaces.",
        href: "/admin/communications-wallet",
        roles: ["super_admin"],
        keywords: ["wallet", "credits"],
      },
      {
        key: "admin-billing",
        title: "Billing console (platform)",
        description: "Subscriptions, payments and subscription requests across workspaces.",
        href: "/admin/billing",
        roles: ["super_admin"],
        keywords: ["billing", "subscriptions"],
      },
      {
        key: "admin-entitlements",
        title: "Entitlements (platform)",
        description: "Plan features and per-workspace overrides.",
        href: "/admin/entitlements",
        roles: ["super_admin"],
        keywords: ["features", "overrides", "plans"],
      },
    ],
  },
  {
    key: "integrations",
    label: "Integrations & webhooks",
    description: "Connected services, connection health and webhooks.",
    icon: Plug,
    entries: [
      {
        key: "portals",
        title: "Property portal integrations",
        description: "Connect and manage listing portals. Demo Mode uses simulated adapters only.",
        href: "/portal/integrations",
        feature: "portal_integrations",
        keywords: ["99acres", "housing", "magicbricks", "justdial", "nobroker"],
      },
      {
        key: "portal-onboarding",
        title: "Portal production onboarding",
        description: "Step-by-step checks before a portal can go live, including environment blockers.",
        href: "/portal/integrations/onboarding",
        feature: "portal_integrations",
        keywords: ["go live", "environment", "credentials"],
      },
      {
        key: "sync-monitor",
        title: "Sync monitor",
        description: "Portal connection health, token expiry alerts and dead-letter jobs.",
        href: "/portal/sync-monitor",
        feature: "portal_integrations",
        keywords: ["health", "errors", "token expiry", "reauthorise"],
      },
      {
        key: "meta-ads",
        title: "Meta Lead Ads",
        description: "Connect a Meta ad account and lead forms for the Ads manager.",
        href: "/portal/ads",
        feature: "ad_manager",
        keywords: ["facebook", "instagram", "lead forms", "oauth"],
      },
      {
        key: "wa-webhook",
        title: "WhatsApp webhook",
        description: "Webhook URL and verify-token status for WhatsApp Cloud API.",
        href: "/portal/whatsapp",
        feature: "whatsapp_inbox",
        keywords: ["webhook", "verify token", "callback url"],
      },
      {
        key: "admin-meta",
        title: "Meta platform configuration (platform)",
        description: "Platform Meta app, tenants and webhook diagnostics.",
        href: "/admin/communications/meta",
        roles: ["super_admin"],
        keywords: ["meta app", "webhooks", "tenants"],
      },
    ],
  },
];

/** Category icons for the settings shortcut chips. */
export const SETTINGS_SHORTCUT_ICON: Partial<Record<SettingsSectionKey, LucideIcon>> = {
  whatsapp: Smartphone,
  voice: Mic2,
  campaigns: Megaphone,
  crm: Users,
  property: Building2,
  billing: CreditCard,
  integrations: Plug,
  workspace: Settings,
};

export function settingsHref(section: SettingsSectionKey) {
  return `/portal/settings?section=${section}`;
}

export function isSettingsSection(v: string | undefined | null): v is SettingsSectionKey {
  return SETTINGS_CATEGORIES.some((c) => c.key === v);
}
