import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { getListings, getQrCodes } from "@/lib/queries";
import { formatDate } from "@/lib/utils";
import { QrCreateForm } from "./qr-form";

export default async function QrPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const kind = spGet(sp, "kind", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const [codes, listings] = await Promise.all([
    getQrCodes(account.id),
    getListings(account.id),
  ]);

  const filtered = codes.filter((item) => {
    if (kind !== "all" && item.kind !== kind) return false;
    return matchesQuery([item.kind, item.target_url, item.listing_title], q);
  });
  const pageData = paginate(filtered, page, pageSize);
  const kinds = Array.from(new Set(codes.map((c) => c.kind).filter(Boolean))).sort();

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">QR codes</h1>
        <p className="text-[var(--muted)]">
          Track scans from boards, cards, and ads. {filtered.length} matching.
        </p>
      </div>

      <ListFilters
        action="/portal/qr"
        searchParams={sp}
        searchPlaceholder="Search kind, URL, property"
        filters={[
          {
            name: "kind",
            label: "Kind",
            options: [
              { value: "all", label: "All kinds" },
              ...kinds.map((k) => ({ value: k, label: k })),
            ],
          },
        ]}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>
              {filtered.length} of {codes.length} codes
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {filtered.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">No QR codes match.</p>
            ) : (
              <>
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Kind</th>
                        <th>Target</th>
                        <th>Scans</th>
                        <th>Enquiries</th>
                        <th>Created</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageData.rows.map((item) => (
                        <tr key={item.id}>
                          <td>
                            <Badge tone="brand">{item.kind}</Badge>
                            {item.listing_title && (
                              <p className="mt-1 text-xs text-[var(--muted)]">
                                {item.listing_title}
                              </p>
                            )}
                          </td>
                          <td className="max-w-[220px] truncate font-mono text-xs">
                            {item.target_url}
                          </td>
                          <td>{item.scan_count}</td>
                          <td>{item.enquiry_count}</td>
                          <td>{formatDate(item.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <ListPagination
                  pathname="/portal/qr"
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
            <CardTitle>Create QR</CardTitle>
          </CardHeader>
          <CardContent>
            <QrCreateForm
              slug={account.slug}
              listings={listings.map((l) => ({ id: l.id, title: l.title }))}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
