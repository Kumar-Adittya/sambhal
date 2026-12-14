"use client";

import Link from "next/link";
import { SambhalLogo } from "@/components/brand/sambhal-logo";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function LoginForm({ showBootstrapHints }: { showBootstrapHints?: boolean }) {
  const router = useRouter();
  const search = useSearchParams();
  const next = search.get("next");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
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
    <div className="mx-auto w-full max-w-md">
      <form
        onSubmit={submit}
        className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-sm md:p-8"
      >
        <p className="text-xs font-medium text-[var(--primary)]">Sambhaal access</p>
        <h1 className="mt-2 text-2xl font-semibold leading-8 tracking-tight text-foreground">Sign in</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Use the email and password your Sambhaal account was set up with.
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
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="password">Password</Label>
              <Link
                href="/login/forgot-password"
                className="text-xs text-[var(--muted-foreground)] underline hover:text-foreground"
              >
                Forgot password?
              </Link>
            </div>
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

        {showBootstrapHints ? (
          <div className="mt-4 rounded-md border border-dashed border-[var(--border)] bg-[var(--muted)]/40 p-3 text-xs text-[var(--muted-foreground)]">
            <p className="font-medium text-foreground">Bootstrap accounts</p>
            <p className="mt-1">
              Use the admin/pilot emails from your host env (`BOOTSTRAP_*` / `PILOT_*`). Passwords are
              never shown here.
            </p>
          </div>
        ) : null}

        <p className="mt-4 text-center text-xs text-[var(--muted-foreground)]">
          New to Sambhaal?{" "}
          <Link href="/#book-demo" className="underline">
            Book a demo
          </Link>{" "}
          and we will set up your account.
        </p>
      </form>
    </div>
  );
}

export function LoginScreen({ showBootstrapHints = false }: { showBootstrapHints?: boolean }) {
  return (
    <div className="min-h-screen bg-[var(--background)] px-4 py-10 md:py-16">
      <div className="mb-8 text-center">
        <Link href="/" aria-label="Sambhaal home" className="inline-block text-foreground">
          <SambhalLogo uid="sl-login" className="h-8 w-auto" />
        </Link>
      </div>
      <Suspense fallback={<p className="text-center text-sm text-[var(--muted-foreground)]">Loading…</p>}>
        <LoginForm showBootstrapHints={showBootstrapHints} />
      </Suspense>
    </div>
  );
}
