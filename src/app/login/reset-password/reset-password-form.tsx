"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function ResetPasswordForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!token) {
    return (
      <div className="rounded-2xl border border-[var(--border)] bg-white p-6 shadow-sm md:p-8">
        <h1 className="text-2xl font-semibold text-foreground">Invalid reset link</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          This link is missing a token. Request a new password reset from the sign-in page.
        </p>
        <p className="mt-4 text-sm">
          <Link href="/login/forgot-password" className="text-[var(--primary)] underline">
            Request a new link
          </Link>
        </p>
      </div>
    );
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setPending(true);
    try {
      const res = await fetch("/api/auth/password-reset/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not update password");
        return;
      }
      setDone(true);
      setTimeout(() => router.replace("/login"), 1200);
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
        Choose a new password
      </h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        Use at least 8 characters. You will sign in with this password next.
      </p>

      <div className="mt-6 space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="password">New password</Label>
          <Input
            id="password"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="confirm">Confirm password</Label>
          <Input
            id="confirm"
            type="password"
            autoComplete="new-password"
            minLength={8}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {done ? (
          <p className="text-sm text-emerald-700">Password updated. Redirecting to sign in…</p>
        ) : null}
        <Button type="submit" className="w-full" disabled={pending || done}>
          {pending ? "Saving…" : "Update password"}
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
