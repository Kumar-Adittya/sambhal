"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function CreateTenantForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ slug: string; email: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Capture before await — React nulls currentTarget after the event handler yields.
    const formEl = e.currentTarget;
    setPending(true);
    setError(null);
    setResult(null);
    const form = new FormData(formEl);
    try {
      const res = await fetch("/api/admin/tenants", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agencyName: String(form.get("agencyName") || ""),
          ownerName: String(form.get("ownerName") || ""),
          email: String(form.get("email") || ""),
          mobile: String(form.get("mobile") || ""),
          slug: String(form.get("slug") || "") || undefined,
          password: String(form.get("password") || ""),
          isDemo: form.get("isDemo") === "on",
          activate: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Create failed");
        return;
      }
      setResult({ slug: data.slug, email: data.email });
      formEl.reset();
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-lg border border-[var(--border)] p-4">
      <div>
        <h3 className="font-medium text-foreground">Create tenant</h3>
        <p className="text-xs text-[var(--muted-foreground)]">
          Provision a dealer account and owner login. They can sign in immediately.
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="agencyName">Agency name</Label>
          <Input id="agencyName" name="agencyName" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ownerName">Owner name</Label>
          <Input id="ownerName" name="ownerName" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="email">Owner email</Label>
          <Input id="email" name="email" type="email" required />
        </div>
        <div className="space-y-1">
          <Label htmlFor="mobile">Mobile</Label>
          <Input id="mobile" name="mobile" required placeholder="91XXXXXXXXXX" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="slug">Slug (optional)</Label>
          <Input id="slug" name="slug" placeholder="acme-realty" />
        </div>
        <div className="space-y-1">
          <Label htmlFor="password">Temp password</Label>
          <Input id="password" name="password" type="password" required minLength={8} />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-[var(--muted-foreground)]">
        <input type="checkbox" name="isDemo" className="rounded border" />
        Mark as demo tenant
      </label>
      {error ? <p className="text-sm text-red-600">{error}</p> : null}
      {result ? (
        <p className="text-sm text-emerald-700">
          Created <strong>{result.slug}</strong> — login {result.email}. Use Portal to preview.
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating…" : "Create tenant"}
      </Button>
    </form>
  );
}
