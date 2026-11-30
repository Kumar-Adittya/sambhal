import Link from "next/link";
import { notFound } from "next/navigation";
import { PropertyForm } from "@/components/forms/property-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getListing } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";

export default async function EditPropertyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { account } = await getDealerContext();
  const listing = await getListing(account.id, id);
  if (!listing) notFound();

  return (
    <div className="space-y-4 animate-rise">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/portal/properties" className="text-sm text-[var(--muted-foreground)] hover:underline">
            ← Inventory
          </Link>
          <h1 className="mt-2 text-2xl font-semibold leading-8 tracking-tight text-foreground">{listing.title}</h1>
          <div className="mt-2 flex gap-2">
            <Badge tone="brand">{listing.property_code}</Badge>
            <Badge tone={listing.source === "sheet" ? "warning" : "default"}>{listing.source}</Badge>
            <Badge tone={listing.active ? "success" : "default"}>
              {listing.active ? "published" : "unpublished"}
            </Badge>
          </div>
        </div>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-display">Edit property</CardTitle>
        </CardHeader>
        <CardContent>
          <PropertyForm mode="edit" initial={listing} />
        </CardContent>
      </Card>
    </div>
  );
}
