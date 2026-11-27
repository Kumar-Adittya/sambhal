"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function QrCreateForm({
  slug,
  listings,
}: {
  slug: string;
  listings: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState("property");
  const [listingId, setListingId] = useState("");
  const [targetUrl, setTargetUrl] = useState(`/site/${slug}`);
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/qr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          listing_id: listingId || undefined,
          target_url: targetUrl || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Failed");
        return;
      }
      setPreview(data.dataUrl || null);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="space-y-1.5">
        <Label htmlFor="kind">Kind</Label>
        <select
          id="kind"
          value={kind}
          onChange={(e) => setKind(e.target.value)}
          className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
        >
          <option value="property">property</option>
          <option value="microsite">microsite</option>
          <option value="visiting_card">visiting_card</option>
          <option value="campaign">campaign</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="listing_id">Listing (optional)</Label>
        <select
          id="listing_id"
          value={listingId}
          onChange={(e) => {
            setListingId(e.target.value);
            if (e.target.value) setTargetUrl(`/site/${slug}/property/${e.target.value}`);
          }}
          className="flex h-10 w-full rounded-md border border-[var(--line)] bg-white px-3 text-sm"
        >
          <option value="">None</option>
          {listings.map((l) => (
            <option key={l.id} value={l.id}>
              {l.title}
            </option>
          ))}
        </select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="target_url">Target URL</Label>
        <Input
          id="target_url"
          value={targetUrl}
          onChange={(e) => setTargetUrl(e.target.value)}
          required
        />
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating…" : "Create QR"}
      </Button>
      {preview && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="QR preview" className="mx-auto mt-2 h-40 w-40 rounded-lg border border-[var(--line)]" />
      )}
    </form>
  );
}
