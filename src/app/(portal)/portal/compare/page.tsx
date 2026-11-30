import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { StatusAction } from "@/components/portal/forms";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { getComparisons, getListings } from "@/lib/queries";
import { formatDate, formatInr } from "@/lib/utils";
import { CompareForm } from "./compare-form";

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const size = spGet(sp, "size", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const [comparisons, listings] = await Promise.all([
    getComparisons(account.id),
    getListings(account.id, { activeOnly: true }),
  ]);

  const listingMap = Object.fromEntries(listings.map((l) => [l.id, l]));
  const filtered = comparisons.filter((c) => {
    if (size !== "all" && String(c.listing_ids.length) !== size) return false;
    const titles = c.listing_ids.map((id) => listingMap[id]?.title);
    return matchesQuery([c.share_token, ...titles], q);
  });
  const pageData = paginate(filtered, page, pageSize);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Comparisons</h1>
        <p className="text-[var(--muted-foreground)]">
          Build shareable 2–4 property comparison sheets. {filtered.length} matching.
        </p>
      </div>

      <ListFilters
        action="/portal/compare"
        searchParams={sp}
        searchPlaceholder="Search token or property title"
        filters={[
          {
            name: "size",
            label: "Properties compared",
            options: [
              { value: "all", label: "Any size" },
              { value: "2", label: "2 properties" },
              { value: "3", label: "3 properties" },
              { value: "4", label: "4 properties" },
            ],
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {filtered.length} of {comparisons.length} saved comparisons
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                No comparisons match these filters.
              </p>
            ) : (
              <>
                {pageData.rows.map((c) => (
                  <div key={c.id} className="rounded-lg border border-[var(--border)] p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">Share token: {c.share_token}</p>
                        <p className="text-xs text-[var(--muted-foreground)]">{formatDate(c.created_at)}</p>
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
                          <div key={id} className="rounded-md bg-[var(--muted)] p-3 text-sm">
                            <p className="font-medium">{l?.title || id}</p>
                            {l && (
                              <p className="text-[var(--muted-foreground)]">
                                {formatInr(l.price)} · {l.locality}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                <ListPagination
                  pathname="/portal/compare"
                  searchParams={sp}
                  page={pageData.page}
                  totalPages={pageData.totalPages}
                  total={pageData.total}
                  from={pageData.from}
                  to={pageData.to}
                />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create comparison</CardTitle>
          </CardHeader>
          <CardContent>
            {listings.length < 2 ? (
              <p className="text-sm text-[var(--muted-foreground)]">Need at least 2 active listings.</p>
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
