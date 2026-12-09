import Link from "next/link";
import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { paginate, parsePage, spGet } from "@/lib/list-query";
import { listBrands } from "@/lib/brands";
import { INVENTORY_CSV_COLUMNS } from "@/lib/inventory/csv";
import { getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { plural } from "@/lib/ui-format";
import { SettingsShortcut } from "@/components/settings/settings-shortcut";
import { ImportInventoryButton } from "@/components/properties/import-inventory-dialog";
import { PropertyRowActions } from "@/components/properties/row-actions";
import { PropertyThumb } from "@/components/properties/property-thumb";
import {
  INTENT_LABEL,
  availabilityLabel,
  availabilityTone,
  listingPrice,
  sourceTag,
} from "@/components/properties/listing-format";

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
  const brandOptions = brands.map((b) => ({ id: b.id, name: b.name, is_default: b.is_default }));
  const isFiltered = Boolean(q) || status !== "all" || listingType !== "all";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">Inventory</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {isFiltered
              ? `${filtered.length} of ${plural(listings.length, "property", "properties")}`
              : plural(listings.length, "property", "properties")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SettingsShortcut section="property" label="Property settings" />
          <Button asChild variant="ghost">
            <Link href="/portal/brands">Brands</Link>
          </Button>
          <ImportInventoryButton brands={brandOptions} columns={INVENTORY_CSV_COLUMNS} />
          <Button asChild>
            <Link href="/portal/properties/new">
              <Plus /> Add property
            </Link>
          </Button>
        </div>
      </div>

      <ListFilters
        action="/portal/properties"
        searchParams={sp}
        searchPlaceholder="Search title, locality or code"
        filters={[
          {
            name: "status",
            label: "Status",
            options: [
              { value: "all", label: "All statuses" },
              { value: "active", label: "On website" },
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

      {listings.length === 0 && !isFiltered ? (
        <Card className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <PropertyThumb className="h-12 w-14" />
          <p className="text-lg font-semibold text-foreground">No properties yet</p>
          <p className="max-w-md text-sm text-muted-foreground">
            Add your first property by hand, or bring in your whole list from Excel or Google Sheets as a CSV file.
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <ImportInventoryButton brands={brandOptions} columns={INVENTORY_CSV_COLUMNS} />
            <Button asChild>
              <Link href="/portal/properties/new">
                <Plus /> Add property
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Listing</th>
                  <th>Location</th>
                  <th className="!text-right">Price</th>
                  <th>Status</th>
                  <th className="hidden xl:table-cell">Source</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {pageData.rows.map((l) => (
                  <tr key={l.id}>
                    <td className="min-w-[240px] max-w-[360px]">
                      <div className="flex items-center gap-3">
                        <PropertyThumb src={l.images?.[0]} category={l.category} />
                        <div className="min-w-0">
                          <Link
                            href={`/portal/properties/${l.id}`}
                            title={l.title}
                            className="block truncate font-medium text-foreground hover:text-primary hover:underline"
                          >
                            {l.title}
                          </Link>
                          <p className="truncate text-xs text-muted-foreground" title={l.property_code}>
                            <span className="font-mono">{l.property_code}</span>
                            {" · "}
                            {INTENT_LABEL[l.listing_type] || l.listing_type}
                            {l.bhk ? ` · ${Number(l.bhk)} BHK` : l.property_type ? ` · ${l.property_type}` : ""}
                          </p>
                          <p className="mt-1 flex items-center gap-2 text-sm md:hidden">
                            <span className="tabular font-medium text-foreground">
                              {Number(l.price) > 0 ? listingPrice(l.price, l.listing_type) : "Price not set"}
                            </span>
                            {l.active ? (
                              <Badge tone={availabilityTone(l.availability)}>{availabilityLabel(l.availability)}</Badge>
                            ) : (
                              <Badge tone="outline">Unpublished</Badge>
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="min-w-[140px] max-w-[220px]">
                      <span className="block truncate" title={[l.locality, l.city].filter(Boolean).join(", ")}>
                        {l.locality || "—"}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">{l.city}</span>
                    </td>
                    <td className="tabular whitespace-nowrap text-right font-medium">
                      {Number(l.price) > 0 ? (
                        listingPrice(l.price, l.listing_type)
                      ) : (
                        <span className="font-normal text-muted-foreground">Not set</span>
                      )}
                    </td>
                    <td>
                      {l.active ? (
                        <Badge tone={availabilityTone(l.availability)}>{availabilityLabel(l.availability)}</Badge>
                      ) : (
                        <Badge tone="outline">Unpublished</Badge>
                      )}
                    </td>
                    <td className="hidden whitespace-nowrap text-sm text-muted-foreground xl:table-cell">
                      {sourceTag(l.source)}
                    </td>
                    <td className="w-[1%] whitespace-nowrap">
                      <PropertyRowActions id={l.id} title={l.title} active={l.active} />
                    </td>
                  </tr>
                ))}
                {pageData.rows.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-muted-foreground">
                      No properties match these filters.{" "}
                      <Link href="/portal/properties" className="text-primary hover:underline">
                        Clear filters
                      </Link>
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
          {pageData.total > 0 ? (
            <ListPagination
              inset
              pathname="/portal/properties"
              searchParams={sp}
              page={pageData.page}
              totalPages={pageData.totalPages}
              total={pageData.total}
              from={pageData.from}
              to={pageData.to}
            />
          ) : null}
        </Card>
      )}
    </div>
  );
}
