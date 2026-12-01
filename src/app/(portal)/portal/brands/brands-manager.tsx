"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type BrandRow = {
  id: string;
  name: string;
  slug: string;
  is_default: boolean;
  active: boolean;
  description: string | null;
};

type ProjectRow = {
  id: string;
  brand_id: string;
  name: string;
  slug: string;
  city: string | null;
  locality: string | null;
  published: boolean;
  status: string;
};

export function BrandsManager({
  initialBrands,
  initialProjects,
}: {
  initialBrands: BrandRow[];
  initialProjects: ProjectRow[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [brandName, setBrandName] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectBrandId, setProjectBrandId] = useState(initialBrands[0]?.id || "");
  const [projectCity, setProjectCity] = useState("");

  function refresh(note: string) {
    setMessage(note);
    setError(null);
    router.refresh();
  }

  function createBrand() {
    if (!brandName.trim()) return;
    start(async () => {
      setError(null);
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "brand", name: brandName.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(
          data.error ||
            (data.feature ? `Plan upgrade required for ${data.feature}` : "Could not create brand"),
        );
        return;
      }
      setBrandName("");
      refresh("Brand created");
    });
  }

  function createProject() {
    if (!projectName.trim() || !projectBrandId) return;
    start(async () => {
      setError(null);
      const res = await fetch("/api/brands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "project",
          brand_id: projectBrandId,
          name: projectName.trim(),
          city: projectCity || null,
          published: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not create project");
        return;
      }
      setProjectName("");
      setProjectCity("");
      refresh("Project created");
    });
  }

  function setDefault(id: string) {
    start(async () => {
      const res = await fetch("/api/brands", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "brand", id, is_default: true }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Could not update brand");
        return;
      }
      refresh("Default brand updated");
    });
  }

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">Brands</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {initialBrands.map((b) => (
            <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div>
                <p className="font-medium text-foreground">{b.name}</p>
                <p className="text-xs text-muted-foreground">/{b.slug}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {b.is_default ? <Badge tone="success">Default</Badge> : null}
                {!b.active ? <Badge tone="warning">Inactive</Badge> : null}
                {!b.is_default ? (
                  <Button size="sm" variant="secondary" disabled={pending} onClick={() => setDefault(b.id)}>
                    Make default
                  </Button>
                ) : null}
              </div>
            </li>
          ))}
          {initialBrands.length === 0 ? (
            <li className="px-4 py-6 text-sm text-muted-foreground">No brands yet.</li>
          ) : null}
        </ul>
        <div className="flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1 space-y-1.5">
            <Label htmlFor="brand-name">New brand</Label>
            <Input
              id="brand-name"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              placeholder="e.g. Horizon Homes"
            />
          </div>
          <Button disabled={pending || !brandName.trim()} onClick={createBrand}>
            Add brand
          </Button>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-sm font-medium text-foreground">Projects</h2>
        <ul className="divide-y divide-border rounded-lg border border-border">
          {initialProjects.map((p) => {
            const brand = initialBrands.find((b) => b.id === p.brand_id);
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium text-foreground">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {brand?.name || "Brand"}
                    {p.city ? ` · ${p.city}` : ""}
                    {p.locality ? `, ${p.locality}` : ""}
                  </p>
                </div>
                <Badge tone={p.published ? "success" : "outline"}>
                  {p.published ? "Published" : p.status}
                </Badge>
              </li>
            );
          })}
          {initialProjects.length === 0 ? (
            <li className="px-4 py-6 text-sm text-muted-foreground">
              No projects yet — add one under a brand.
            </li>
          ) : null}
        </ul>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="project-brand">Brand</Label>
            <select
              id="project-brand"
              value={projectBrandId}
              onChange={(e) => setProjectBrandId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-border bg-card px-3 text-sm"
            >
              {initialBrands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-name">Project name</Label>
            <Input
              id="project-name"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="e.g. Skyline Residences"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="project-city">City</Label>
            <Input
              id="project-city"
              value={projectCity}
              onChange={(e) => setProjectCity(e.target.value)}
              placeholder="Pune"
            />
          </div>
        </div>
        <Button disabled={pending || !projectName.trim() || !projectBrandId} onClick={createProject}>
          Add project
        </Button>
      </section>

      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
    </div>
  );
}
