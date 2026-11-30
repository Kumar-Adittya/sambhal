import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MicrositeEditor } from "@/components/portal/microsite-editor";
import { getDealerContext } from "@/lib/session";
import { getMicrosite } from "@/lib/queries";
import { ensureSeeded } from "@/lib/db";

export default async function MicrositePage() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const microsite = await getMicrosite(account.id);
  // Names mirror MICROSITE_TEMPLATE_THEMES, which lives in a client module and can't be read here.
  const TEMPLATE_NAMES: Record<string, string> = {
    luxury: "Luxury Real Estate",
    marketplace: "Modern Marketplace",
    professional: "Professional Dealer",
  };
  const templateName = microsite?.template_id ? TEMPLATE_NAMES[microsite.template_id] : undefined;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold leading-8 tracking-tight">Microsite</h1>
            <Badge tone={microsite?.published ? "success" : "warning"}>
              {microsite?.published ? "Published" : "Draft"}
            </Badge>
          </div>
          <p className="mt-1 text-muted-foreground">
            Your public site for buyers{templateName ? `, using the ${templateName} template` : ""}. Edit the
            template, brand, images and copy here.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href={`/site/${account.slug}`} target="_blank">
            <ExternalLink strokeWidth={1.75} />
            View live site
          </Link>
        </Button>
      </div>

      {!microsite ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-muted-foreground">
            Microsite settings are missing for this account.
          </CardContent>
        </Card>
      ) : (
        <MicrositeEditor slug={account.slug} initial={microsite as unknown as Record<string, unknown>} />
      )}
    </div>
  );
}
