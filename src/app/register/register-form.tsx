"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";

export function RegisterForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    agency_name: "",
    owner_name: "",
    email: "",
    mobile: "",
    password: "",
    slug: "",
  });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setError(data.error || "Registration failed");
        return;
      }
      router.push(data.redirectTo || "/onboarding");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  const field = (key: keyof typeof form, label: string, type = "text") => (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      <input
        type={type}
        required={key !== "slug"}
        value={form[key]}
        onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
        className="w-full rounded-md border border-[var(--border)] px-3 py-2"
      />
    </label>
  );

  return (
    <form onSubmit={submit} className="space-y-3">
      {field("agency_name", "Agency name")}
      {field("owner_name", "Dealer / owner name")}
      {field("mobile", "Mobile number", "tel")}
      {field("email", "Email", "email")}
      {field("password", "Password (min 8)", "password")}
      {field("slug", "Microsite slug (optional)")}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Creating…" : "Create account"}
      </Button>
      <p className="text-xs text-[var(--muted-foreground)]">
        By continuing you agree to our <a href="/terms" className="underline">Terms</a> and{" "}
        <a href="/privacy" className="underline">Privacy</a>.
      </p>
    </form>
  );
}
