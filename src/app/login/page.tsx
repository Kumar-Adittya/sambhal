"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const DEMO_LOGINS = [
  {
    role: "Dealer admin",
    email: "meera@auraestates.in",
    password: "demo1234",
    note: "Aura Estates",
  },
  {
    role: "Dealer admin",
    email: "arjun@nestfind.in",
    password: "demo1234",
    note: "NestFind Realty",
  },
  {
    role: "Dealer admin",
    email: "rakesh@sharmaproperties.in",
    password: "demo1234",
    note: "Sharma Properties",
  },
  {
    role: "Super admin",
    email: "admin@sambhalhub.in",
    password: "admin1234",
    note: "Platform overview",
  },
];

function LoginForm() {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get("next");
  const [email, setEmail] = useState("meera@auraestates.in");
  const [password, setPassword] = useState("demo1234");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Login failed");
        return;
      }
      const dest =
        next && (next.startsWith("/portal") || next.startsWith("/admin"))
          ? next
          : data.redirectTo || "/portal";
      router.replace(dest);
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-8 md:grid-cols-[1.1fr_0.9fr]">
      <form
        onSubmit={submit}
        className="rounded-2xl border border-[var(--line)] bg-white p-6 shadow-sm md:p-8"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--accent)]">
          Sambhal access
        </p>
        <h1 className="mt-2 font-display text-3xl text-[var(--brand)]">Sign in</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Dealer admins open the portal for their tenant. Super admin opens the platform console.
          Session carries <span className="font-mono text-[11px]">account_id</span> for isolation.
        </p>

        <div className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? "Signing in…" : "Sign in"}
          </Button>
        </div>

        <p className="mt-4 text-center text-xs text-[var(--muted)]">
          <Link href="/" className="underline">
            Back to home
          </Link>
          {" · "}
          Public microsites stay open without login
        </p>
      </form>

      <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-6">
        <p className="text-sm font-medium text-[var(--ink)]">Demo credentials</p>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Labeled demo mode — sample passwords only. Replace with Supabase/Auth in production.
        </p>
        <ul className="mt-4 space-y-2">
          {DEMO_LOGINS.map((row) => (
            <li key={row.email}>
              <button
                type="button"
                className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-left text-sm hover:border-[var(--brand)]"
                onClick={() => {
                  setEmail(row.email);
                  setPassword(row.password);
                }}
              >
                <span className="font-medium text-[var(--brand)]">{row.role}</span>
                <span className="mt-0.5 block text-xs text-[var(--muted)]">{row.note}</span>
                <span className="mt-1 block font-mono text-[11px]">
                  {row.email} / {row.password}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="min-h-screen bg-[var(--bg)] px-4 py-10 md:py-16">
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            "radial-gradient(800px 400px at 10% 0%, #d5ebe0, transparent 55%), radial-gradient(600px 320px at 100% 10%, #f0dfd2, transparent 50%)",
        }}
      />
      <div className="mb-8 text-center">
        <Link href="/" className="font-display text-2xl text-[var(--brand)]">
          Sambhal
        </Link>
      </div>
      <Suspense fallback={<p className="text-center text-sm text-[var(--muted)]">Loading…</p>}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
