import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { listBrands, listProjects } from "@/lib/brands";
import { getDealerContext } from "@/lib/session";
import { BrandsManager } from "./brands-manager";

export default async function BrandsPage() {
  const { account } = await getDealerContext();
  const [brands, projects] = await Promise.all([
    listBrands(account.id),
    listProjects(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">
            Brands &amp; projects
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Manage multiple brands and projects from this dealer account. Listings and leads inherit
            brand assignment for CRM and microsite attribution.
          </p>
        </div>
        <Badge tone={brands.length > 1 ? "success" : "brand"}>
          {brands.length} brand{brands.length === 1 ? "" : "s"} · {projects.length} project
          {projects.length === 1 ? "" : "s"}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Workspace</CardTitle>
          <CardDescription>
            Your default brand is created at registration. Add more brands on Growth plans, then
            attach projects and inventory under each.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <BrandsManager
            initialBrands={brands.map((b) => ({
              id: b.id,
              name: b.name,
              slug: b.slug,
              is_default: b.is_default,
              active: b.active,
              description: b.description,
            }))}
            initialProjects={projects.map((p) => ({
              id: p.id,
              brand_id: p.brand_id,
              name: p.name,
              slug: p.slug,
              city: p.city,
              locality: p.locality,
              published: p.published,
              status: p.status,
            }))}
          />
        </CardContent>
      </Card>
    </div>
  );
}
