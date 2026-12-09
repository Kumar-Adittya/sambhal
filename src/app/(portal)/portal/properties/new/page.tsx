import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PropertyWizard } from "@/components/properties/property-wizard";
import { directUploadEnabled, s3Configured } from "@/lib/storage/config";

export default function NewPropertyPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div>
        <Link
          href="/portal/properties"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> Inventory
        </Link>
        <h1 className="mt-1 text-2xl font-semibold leading-8 tracking-tight text-foreground">Add property</h1>
      </div>
      <PropertyWizard mode="create" directUpload={directUploadEnabled() && s3Configured()} />
    </div>
  );
}
