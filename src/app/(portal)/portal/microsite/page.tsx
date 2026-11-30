import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--foreground)]">Microsite</h1>
          <p className="text-[var(--muted-foreground)]">
            Change template, colors, images, and all public content from one place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={microsite?.published ? "success" : "warning"}>
            {microsite?.published ? "Published" : "Draft"}
          </Badge>
          <Button asChild variant="outline">
            <Link href={`/site/${account.slug}`} target="_blank">
              Preview live site
            </Link>
          </Button>
        </div>
      </div>

      {!microsite ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--muted-foreground)]">
            Microsite settings missing for this account.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Microsite studio</CardTitle>
            </CardHeader>
            <CardContent>
              <MicrositeEditor
                slug={account.slug}
                initial={microsite as unknown as Record<string, unknown>}
              />
            </CardContent>
          </Card>

          <Card className="lg:sticky lg:top-4 lg:self-start">
            <CardHeader>
              <CardTitle>Live URL</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="rounded-lg border border-[var(--border)] bg-[var(--muted)] p-3 font-mono text-xs">
                /site/{account.slug}
              </p>
              <p className="text-[var(--muted-foreground)]">
                Use color pickers for brand colors, upload or paste image URLs for logo and
                banners, and edit hero/about/testimonials here. Inventory listings stay intact when
                you switch templates.
              </p>
              <div className="rounded-lg border border-[var(--border)] p-3">
                <p className="text-xs font-medium text-[var(--muted-foreground)]">Current theme</p>
                <p className="mt-1 font-medium capitalize">{microsite.template_id}</p>
                <div className="mt-3 flex gap-2">
                  <span
                    className="h-8 w-8 rounded-md border border-[var(--border)]"
                    style={{ background: microsite.primary_color || "#0F3D2E" }}
                  />
                  <span
                    className="h-8 w-8 rounded-md border border-[var(--border)]"
                    style={{ background: microsite.accent_color || "#C45C26" }}
                  />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
