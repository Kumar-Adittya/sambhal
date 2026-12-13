import Link from "next/link";
import { Building2, Layers, Plus, SearchX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ListPagination } from "@/components/portal/list-toolbar";
import { FilterChip, FilterChipGroup } from "@/components/portal/filter-chips";
import { PageHeader } from "@/components/portal/page-header";
import { EmptyState } from "@/components/portal/page-states";
import { PropertiesToolbar } from "@/components/properties/properties-toolbar";
import { buildQuery, paginate, parsePage, spGet } from "@/lib/list-query";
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

  // Same status rules as before; also used for the chip counts.
  const matchesStatus = (l: (typeof listings)[number], st: string) => {
    if (st === "active") return l.active;
    if (st === "unpublished") return !l.active;
    if (st !== "all") return l.active && l.availability === st;
    return true;
  };
  const matchesType = (l: (typeof listings)[number]) => {
    if (listingType === "all") return true;
    // Sale inventory is stored as buy (and historically sell).
    if (listingType === "sale" || listingType === "sell" || listingType === "buy") {
      return l.listing_type === "buy" || l.listing_type === "sell";
    }
    return l.listing_type === listingType;
  };
  const filtered = listings.filter((l) => matchesStatus(l, status) && matchesType(l));
  const statusViews = [
    { value: "all", label: "All" },
    { value: "active", label: "On website" },
    { value: "available", label: "Available" },
    { value: "sold", label: "Sold" },
    { value: "rented", label: "Rented" },
    { value: "unpublished", label: "Unpublished" },
  ].map((v) => ({ ...v, count: listings.filter((l) => matchesType(l) && matchesStatus(l, v.value)).length }));

  const pageData = paginate(filtered, page, pageSize);
  const brandOptions = brands.map((b) => ({ id: b.id, name: b.name, is_default: b.is_default }));
  const isFiltered = Boolean(q) || status !== "all" || listingType !== "all";

  return (
    <div className="space-y-5">
      <PageHeader
        title="Properties"
        description={
          q
            ? `${plural(filtered.length, "property", "properties")} found for “${q}”`
            : isFiltered
              ? `${filtered.length} of ${plural(listings.length, "property", "properties")}`
              : plural(listings.length, "property", "properties")
        }
        actions={
          <>
            <SettingsShortcut section="property" label="Property settings" iconOnlyOnMobile />
            <Button asChild variant="outline" className="px-3 max-sm:hidden [&_svg]:text-muted-foreground">
              <Link href="/portal/brands">
                <Layers aria-hidden strokeWidth={1.75} />
                Brands &amp; projects
              </Link>
            </Button>
            <ImportInventoryButton brands={brandOptions} columns={INVENTORY_CSV_COLUMNS} />
            <Button asChild>
              <Link href="/portal/properties/new">
                <Plus /> Add property
              </Link>
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3">
        <FilterChipGroup label="Property status">
          {statusViews.map((v) => (
            <FilterChip
              key={v.value}
              href={`/portal/properties${buildQuery(sp, { status: v.value === "all" ? null : v.value, page: null })}`}
              active={status === v.value}
              count={v.count}
            >
              {v.label}
            </FilterChip>
          ))}
        </FilterChipGroup>
        <PropertiesToolbar key={`${q}|${listingType}`} searchParams={sp} />
      </div>

      {listings.length === 0 && !isFiltered ? (
        <EmptyState
          icon={Building2}
          title="No properties yet"
          description="Add your first property by hand, or bring in your whole list from Excel or Google Sheets as a CSV file."
          actions={
            <>
              <ImportInventoryButton brands={brandOptions} columns={INVENTORY_CSV_COLUMNS} />
              <Button asChild>
                <Link href="/portal/properties/new">
                  <Plus /> Add property
                </Link>
              </Button>
            </>
          }
        />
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
              </tbody>
            </table>
          </div>
          {pageData.total === 0 ? (
            <EmptyState
              size="section"
              icon={SearchX}
              title="No properties match"
              description="Try another name, locality or code, or clear the filters to see every property."
              actions={
                <Link href="/portal/properties" className="text-sm font-medium text-primary hover:underline">
                  Clear filters
                </Link>
              }
            />
          ) : (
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
          )}
        </Card>
      )}
    </div>
  );
}
