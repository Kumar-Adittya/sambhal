import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { requireSuperAdmin } from "@/lib/auth";
import { listPrices } from "@/lib/communications/pricing";
import { getPlatformMarginOverview } from "@/lib/communications/billing-reports";
import { AdminPricingForm } from "./pricing-form";

export default async function AdminCommunicationsPricingPage() {
  await requireSuperAdmin();
  const [prices, margin] = await Promise.all([listPrices(), getPlatformMarginOverview()]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-[var(--muted-foreground)]">
          Super Admin · Communications
        </p>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Provider pricing</h1>
        <p className="text-[var(--muted-foreground)]">
          Configurable price versions for SMS, Email, WhatsApp, and Voice. Seed values are not live
          provider rate guarantees — activate only after ops verification.
        </p>
        <p className="mt-2 text-sm">
          <Link href="/admin/communications-wallet" className="text-[var(--primary)] underline">
            Wallet console
          </Link>
          {" · "}
          <Link href="/admin" className="text-[var(--primary)] underline">
            Super admin home
          </Link>
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle>Messages</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">{margin.messages}</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Provider cost</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            ₹{(margin.providerCostPaise / 100).toFixed(2)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Revenue</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            ₹{(margin.revenuePaise / 100).toFixed(2)}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Margin</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-semibold">
            ₹{(margin.marginPaise / 100).toFixed(2)}
          </CardContent>
        </Card>
      </div>

      <AdminPricingForm />

      <Card>
        <CardHeader>
          <CardTitle>Price versions</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                <th className="py-2 pr-3">Channel</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Dest</th>
                <th className="py-2 pr-3">Provider</th>
                <th className="py-2 pr-3">Markup</th>
                <th className="py-2 pr-3">Tax bps</th>
                <th className="py-2 pr-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {(prices as Array<Record<string, unknown>>).map((p) => (
                <tr key={String(p.id)} className="border-b border-[var(--border)]/60">
                  <td className="py-2 pr-3">{String(p.channel)}</td>
                  <td className="py-2 pr-3">{String(p.category)}</td>
                  <td className="py-2 pr-3">{String(p.destination)}</td>
                  <td className="py-2 pr-3">{Number(p.provider_paise) / 100}</td>
                  <td className="py-2 pr-3">{Number(p.markup_paise) / 100}</td>
                  <td className="py-2 pr-3">{String(p.tax_bps)}</td>
                  <td className="py-2 pr-3">{String(p.status)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
