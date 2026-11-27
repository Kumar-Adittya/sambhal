import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { BrochureActions } from "@/components/portal/brochure-actions";
import { ensureSeeded, sql } from "@/lib/db";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { getListings } from "@/lib/queries";

export default async function BrochuresPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const downloads = spGet(sp, "downloads", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  await ensureSeeded();
  const brochures = await sql<{
    id: string;
    public_token: string;
    download_count: number;
    title: string;
    listing_id: string;
  }>(
    `select b.id, b.public_token, b.download_count, b.listing_id, l.title
     from brochures b join listings l on l.id = b.listing_id
     where b.account_id = $1 order by b.generated_at desc`,
    [account.id],
  );
  const listings = await getListings(account.id, { activeOnly: true });

  const filtered = brochures.filter((b) => {
    if (downloads === "unused" && b.download_count > 0) return false;
    if (downloads === "used" && b.download_count === 0) return false;
    return matchesQuery([b.title, b.public_token], q);
  });
  const pageData = paginate(filtered, page, pageSize);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Digital brochures</h1>
        <p className="text-[var(--muted)]">
          Generate branded property brochures with WhatsApp enquiry links. {filtered.length}{" "}
          matching.
        </p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Generate brochure</CardTitle>
        </CardHeader>
        <CardContent>
          <BrochureActions listings={listings.map((l) => ({ id: l.id, title: l.title }))} />
        </CardContent>
      </Card>

      <ListFilters
        action="/portal/brochures"
        searchParams={sp}
        searchPlaceholder="Search property or token"
        filters={[
          {
            name: "downloads",
            label: "Downloads",
            options: [
              { value: "all", label: "All" },
              { value: "used", label: "Has downloads" },
              { value: "unused", label: "No downloads" },
            ],
          },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle>Existing brochures</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Property</th>
                  <th>Downloads</th>
                  <th>Link</th>
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((b) => (
                  <tr key={b.id}>
                    <td>{b.title}</td>
                    <td>{b.download_count}</td>
                    <td>
                      <Link
                        className="text-[var(--brand)]"
                        href={`/site/${account.slug}/brochure/${b.public_token}`}
                        target="_blank"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination
            pathname="/portal/brochures"
            searchParams={sp}
            page={pageData.page}
            totalPages={pageData.totalPages}
            total={pageData.total}
            from={pageData.from}
            to={pageData.to}
          />
        </CardContent>
      </Card>
    </div>
  );
}
