import Link from "next/link";
import { PortalSidebar } from "@/components/portal/sidebar";
import { AccountSwitcher } from "@/components/portal/account-switcher";
import { LogoutButton } from "@/components/portal/logout-button";
import { getDealerContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { account, profile, user } = await getDealerContext();
  const canSwitch = user.role === "super_admin";

  return (
    <div className="portal-shell flex min-h-screen">
      <div className="sticky top-0 hidden h-screen md:block">
        <PortalSidebar businessName={profile?.business_name || account.slug} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--line)] bg-white/85 px-4 py-3 backdrop-blur md:px-6">
          <div className="md:hidden">
            <Link href="/portal" className="font-display text-lg text-[var(--brand)]">
              Sambhal
            </Link>
          </div>
          <div className="hidden text-sm text-[var(--muted)] md:block">
            {user.role === "super_admin" ? (
              <>Super admin viewing dealer · {user.email}</>
            ) : (
              <>
                Dealer admin · {user.name} · tenant{" "}
                <span className="font-mono text-xs">{account.slug}</span>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canSwitch ? <AccountSwitcher current={account.slug} /> : null}
            <Link
              href={`/site/${account.slug}`}
              className="rounded-md border border-[var(--line)] px-3 py-1.5 text-sm hover:bg-[var(--surface-2)]"
              target="_blank"
            >
              View microsite
            </Link>
            {user.role === "super_admin" ? (
              <Link
                href="/admin"
                className="rounded-md border border-[var(--line)] px-3 py-1.5 text-sm hover:bg-[var(--surface-2)]"
              >
                Admin
              </Link>
            ) : null}
            <LogoutButton />
          </div>
        </header>
        <main className="flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
