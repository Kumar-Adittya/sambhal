import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/portal/page-header";
import { BrochureBuilder } from "@/components/brochures/brochure-builder";
import { brochureListings, portalDealer } from "@/components/brochures/brochure-data";
import { ensureSeeded } from "@/lib/db";
import { getDealerContext } from "@/lib/session";

export default async function NewBrochurePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await ensureSeeded();
  const sp = await searchParams;
  const { account, profile } = await getDealerContext();
  const [listings, d] = await Promise.all([brochureListings(account.id), portalDealer(account, profile)]);
  const pre = typeof sp.listing === "string" && listings.some((l) => l.id === sp.listing) ? sp.listing : "";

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
          title="New brochure"
          description="Five short steps: the property, its features and price, photos, your contact, then a final check before you share."
        />
      </div>
      <BrochureBuilder
        key={pre || "new"}
        mode="create"
        listings={listings}
        dealer={d.dealer}
        accent={d.accent}
        slug={account.slug}
        websitePublished={d.published}
        initial={pre ? { id: "", token: "", listingId: pre, details: null } : undefined}
      />
    </div>
  );
}
