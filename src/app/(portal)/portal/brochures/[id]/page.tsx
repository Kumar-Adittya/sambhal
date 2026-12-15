import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/portal/page-header";
import { BrochureBuilder } from "@/components/brochures/brochure-builder";
import { brochureListing, brochureListings, portalDealer } from "@/components/brochures/brochure-data";
import type { BrochureDetails } from "@/components/brochures/brochure-model";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import { formatDate } from "@/lib/utils";

export default async function EditBrochurePage({ params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const { id } = await params;
  const { account, profile } = await getDealerContext();
  const brochure = await sqlOne<{
    id: string;
    listing_id: string;
    public_token: string;
    details: BrochureDetails | null;
    generated_at: string;
    updated_at: string | null;
  }>(
    `select id, listing_id, public_token, details, generated_at, updated_at from brochures where account_id = $1 and id = $2`,
    [account.id, id],
  ).catch(() => null);
  if (!brochure) notFound();

  const [listings, d] = await Promise.all([brochureListings(account.id), portalDealer(account, profile)]);
  // An inactive property is still editable here, so include it if the active list doesn't.
  if (!listings.some((l) => l.id === brochure.listing_id)) {
    const l = await brochureListing(account.id, brochure.listing_id);
    if (l) listings.unshift(l);
  }
  const path = `/site/${account.slug}/brochure/${brochure.public_token}`;

  return (
    <div className="space-y-5 animate-rise">
      <div className="space-y-2">
        <Link
          href="/portal/brochures"
          className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Brochures
        </Link>
        <PageHeader
          title="Edit brochure"
          description="Changes show on the same link you already shared."
          actions={
            <Button asChild variant="outline">
              <a href={path} target="_blank" rel="noopener noreferrer">
                <ExternalLink /> Open brochure
              </a>
            </Button>
          }
        />
      </div>
      <BrochureBuilder
        mode="edit"
        listings={listings}
        dealer={d.dealer}
        accent={d.accent}
        slug={account.slug}
        websitePublished={d.published}
        initial={{
          id: brochure.id,
          token: brochure.public_token,
          listingId: brochure.listing_id,
          details: brochure.details,
          dated: formatDate(brochure.updated_at || brochure.generated_at),
        }}
      />
    </div>
  );
}
