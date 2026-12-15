import Image from "next/image";
import Link from "next/link";
import { FileText, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { PageHeader } from "@/components/portal/page-header";
import { EmptyState } from "@/components/portal/page-states";
import { BrochureRowActions } from "@/components/brochures/brochure-row-actions";
import { kindOf, purposeLabel, purposeOf } from "@/components/brochures/brochure-model";
import { ensureSeeded, sql } from "@/lib/db";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import { getMicrosite } from "@/lib/queries";
import { relativeTime } from "@/lib/ui-format";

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
  const [brochures, microsite] = await Promise.all([
    sql<{
      id: string;
      public_token: string;
      download_count: number;
      generated_at: string;
      updated_at: string | null;
      title: string;
      property_code: string;
      property_type: string;
      listing_type: string;
      category: string;
      locality: string;
      image: string | null;
      listing_id: string;
      details: Record<string, unknown> | null;
    }>(
      `select b.id, b.public_token, b.download_count, b.listing_id, b.generated_at, b.updated_at, b.details,
              l.title, l.property_code, l.property_type, l.listing_type, l.category, l.locality, l.images[1] as image
       from brochures b join listings l on l.id = b.listing_id
       where b.account_id = $1 order by coalesce(b.updated_at, b.generated_at) desc`,
      [account.id],
    ),
    getMicrosite(account.id),
  ]);

  const filtered = brochures.filter((b) => {
    if (downloads === "unused" && b.download_count > 0) return false;
    if (downloads === "used" && b.download_count === 0) return false;
    return matchesQuery([b.title, b.property_code, b.locality, b.public_token, String(b.details?.title || "")], q);
  });
  const pageData = paginate(filtered, page, pageSize);
  const newButton = (
    <Button asChild>
      <Link href="/portal/brochures/new">
        <Plus /> New brochure
      </Link>
    </Button>
  );

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        title="Brochures"
        description="A clean one-page brochure for any property, with your contact details. Share the link on WhatsApp or print it as a PDF."
        actions={newButton}
      />

      {!microsite?.published ? (
        <p className="rounded-lg bg-warning-soft px-4 py-3 text-sm text-foreground">
          Your website isn&apos;t published, so buyers can&apos;t open brochure links yet.{" "}
          <Link href="/portal/microsite" className="font-medium text-primary underline-offset-2 hover:underline">
            Publish your website
          </Link>
        </p>
      ) : null}

      {brochures.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No brochures yet"
          description="Pick a property and we fill in the details. You check the price, photos and contact, then share."
          actions={newButton}
        />
      ) : (
        <>
          <ListFilters
            action="/portal/brochures"
            searchParams={sp}
            searchPlaceholder="Search property, code or locality"
            filters={[
              {
                name: "downloads",
                label: "Opened",
                options: [
                  { value: "all", label: "All" },
                  { value: "used", label: "Opened" },
                  { value: "unused", label: "Not opened yet" },
                ],
              },
            ]}
          />
          <div className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Property</th>
                    <th className="hidden md:table-cell">Listing</th>
                    <th className="hidden sm:table-cell">Opens</th>
                    <th className="hidden lg:table-cell">Last saved</th>
                    <th className="text-right">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageData.rows.map((b) => {
                    const kind = kindOf(b.category, b.property_type);
                    const title = String(b.details?.title || b.title);
                    return (
                      <tr key={b.id}>
                        <td>
                          <div className="flex items-center gap-3">
                            <span className="relative block h-10 w-14 shrink-0 overflow-hidden rounded-md bg-muted">
                              {b.image ? <Image src={b.image} alt="" fill className="object-cover" sizes="56px" /> : null}
                            </span>
                            <div className="min-w-0">
                              <Link href={`/portal/brochures/${b.id}`} className="block truncate font-medium text-foreground hover:underline">
                                {title}
                              </Link>
                              <p className="truncate text-xs text-muted-foreground">
                                {b.property_code} · {b.locality}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden text-sm text-muted-foreground md:table-cell">
                          {purposeLabel(kind, purposeOf(b.listing_type), b.listing_type)} · {kind === "commercial" ? "Commercial" : "Residential"}
                        </td>
                        <td className="hidden tabular-nums sm:table-cell">{b.download_count}</td>
                        <td className="hidden text-sm text-muted-foreground lg:table-cell">{relativeTime(b.updated_at || b.generated_at)}</td>
                        <td>
                          <BrochureRowActions id={b.id} path={`/site/${account.slug}/brochure/${b.public_token}`} title={title} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-border px-4 py-3">
              <ListPagination
                pathname="/portal/brochures"
                searchParams={sp}
                page={pageData.page}
                totalPages={pageData.totalPages}
                total={pageData.total}
                from={pageData.from}
                to={pageData.to}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
