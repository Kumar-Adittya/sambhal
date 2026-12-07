import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { PublishToggle } from "@/components/portal/publish-toggle";
import { paginate, parsePage, spGet } from "@/lib/list-query";
import { listBrands } from "@/lib/brands";
import { getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatInr } from "@/lib/utils";
import { CsvImportPanel } from "./csv-import";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const status = spGet(sp, "status", "all");
  const listingType = spGet(sp, "listing_type", "all");
  const { page, pageSize } = parsePage(sp);
  const { account } = await getDealerContext();
  const [listings, brands] = await Promise.all([
    getListings(account.id, { q: q || undefined }),
    listBrands(account.id),
  ]);

  const filtered = listings.filter((l) => {
    if (status === "active" && !l.active) return false;
    if (status === "unpublished" && l.active) return false;
    if (status !== "all" && status !== "active" && status !== "unpublished") {
      if (!l.active || l.availability !== status) return false;
    }
    if (listingType !== "all" && l.listing_type !== listingType) return false;
    return true;
  });

  const pageData = paginate(filtered, page, pageSize);

  return (
    <div className="space-y-5 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">Inventory</h1>
          <p className="text-sm text-[var(--muted-foreground)]">
            {filtered.length} of {listings.length} properties
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <SettingsShortcut section="property" label="Property settings" className="h-9" />
          <Button asChild variant="secondary">
            <Link href="/portal/brands">Brands</Link>
          </Button>
          <Button asChild>
            <Link href="/portal/properties/new">Add property</Link>
          </Button>
        </div>
      </div>

      <CsvImportPanel
        brands={brands.map((b) => ({ id: b.id, name: b.name, is_default: b.is_default }))}
      />

      <ListFilters
        action="/portal/properties"
        searchParams={sp}
        searchPlaceholder="Search title, locality, code"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "active", label: "Active" },
              { value: "available", label: "Available" },
              { value: "sold", label: "Sold" },
              { value: "rented", label: "Rented" },
              { value: "unpublished", label: "Unpublished" },
            ],
          },
          {
            name: "listing_type",
            label: "Type",
            options: [
              { value: "all", label: "Buy & rent" },
              { value: "sell", label: "Sell" },
              { value: "rent", label: "Rent" },
            ],
          },
        ]}
      />

      <Card>
        <CardHeader>
          <CardTitle className="font-display">All listings</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Title</th>
                  <th>Location</th>
                  <th>Price</th>
                  <th>Source</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((l) => (
                  <tr key={l.id}>
                    <td className="font-mono text-xs">{l.property_code}</td>
                    <td>
                      <Link
                        href={`/portal/properties/${l.id}`}
                        className="font-medium text-[var(--primary)] hover:underline"
                      >
                        {l.title}
                      </Link>
                      <div className="text-xs text-[var(--muted-foreground)]">
                        {l.property_type} · {l.listing_type}
                      </div>
                    </td>
                    <td>
                      {l.locality}, {l.city}
                    </td>
                    <td>{formatInr(Number(l.price))}</td>
                    <td>
                      <Badge tone={l.source === "sheet" ? "warning" : "brand"}>{l.source}</Badge>
                    </td>
                    <td>
                      <Badge tone={l.active ? "success" : "default"}>
                        {l.active ? l.availability : "unpublished"}
                      </Badge>
                    </td>
                    <td className="space-x-2 whitespace-nowrap">
                      <PublishToggle id={l.id} active={l.active} />
                      <Button asChild size="sm" variant="ghost">
                        <Link href={`/portal/properties/${l.id}`}>Edit</Link>
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ListPagination
            pathname="/portal/properties"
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
