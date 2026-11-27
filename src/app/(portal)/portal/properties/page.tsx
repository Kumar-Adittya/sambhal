import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PublishToggle } from "@/components/portal/publish-toggle";
import { getListings } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { formatInr } from "@/lib/utils";

export default async function PropertiesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const { account } = await getDealerContext();
  const listings = await getListings(account.id, { q: q || undefined });

  return (
    <div className="space-y-5 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--brand)]">Inventory</h1>
          <p className="text-sm text-[var(--muted)]">{listings.length} properties</p>
        </div>
        <Button asChild>
          <Link href="/portal/properties/new">Add property</Link>
        </Button>
      </div>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3 space-y-0">
          <CardTitle className="font-display">All listings</CardTitle>
          <form className="flex gap-2">
            <Input name="q" placeholder="Search title, locality, code" defaultValue={q || ""} className="w-64" />
            <Button type="submit" variant="secondary" size="sm">
              Search
            </Button>
          </form>
        </CardHeader>
        <CardContent>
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
                {listings.map((l) => (
                  <tr key={l.id}>
                    <td className="font-mono text-xs">{l.property_code}</td>
                    <td>
                      <Link href={`/portal/properties/${l.id}`} className="font-medium text-[var(--brand)] hover:underline">
                        {l.title}
                      </Link>
                      <div className="text-xs text-[var(--muted)]">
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
        </CardContent>
      </Card>
    </div>
  );
}
