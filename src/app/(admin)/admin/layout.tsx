import Link from "next/link";
import { LogoutButton } from "@/components/portal/logout-button";
import { ThemeToggle } from "@/components/portal/theme-toggle";
import { requireSuperAdmin } from "@/lib/auth";
import { getCurrentAccount } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  const account = await getCurrentAccount();

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="border-b border-border bg-sidebar text-foreground">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4">
          <div>
            <p className="text-lg font-semibold tracking-tight">Sambhaal admin</p>
            <p className="text-xs text-muted-foreground">
              {user.email} · platform overview
              {account ? ` · preview tenant ${account.slug}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <Link
              href="/portal"
              className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-[13px] font-medium shadow-xs hover:bg-accent"
            >
              Dealer portal
            </Link>
            <Link href="/" className="inline-flex h-8 items-center rounded-md border border-border bg-card px-3 text-[13px] font-medium shadow-xs hover:bg-accent">
              Home
            </Link>
            <ThemeToggle />
            <LogoutButton />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
