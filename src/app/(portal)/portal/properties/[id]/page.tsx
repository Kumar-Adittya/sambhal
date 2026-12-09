import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ImageOff, Pencil } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PublishToggle } from "@/components/portal/publish-toggle";
import { getListing } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import {
  INTENT_LABEL,
  availabilityLabel,
  availabilityTone,
  exactPrice,
  isMonthly,
  listingPrice,
  sourceTag,
} from "@/components/properties/listing-format";

const AREA_UNIT: Record<string, string> = { sqft: "sq ft", sqyd: "sq yd", sqm: "sq m", acre: "acre" };

export default async function PropertyDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { account } = await getDealerContext();
  const l = await getListing(account.id, id);
  if (!l) notFound();

  const images = (l.images || []).filter(Boolean);
  const price = Number(l.price);
  const isFileVideo = l.video_url ? /^\/media\/listings\//.test(l.video_url) || /\.(mp4|webm|mov)(\?|$)/i.test(l.video_url) : false;
  const facts: Array<[string, string | null]> = [
    ["Intent", INTENT_LABEL[l.listing_type] || l.listing_type],
    ["Type", l.property_type],
    ["Category", l.category ? l.category.charAt(0).toUpperCase() + l.category.slice(1) : null],
    ["Bedrooms", l.bhk != null ? `${Number(l.bhk)} BHK` : null],
    ["Bathrooms", l.bathrooms != null ? String(Number(l.bathrooms)) : null],
    ["Area", l.area != null ? `${Number(l.area).toLocaleString("en-IN")} ${AREA_UNIT[l.area_unit || "sqft"] || l.area_unit}` : null],
    ["Furnishing", l.furnishing],
    ["Floor", l.floor_no ? `${l.floor_no}${l.total_floors ? ` of ${l.total_floors}` : ""}` : null],
    ["Availability", availabilityLabel(l.availability)],
    ["Added from", sourceTag(l.source)],
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-3xl">
          <Link
            href="/portal/properties"
            className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Inventory
          </Link>
          <h1 className="mt-1 break-words text-2xl font-semibold leading-8 tracking-tight text-foreground">{l.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <span className="break-all font-mono text-foreground">{l.property_code}</span>
            {l.active ? (
              <Badge tone={availabilityTone(l.availability)}>{availabilityLabel(l.availability)}</Badge>
            ) : (
              <Badge tone="outline">Unpublished</Badge>
            )}
            {l.featured ? <Badge tone="brand">Featured</Badge> : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <PublishToggle id={l.id} active={l.active} />
          <Button asChild size="sm">
            <Link href={`/portal/properties/${l.id}/edit`}>
              <Pencil /> Edit details
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <Card className="overflow-hidden">
            {images.length ? (
              <div className="space-y-2 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={images[0]} alt={l.title} className="aspect-[16/9] w-full rounded-md bg-muted object-cover" />
                {images.length > 1 ? (
                  <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                    {images.slice(1).map((src, i) => (
                      <li key={`${src}-${i}`}>
                        <a href={src} target="_blank" rel="noreferrer" className="block">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={src}
                            alt={`Photo ${i + 2}`}
                            loading="lazy"
                            className="aspect-[4/3] w-full rounded-md border border-border bg-muted object-cover"
                          />
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                <ImageOff className="h-7 w-7 text-muted-foreground" strokeWidth={1.5} aria-hidden />
                <p className="text-sm text-foreground">No photos yet</p>
                <p className="text-xs text-muted-foreground">Properties with photos get more enquiries.</p>
                <Button asChild variant="outline" size="sm" className="mt-1">
                  <Link href={`/portal/properties/${l.id}/edit`}>Add photos</Link>
                </Button>
              </div>
            )}
          </Card>

          {l.video_url ? (
            <Card className="space-y-2 p-4">
              <h2 className="text-sm font-medium text-foreground">Video</h2>
              {isFileVideo ? (
                <video src={l.video_url} controls preload="metadata" className="aspect-video w-full rounded-md bg-muted" />
              ) : (
                <a href={l.video_url} target="_blank" rel="noreferrer" className="break-all text-sm text-primary hover:underline">
                  {l.video_url}
                </a>
              )}
            </Card>
          ) : null}

          {l.description ? (
            <Card className="space-y-2 p-4">
              <h2 className="text-sm font-medium text-foreground">Description</h2>
              <p className="whitespace-pre-line text-sm text-foreground">{l.description}</p>
            </Card>
          ) : null}
        </div>

        <div className="space-y-5">
          <Card className="p-4">
            <p className="text-xs text-muted-foreground">{isMonthly(l.listing_type) ? "Rent" : "Price"}</p>
            <p className="mt-0.5 text-2xl font-semibold tabular text-foreground">{listingPrice(price, l.listing_type)}</p>
            {price > 0 && !isMonthly(l.listing_type) ? (
              <p className="tabular text-sm text-muted-foreground">Exact: {exactPrice(price)}</p>
            ) : null}
            <p className="mt-1 text-xs text-muted-foreground">{l.negotiable ? "Negotiable" : "Fixed price"}</p>
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-medium text-foreground">Location</h2>
            <p className="mt-1 break-words text-sm text-foreground">
              {[l.address, l.locality, l.city, l.state, l.pincode].filter(Boolean).join(", ") || "Not added"}
            </p>
          </Card>

          <Card className="p-4">
            <h2 className="text-sm font-medium text-foreground">Details</h2>
            <dl className="mt-2 divide-y divide-border text-sm">
              {facts
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-3 py-1.5">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="text-right text-foreground">{value}</dd>
                  </div>
                ))}
            </dl>
            {l.amenities?.length ? (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {l.amenities.map((a) => (
                  <Badge key={a} tone="default">
                    {a}
                  </Badge>
                ))}
              </div>
            ) : null}
          </Card>
        </div>
      </div>
    </div>
  );
}
