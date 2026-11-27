import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getDealerContext } from "@/lib/session";
import { getMicrosite } from "@/lib/queries";
import { ensureSeeded, sql } from "@/lib/db";
import { ApiForm } from "@/components/portal/forms";

export default async function MicrositePage() {
  await ensureSeeded();
  const { account } = await getDealerContext();
  const microsite = await getMicrosite(account.id);
  const templates = await sql<{ id: string; name: string; description: string | null }>(
    `select id, name, description from microsite_templates order by id`,
  );

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl text-[var(--ink)]">Microsite</h1>
          <p className="text-[var(--muted)]">
            Brand your public dealer site without touching inventory.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={microsite?.published ? "success" : "warning"}>
            {microsite?.published ? "Published" : "Draft"}
          </Badge>
          <Button asChild variant="outline">
            <Link href={`/site/${account.slug}`} target="_blank">
              Preview
            </Link>
          </Button>
        </div>
      </div>

      {!microsite ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-[var(--muted)]">
            Microsite settings missing for this account.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Builder</CardTitle>
            </CardHeader>
            <CardContent>
              <ApiForm action="/api/microsite" method="PATCH" submitLabel="Save microsite">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="template_id">Template</Label>
                    <select
                      id="template_id"
                      name="template_id"
                      defaultValue={microsite.template_id}
                      className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
                    >
                      {(templates.length
                        ? templates
                        : [
                            { id: "luxury", name: "Luxury" },
                            { id: "marketplace", name: "Marketplace" },
                            { id: "professional", name: "Professional" },
                          ]
                      ).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name || t.id}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="primary_color">Primary color</Label>
                    <Input
                      id="primary_color"
                      name="primary_color"
                      defaultValue={microsite.primary_color ?? "#0F3D2E"}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="accent_color">Accent color</Label>
                    <Input
                      id="accent_color"
                      name="accent_color"
                      defaultValue={microsite.accent_color ?? "#C45C26"}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="contact_phone">Contact phone</Label>
                    <Input
                      id="contact_phone"
                      name="contact_phone"
                      defaultValue={microsite.contact_phone ?? ""}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="contact_whatsapp">WhatsApp</Label>
                    <Input
                      id="contact_whatsapp"
                      name="contact_whatsapp"
                      defaultValue={microsite.contact_whatsapp ?? ""}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="contact_email">Email</Label>
                    <Input
                      id="contact_email"
                      name="contact_email"
                      defaultValue={microsite.contact_email ?? ""}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="hero_title">Hero title</Label>
                    <Input
                      id="hero_title"
                      name="hero_title"
                      defaultValue={microsite.hero_title ?? ""}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="hero_subtitle">Hero subtitle</Label>
                    <Input
                      id="hero_subtitle"
                      name="hero_subtitle"
                      defaultValue={microsite.hero_subtitle ?? ""}
                    />
                  </div>
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="about_text">About</Label>
                    <textarea
                      id="about_text"
                      name="about_text"
                      rows={4}
                      defaultValue={microsite.about_text ?? ""}
                      className="w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="seo_title">SEO title</Label>
                    <Input id="seo_title" name="seo_title" defaultValue={microsite.seo_title ?? ""} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="seo_description">SEO description</Label>
                    <Input
                      id="seo_description"
                      name="seo_description"
                      defaultValue={microsite.seo_description ?? ""}
                    />
                  </div>
                  <label className="flex items-center gap-2 text-sm sm:col-span-2">
                    <input type="checkbox" name="published" defaultChecked={microsite.published} />
                    Published
                  </label>
                </div>
              </ApiForm>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Live URL</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="rounded-lg border border-[var(--line)] bg-[var(--surface-2)] p-3 font-mono text-xs">
                /site/{account.slug}
              </p>
              <p className="text-[var(--muted)]">
                Switching templates only changes presentation — listings stay intact.
              </p>
              <p>
                Current template: <strong>{microsite.template_id}</strong>
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
