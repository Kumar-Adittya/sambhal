"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Listing } from "@/lib/types";

export function PropertyForm({
  initial,
  mode,
}: {
  initial?: Partial<Listing>;
  mode: "create" | "edit";
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        const fd = new FormData(e.currentTarget);
        const payload = {
          property_code: String(fd.get("property_code") || ""),
          title: String(fd.get("title") || ""),
          property_type: String(fd.get("property_type") || "Apartment"),
          listing_type: String(fd.get("listing_type") || "sell"),
          category: String(fd.get("category") || "residential"),
          city: String(fd.get("city") || ""),
          locality: String(fd.get("locality") || ""),
          address: String(fd.get("address") || "") || null,
          price: Number(fd.get("price") || 0),
          bhk: fd.get("bhk") ? Number(fd.get("bhk")) : null,
          bathrooms: fd.get("bathrooms") ? Number(fd.get("bathrooms")) : null,
          area: fd.get("area") ? Number(fd.get("area")) : null,
          furnishing: String(fd.get("furnishing") || "") || null,
          description: String(fd.get("description") || "") || null,
          availability: String(fd.get("availability") || "available"),
          featured: fd.get("featured") === "on",
          active: fd.get("active") !== "off",
          negotiable: fd.get("negotiable") === "on",
        };
        start(async () => {
          const res = await fetch(
            mode === "create" ? "/api/listings" : `/api/listings/${initial?.id}`,
            {
              method: mode === "create" ? "POST" : "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(payload),
            },
          );
          const data = await res.json();
          if (!res.ok) {
            setError(data.error || "Save failed");
            return;
          }
          router.push(`/portal/properties/${data.listing.id}`);
          router.refresh();
        });
      }}
    >
      <div>
        <Label htmlFor="property_code">Property code</Label>
        <Input
          id="property_code"
          name="property_code"
          required
          defaultValue={initial?.property_code}
          disabled={mode === "edit"}
        />
      </div>
      <div>
        <Label htmlFor="title">Title</Label>
        <Input id="title" name="title" required defaultValue={initial?.title} />
      </div>
      <div>
        <Label htmlFor="property_type">Type</Label>
        <Input id="property_type" name="property_type" defaultValue={initial?.property_type || "Apartment"} />
      </div>
      <div>
        <Label htmlFor="listing_type">Intent</Label>
        <select
          id="listing_type"
          name="listing_type"
          defaultValue={initial?.listing_type || "sell"}
          className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
        >
          <option value="sell">Sell</option>
          <option value="buy">Buy</option>
          <option value="rent">Rent</option>
          <option value="lease">Lease</option>
        </select>
      </div>
      <div>
        <Label htmlFor="category">Category</Label>
        <select
          id="category"
          name="category"
          defaultValue={initial?.category || "residential"}
          className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
        >
          <option value="residential">Residential</option>
          <option value="commercial">Commercial</option>
          <option value="industrial">Industrial</option>
        </select>
      </div>
      <div>
        <Label htmlFor="price">Price (INR)</Label>
        <Input id="price" name="price" type="number" required defaultValue={initial?.price ?? ""} />
      </div>
      <div>
        <Label htmlFor="city">City</Label>
        <Input id="city" name="city" required defaultValue={initial?.city} />
      </div>
      <div>
        <Label htmlFor="locality">Locality</Label>
        <Input id="locality" name="locality" required defaultValue={initial?.locality} />
      </div>
      <div className="md:col-span-2">
        <Label htmlFor="address">Address</Label>
        <Input id="address" name="address" defaultValue={initial?.address ?? ""} />
      </div>
      <div>
        <Label htmlFor="bhk">BHK</Label>
        <Input id="bhk" name="bhk" type="number" step="0.5" defaultValue={initial?.bhk ?? ""} />
      </div>
      <div>
        <Label htmlFor="bathrooms">Bathrooms</Label>
        <Input id="bathrooms" name="bathrooms" type="number" step="0.5" defaultValue={initial?.bathrooms ?? ""} />
      </div>
      <div>
        <Label htmlFor="area">Area</Label>
        <Input id="area" name="area" type="number" defaultValue={initial?.area ?? ""} />
      </div>
      <div>
        <Label htmlFor="furnishing">Furnishing</Label>
        <Input id="furnishing" name="furnishing" defaultValue={initial?.furnishing ?? ""} />
      </div>
      <div>
        <Label htmlFor="availability">Availability</Label>
        <select
          id="availability"
          name="availability"
          defaultValue={initial?.availability || "available"}
          className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
        >
          <option value="available">Available</option>
          <option value="ready_to_move">Ready to move</option>
          <option value="under_construction">Under construction</option>
          <option value="sold">Sold</option>
          <option value="rented">Rented</option>
          <option value="unpublished">Unpublished</option>
        </select>
      </div>
      <div className="flex items-end gap-4 pb-2">
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="negotiable" defaultChecked={initial?.negotiable !== false} />
          Negotiable
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="featured" defaultChecked={Boolean(initial?.featured)} />
          Featured
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={initial?.active !== false} value="on" />
          Active / published
        </label>
      </div>
      <div className="md:col-span-2">
        <Label htmlFor="description">Description</Label>
        <textarea
          id="description"
          name="description"
          rows={4}
          defaultValue={initial?.description ?? ""}
          className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm"
        />
      </div>
      {error ? <p className="md:col-span-2 text-sm text-red-600">{error}</p> : null}
      <div className="md:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : mode === "create" ? "Create property" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}
