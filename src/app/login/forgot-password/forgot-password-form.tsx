"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);
    try {
      const res = await fetch("/api/auth/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Request failed");
        return;
      }
      setMessage(
        typeof data.message === "string"
          ? data.message
          : "If an account exists for that email, reset instructions were sent.",
      );
      if (typeof data.devResetUrl === "string" && data.devResetUrl) {
        setDevResetUrl(data.devResetUrl);
      }
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-sm md:p-8"
    >
      <p className="text-xs font-medium text-[var(--primary)]">Sambhaal access</p>
      <h1 className="mt-2 text-2xl font-semibold leading-8 tracking-tight text-foreground">
        Reset password
      </h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        Enter the email on your account. We will send a link to choose a new password.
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
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        {devResetUrl ? (
          <p className="rounded-md border border-dashed border-[var(--border)] bg-[var(--muted)]/40 p-3 text-xs text-[var(--muted-foreground)]">
            Local/dev only — open{" "}
            <Link href={devResetUrl} className="font-medium text-[var(--primary)] underline">
              this reset link
            </Link>{" "}
            (email delivery may be simulated).
          </p>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending}>
          {pending ? "Sending…" : "Send reset link"}
        </Button>
      </div>

      <p className="mt-4 text-center text-xs text-[var(--muted-foreground)]">
        <Link href="/login" className="underline">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
