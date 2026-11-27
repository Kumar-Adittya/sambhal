import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getDealerContext } from "@/lib/session";
import { getComparisons, getListings } from "@/lib/queries";
import { formatDate, formatInr } from "@/lib/utils";
import { CompareForm } from "./compare-form";
import { StatusAction } from "@/components/portal/forms";

export default async function ComparePage() {
  const { account } = await getDealerContext();
  const [comparisons, listings] = await Promise.all([
    getComparisons(account.id),
    getListings(account.id, { activeOnly: true }),
  ]);

  const listingMap = Object.fromEntries(listings.map((l) => [l.id, l]));

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">Comparisons</h1>
        <p className="text-[var(--muted)]">Build shareable 2–4 property comparison sheets.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{comparisons.length} saved comparisons</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {comparisons.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">
                No comparisons yet. Pick properties on the right.
              </p>
            ) : (
              comparisons.map((c) => (
                <div key={c.id} className="rounded-lg border border-[var(--line)] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium">Share token: {c.share_token}</p>
                      <p className="text-xs text-[var(--muted)]">{formatDate(c.created_at)}</p>
                    </div>
                    <StatusAction
                      action="/api/compare"
                      method="DELETE"
                      body={{ id: c.id }}
                      label="Delete"
                      variant="outline"
                    />
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {c.listing_ids.map((id) => {
                      const l = listingMap[id];
                      return (
                        <div key={id} className="rounded-md bg-[var(--surface-2)] p-3 text-sm">
                          <p className="font-medium">{l?.title || id}</p>
                          {l && (
                            <p className="text-[var(--muted)]">
                              {formatInr(l.price)} · {l.locality}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create comparison</CardTitle>
          </CardHeader>
          <CardContent>
            {listings.length < 2 ? (
              <p className="text-sm text-[var(--muted)]">Need at least 2 active listings.</p>
            ) : (
              <CompareForm
                listings={listings.map((l) => ({
                  id: l.id,
                  title: l.title,
                  price: l.price,
                  locality: l.locality,
                }))}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
