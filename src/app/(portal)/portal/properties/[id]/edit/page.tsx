import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { PropertyWizard } from "@/components/properties/property-wizard";
import { getListing } from "@/lib/queries";
import { getDealerContext } from "@/lib/session";

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { account } = await getDealerContext();
  const listing = await getListing(account.id, id);
  if (!listing) notFound();
  const { listingAttachments } = await import("@/lib/storage/listing-media-sync");
  const attachments = await listingAttachments(account.id, listing.id).catch(() => ({ floor_plans: [], documents: [] }));
  const { directUploadEnabled, s3Configured } = await import("@/lib/storage/config");

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="min-w-0">
        <Link
          href={`/portal/properties/${listing.id}`}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Back to property
        </Link>
        <h1 className="mt-1 text-2xl font-semibold leading-8 tracking-tight text-foreground">Edit property</h1>
        <p className="mt-0.5 truncate text-sm text-muted-foreground" title={listing.title}>
          {listing.title} · <span className="font-mono">{listing.property_code}</span>
        </p>
      </div>
      <PropertyWizard
        mode="edit"
        initial={listing}
        initialAttachments={attachments}
        directUpload={directUploadEnabled() && s3Configured()}
      />
    </div>
  );
}
