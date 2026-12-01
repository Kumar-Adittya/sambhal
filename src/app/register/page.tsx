import Link from "next/link";
import { RegisterForm } from "./register-form";

export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="mx-auto flex max-w-lg items-center justify-between px-5 py-5">
        <Link href="/" className="text-xl font-semibold">
          Sambhal
        </Link>
        <Link href="/login" className="text-sm text-[var(--primary)]">
          Sign in
        </Link>
      </header>
      <main className="mx-auto max-w-lg px-5 pb-16">
        <h1 className="font-display text-3xl">Create your agency account</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Each dealer gets a unique account. Demo dealers are unchanged.
        </p>
        <div className="mt-6 rounded-2xl border border-[var(--border)] bg-white p-5">
          <RegisterForm />
        </div>
      </main>
    </div>
  );
}
