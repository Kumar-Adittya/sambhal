import Link from "next/link";
import { LogoutButton } from "@/components/portal/logout-button";
import { requireSuperAdmin } from "@/lib/auth";
import { getCurrentAccount } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  const account = await getCurrentAccount();

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="border-b border-[var(--line)] bg-[var(--sidebar)] text-[var(--sidebar-ink)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="font-display text-xl">Sambhal Admin</p>
            <p className="text-xs text-white/60">
              {user.email} · platform overview
              {account ? ` · preview tenant ${account.slug}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link
              href="/portal"
              className="rounded-md border border-white/20 px-3 py-1.5 hover:bg-white/10"
            >
              Dealer portal
            </Link>
            <Link href="/" className="rounded-md border border-white/20 px-3 py-1.5 hover:bg-white/10">
              Home
            </Link>
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
