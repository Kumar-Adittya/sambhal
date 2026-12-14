import Link from "next/link";
import { Globe, Search } from "lucide-react";
import { Suspense } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { PortalNavDrawer, PortalSidebar } from "@/components/portal/sidebar";
import { SIDEBAR_COOKIE } from "@/components/portal/nav-config";
import { AccountSwitcher } from "@/components/portal/account-switcher";
import { HeaderAgentMenu } from "@/components/portal/header-agent-menu";
import { HeaderNotifications } from "@/components/portal/header-notifications";
import { NavProgress } from "@/components/portal/nav-progress";
import { RouteLoaderOverlay } from "@/components/portal/route-loader";
import { SoftGetForm } from "@/components/portal/soft-get-form";
import { ThemeToggle } from "@/components/portal/theme-toggle";
import { assertPathAllowed, getEffectiveModuleAccess } from "@/lib/access/acl";
import { getDealerContext } from "@/lib/session";
import { getTenantEntitlements } from "@/lib/billing/tenant-entitlements";
import { sql, sqlOne } from "@/lib/db";
import type { AgentAvailability } from "@/lib/whatsapp/agent-routing";
import PortalLoading from "./loading";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { account, profile, user } = await getDealerContext();
  const canSwitch = user.role === "super_admin";
  const switcherDealers = canSwitch
    ? await sql<{ slug: string; business_name: string | null }>(
        `select a.slug, p.business_name
         from accounts a
         left join dealer_profiles p on p.account_id = a.id
         order by coalesce(p.business_name, a.slug)`,
      )
    : [];
  const entitlements = await getTenantEntitlements(account.id);
  const modules = await getEffectiveModuleAccess({
    accountId: account.id,
    userId: user.id,
    role: user.role,
  });
  const pathname = (await headers()).get("x-sambhal-pathname") || "/portal";
  const gate = assertPathAllowed(pathname, modules);
  if (!gate.ok) redirect(gate.redirectTo);

  const presence = account.id
    ? await sqlOne<{ agent_availability: AgentAvailability }>(
        `select coalesce(agent_availability,'available') as agent_availability
         from portal_users where id=$1`,
        [user.id],
      )
    : null;
  // Sidebar preference is a plain UI cookie; reading it here means the first paint already
  // matches what the user chose (no flash and no hydration mismatch).
  const sidebarCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === "collapsed";
  const businessName = profile?.business_name || account.slug;
  const featureFlags: Record<string, boolean | number> = {};
  for (const [k, v] of Object.entries(entitlements.features || {})) {
    featureFlags[k] = v as boolean | number;
  }

  return (
    <div className="portal-shell flex min-h-screen">
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      <div className="sticky top-0 hidden h-screen shrink-0 md:block">
        <Suspense fallback={null}>
          <PortalSidebar
            businessName={businessName}
            role={user.role}
            features={featureFlags}
            modules={modules}
            initialCollapsed={sidebarCollapsed}
          />
        </Suspense>
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <Suspense fallback={null}>
              <PortalNavDrawer
                businessName={businessName}
                role={user.role}
                features={featureFlags}
                modules={modules}
              />
            </Suspense>
            <Link href="/portal" prefetch className="font-semibold tracking-tight text-foreground md:hidden">
              Sambhaal
            </Link>
            <span className="hidden truncate text-muted-foreground md:inline">
              {profile?.business_name || account.slug}
            </span>
            <span className="hidden text-muted-foreground md:inline">/</span>
            <span className="hidden truncate text-muted-foreground md:inline">
              {user.role === "super_admin" ? "Super admin" : user.name}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <SoftGetForm action="/portal/leads" role="search" className="hidden lg:block">
              <label className="flex h-9 w-64 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground shadow-xs focus-within:ring-2 focus-within:ring-ring">
                <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                <input
                  name="q"
                  placeholder="Search leads by name, phone…"
                  aria-label="Search leads"
                  className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
                />
              </label>
            </SoftGetForm>
            {canSwitch ? (
              <AccountSwitcher
                current={account.slug}
                dealers={switcherDealers.map((d) => ({
                  slug: d.slug,
                  label: d.business_name ? `${d.business_name} (${d.slug})` : d.slug,
                }))}
              />
            ) : null}
            <Link
              href={`/site/${account.slug}`}
              className="hidden h-8 items-center gap-2 rounded-md border border-border bg-card px-3 text-[13px] font-medium shadow-xs hover:bg-accent sm:inline-flex"
              target="_blank"
              prefetch={false}
            >
              <Globe className="h-4 w-4" strokeWidth={1.75} aria-hidden />
              View microsite
            </Link>
            <ThemeToggle />
            <HeaderNotifications />
            <HeaderAgentMenu
              userName={user.name || user.email}
              initialAvailability={presence?.agent_availability || "available"}
            />
          </div>
        </header>
        <main className="relative flex-1 px-4 py-6 md:px-6">
          <Suspense fallback={null}>
            <RouteLoaderOverlay />
          </Suspense>
          <Suspense fallback={<PortalLoading />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
