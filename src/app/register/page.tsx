import Link from "next/link";
import { SambhalLogo } from "@/components/brand/sambhal-logo";
import "@/app/(marketing)/marketing.css";
import { BookDemoButton, DemoRequestDialog } from "@/components/marketing/demo-request";

// Accounts are set up after a demo, so the public sign-up form is not shown here.
export default function RegisterPage() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <header className="mx-auto flex max-w-lg items-center justify-between px-5 py-5">
        <Link href="/" aria-label="Sambhaal home" className="text-foreground">
          <SambhalLogo uid="sl-register" className="h-7 w-auto" />
        </Link>
        <Link href="/login" className="text-sm text-[var(--primary)]">
          Sign in
        </Link>
      </header>
      <main className="mx-auto max-w-lg px-5 pb-16">
        <div className="mt-6 rounded-2xl border border-[var(--border)] bg-card p-6">
          <h1 className="text-2xl font-semibold tracking-tight">Accounts start with a demo</h1>
          <p className="mt-2 text-sm text-[var(--muted-foreground)]">
            We set up each agency after a short call, so your listings and team are ready from day one.
          </p>
          <BookDemoButton
            className="mt-6 inline-flex h-10 items-center rounded-md bg-[var(--primary)] px-4 text-sm font-medium text-white" placement="register"
          >
            Book a demo
          </BookDemoButton>
          <p className="mt-4 text-xs text-[var(--muted-foreground)]">
            Already have an account?{" "}
            <Link href="/login" className="underline">
              Sign in
            </Link>
            .
          </p>
        </div>
      </main>
      <DemoRequestDialog scopeClassName="mk" />
    </div>
  );
}
