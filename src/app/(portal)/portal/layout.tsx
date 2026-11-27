import Link from "next/link";
import { PortalSidebar } from "@/components/portal/sidebar";
import { AccountSwitcher } from "@/components/portal/account-switcher";
import { getDealerContext } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { account, profile } = await getDealerContext();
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
            Dealer workspace · sample data until Supabase is connected
          </div>
          <div className="flex items-center gap-3">
            <AccountSwitcher current={account.slug} />
            <Link
              href={`/site/${account.slug}`}
              className="rounded-md border border-[var(--line)] px-3 py-1.5 text-sm hover:bg-[var(--surface-2)]"
              target="_blank"
            >
              View microsite
            </Link>
          </div>
        </header>
        <main className="flex-1 px-4 py-5 md:px-6 md:py-6">{children}</main>
      </div>
    </div>
  );
}
