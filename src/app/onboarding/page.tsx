import Link from "next/link";
import { redirect } from "next/navigation";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getOptionalDealerContext } from "@/lib/session";
import { listPublicPlans } from "@/lib/billing/plans";
import { PublicOnboardingWizard } from "./wizard";

export const dynamic = "force-dynamic";

export default async function PublicOnboardingPage() {
  await ensureSeeded();
  const { account, profile, user } = await getOptionalDealerContext();
  if (!user || !account) redirect("/register");

  const plans = await listPublicPlans();
  const wa = await sqlOne<{ display_number: string | null; welcome_message: string | null }>(
    `select display_number, welcome_message from account_wa where account_id=$1`,
    [account.id],
  );

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="mx-auto flex max-w-3xl items-center justify-between px-5 py-5">
        <Link href="/" className="text-xl font-semibold">
          Sambhaal
        </Link>
        <Link href="/portal" className="text-sm text-[var(--primary)]">
          Skip to portal
        </Link>
      </header>
      <main className="mx-auto max-w-3xl px-5 pb-16">
        <h1 className="font-display text-3xl">Dealer onboarding</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Finish your agency profile, pick a plan, and activate billing. Step{" "}
          {profile?.onboarding_step || 1} of 11.
        </p>
        <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-5">
          <PublicOnboardingWizard
            initialStep={profile?.onboarding_step || 1}
            profile={{
              business_name: profile?.business_name || "",
              owner_name: profile?.owner_name || "",
              mobile: profile?.mobile || "",
              email: profile?.email || account.owner_email || "",
              business_address: profile?.business_address || "",
              city: profile?.city || "",
              state: (profile as { state?: string } | null)?.state || "",
              logo_url: profile?.logo_url || "",
            }}
            slug={account.slug}
            wa={{
              display_number: wa?.display_number || "",
              welcome_message: wa?.welcome_message || "",
            }}
            plans={plans.map((p) => ({
              code: p.code,
              name: p.name,
              description: p.description,
              price_inr_monthly: Number(p.price_inr_monthly),
              price_inr_yearly: Number(p.price_inr_yearly),
              is_custom: p.is_custom,
            }))}
          />
        </div>
      </main>
    </div>
  );
}
