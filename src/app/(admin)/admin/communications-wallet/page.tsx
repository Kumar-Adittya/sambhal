import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ensureSeeded } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/auth";
import { formatPaise } from "@/lib/communications/money";
import {
  getAdminWalletPlatformTotals,
  getWalletSummary,
  listWalletTransactions,
  searchDealerWallets,
} from "@/lib/communications/wallet";
import { sqlOne } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";
import { ApiForm } from "@/components/portal/forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function AdminCommunicationsWalletPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  await requireSuperAdmin();
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const accountSlug = typeof sp.account_slug === "string" ? sp.account_slug : "";
  const type = typeof sp.type === "string" ? sp.type : "";
  const from = typeof sp.from === "string" ? sp.from : "";
  const to = typeof sp.to === "string" ? sp.to : "";

  const [platform, dealers] = await Promise.all([
    getAdminWalletPlatformTotals(),
    searchDealerWallets({ q, limit: 80 }),
  ]);

  const selected = accountSlug
    ? await sqlOne<{ id: string; slug: string; name: string }>(
        `select id, slug, name from accounts where slug = $1`,
        [accountSlug],
      )
    : null;
  const summary = selected ? await getWalletSummary(selected.id) : null;
  const transactions = selected
    ? await listWalletTransactions(selected.id, {
        limit: 100,
        type: type || null,
        from: from || null,
        to: to || null,
      })
    : [];

  const exportHref = selected
    ? `/api/admin/communications/wallet?account_slug=${encodeURIComponent(selected.slug)}&format=csv${
        type ? `&type=${encodeURIComponent(type)}` : ""
      }${from ? `&from=${encodeURIComponent(from)}` : ""}${to ? `&to=${encodeURIComponent(to)}` : ""}`
    : null;

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Communication credits</h1>
          <p className="text-[var(--muted-foreground)]">
            Admin-managed prepaid messaging balances. These adjustments are ledger credits — not
            Razorpay cash receipts or GST invoices. Self-serve Razorpay top-up is deferred.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <Link href="/admin/billing" className="text-[var(--primary)] underline">
            Billing console
          </Link>
          <Link href="/admin" className="text-[var(--primary)] underline">
            ← Accounts
          </Link>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Dealers with wallets", platform.dealersWithWallets],
          ["Outstanding credits", formatPaise(platform.outstandingPaise)],
          ["Credits issued", formatPaise(platform.creditsIssuedPaise)],
          ["Credits consumed", formatPaise(platform.creditsConsumedPaise)],
          ["Manual adjustments", platform.manualAdjustments],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-[var(--muted-foreground)]">
                {label}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-2xl font-semibold">{value}</CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Search dealers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form className="flex flex-wrap gap-2" method="get">
              <Input name="q" defaultValue={q} placeholder="Slug or name" className="max-w-xs" />
              <button type="submit" className="rounded-md bg-[var(--primary)] px-3 py-2 text-sm text-white">
                Search
              </button>
            </form>
            <div className="table-wrap max-h-80 overflow-auto">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Dealer</th>
                    <th>Slug</th>
                    <th>Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {dealers.map((d) => (
                    <tr key={d.account_id}>
                      <td className="text-sm">{d.name}</td>
                      <td>
                        <Link
                          href={`/admin/communications-wallet?account_slug=${encodeURIComponent(d.slug)}`}
                          className="text-[var(--primary)] underline"
                        >
                          {d.slug}
                        </Link>
                      </td>
                      <td>{formatPaise(Number(d.balance_paise))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Adjust credits</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-[var(--muted-foreground)]">
              Super admin only. Positive amount credits; choose Debit to deduct. Cannot go below
              zero. Requires confirmation. Does not create a payment receipt or invoice.
            </p>
            <ApiForm
              action="/api/admin/communications/wallet"
              submitLabel="Apply adjustment"
              className="grid gap-3 sm:grid-cols-2"
            >
              <div className="space-y-1.5">
                <Label htmlFor="account_slug">Account slug</Label>
                <Input
                  id="account_slug"
                  name="account_slug"
                  defaultValue={selected?.slug || ""}
                  placeholder="aura-estates"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="transaction_type">Transaction type</Label>
                <select
                  id="transaction_type"
                  name="transaction_type"
                  className="flex h-10 w-full rounded-md border border-[var(--border)] bg-transparent px-3 text-sm"
                  defaultValue="credit"
                >
                  <option value="credit">Credit (add)</option>
                  <option value="debit">Debit (deduct)</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="amount_inr">Amount (INR)</Label>
                <Input id="amount_inr" name="amount_inr" type="number" step="0.01" min="0.01" required />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="reference_id">Reference ID</Label>
                <Input id="reference_id" name="reference_id" placeholder="PO / ticket / offline ref" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="wallet_reason">Reason</Label>
                <Input id="wallet_reason" name="reason" required placeholder="Pilot grant / correction" />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="idempotency_key">Idempotency key (optional)</Label>
                <Input id="idempotency_key" name="idempotency_key" placeholder="Unique key to prevent duplicates" />
              </div>
              <div className="flex items-center gap-2 sm:col-span-2">
                <input id="confirm" name="confirm" type="checkbox" value="true" required />
                <Label htmlFor="confirm">
                  I confirm this admin credit adjustment (no payment receipt / GST invoice)
                </Label>
              </div>
            </ApiForm>
          </CardContent>
        </Card>
      </div>

      {selected && summary && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                {selected.name}{" "}
                <Badge className="ml-2">{selected.slug}</Badge>
              </CardTitle>
              <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                Balance {formatPaise(summary.balancePaise)} · Issued{" "}
                {formatPaise(summary.creditsIssuedPaise)} · Campaign spend{" "}
                {formatPaise(summary.campaignSpendPaise)}
              </p>
            </div>
            {exportHref && (
              <a href={exportHref} className="text-sm text-[var(--primary)] underline">
                Export statement (CSV)
              </a>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <form className="flex flex-wrap items-end gap-2" method="get">
              <input type="hidden" name="account_slug" value={selected.slug} />
              <div className="space-y-1">
                <Label htmlFor="type">Type</Label>
                <select
                  id="type"
                  name="type"
                  defaultValue={type}
                  className="flex h-10 rounded-md border border-[var(--border)] bg-transparent px-3 text-sm"
                >
                  <option value="">All</option>
                  <option value="credit">credit</option>
                  <option value="adjustment">adjustment</option>
                  <option value="reserve">reserve</option>
                  <option value="release">release</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="from">From</Label>
                <Input id="from" name="from" type="date" defaultValue={from} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="to">To</Label>
                <Input id="to" name="to" type="date" defaultValue={to} />
              </div>
              <button type="submit" className="rounded-md bg-[var(--primary)] px-3 py-2 text-sm text-white">
                Filter
              </button>
            </form>

            {summary.campaignSpend.length > 0 && (
              <div>
                <h3 className="mb-2 text-sm font-medium">Campaign usage</h3>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Campaign</th>
                        <th>Channel</th>
                        <th>Spent</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.campaignSpend.map((row) => (
                        <tr key={row.campaign_id}>
                          <td className="text-sm">{row.campaign_name || row.campaign_id}</td>
                          <td>
                            <Badge>{row.channel || "—"}</Badge>
                          </td>
                          <td>{formatPaise(Number(row.spent_paise))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>When</th>
                    <th>Type</th>
                    <th>Amount</th>
                    <th>Balance after</th>
                    <th>Reason</th>
                    <th>Admin</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="text-sm text-[var(--muted-foreground)]">
                        No transactions for this filter.
                      </td>
                    </tr>
                  ) : (
                    transactions.map((row) => (
                      <tr key={row.id}>
                        <td className="text-sm">{formatDateTime(String(row.created_at))}</td>
                        <td>
                          <Badge>{row.type}</Badge>
                        </td>
                        <td>{formatPaise(Number(row.amount_paise))}</td>
                        <td>{formatPaise(Number(row.balance_after_paise))}</td>
                        <td className="text-sm">{row.reason}</td>
                        <td className="text-xs text-[var(--muted-foreground)]">
                          {row.actor_user_id ? `${row.actor_user_id.slice(0, 8)}…` : "—"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
