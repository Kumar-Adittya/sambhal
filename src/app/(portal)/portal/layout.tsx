import Link from "next/link";
import { Globe, Search } from "lucide-react";
import { Suspense } from "react";
import { PortalSidebar } from "@/components/portal/sidebar";
import { AccountSwitcher } from "@/components/portal/account-switcher";
import { LogoutButton } from "@/components/portal/logout-button";
import { NavProgress } from "@/components/portal/nav-progress";
import { ThemeToggle } from "@/components/portal/theme-toggle";
import { getDealerContext } from "@/lib/session";
import { getTenantEntitlements } from "@/lib/billing/tenant-entitlements";
import PortalLoading from "./loading";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { account, profile, user } = await getDealerContext();
  const canSwitch = user.role === "super_admin";
  const entitlements = await getTenantEntitlements(account.id);
  const featureFlags: Record<string, boolean | number> = {};
  for (const [k, v] of Object.entries(entitlements.features || {})) {
    featureFlags[k] = v as boolean | number;
  }

  return (
    <div className="portal-shell flex min-h-screen">
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      <div className="sticky top-0 hidden h-screen md:block">
        <PortalSidebar
          businessName={profile?.business_name || account.slug}
          role={user.role}
          features={featureFlags}
        />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-background/90 px-4 backdrop-blur md:px-6">
          <div className="flex min-w-0 items-center gap-2 text-sm">
            <Link href="/portal" prefetch className="font-semibold tracking-tight text-foreground md:hidden">
              Sambhal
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
            <form action="/portal/leads" method="get" role="search" className="hidden lg:block">
              <label className="flex h-9 w-64 items-center gap-2 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground shadow-xs focus-within:ring-2 focus-within:ring-ring">
                <Search className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden />
                <input
                  name="q"
                  placeholder="Search leads by name, phone…"
                  aria-label="Search leads"
                  className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
                />
              </label>
            </form>
            {canSwitch ? <AccountSwitcher current={account.slug} /> : null}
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
            <LogoutButton />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 md:px-6">
          {account.is_demo ? (
            <div
              role="status"
              className="mb-4 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-foreground"
            >
              <strong className="font-semibold">Demo tenant</strong>
              {" — "}
              Sample inventory and contacts are fictional. WhatsApp, Meta, portal publish, and
              payments stay simulated. Do not use real customer data here.
            </div>
          ) : null}
          <Suspense fallback={<PortalLoading />}>{children}</Suspense>
        </main>
      </div>
    </div>
  );
}
