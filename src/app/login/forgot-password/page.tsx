import Link from "next/link";
import { SambhalLogo } from "@/components/brand/sambhal-logo";
import { ForgotPasswordForm } from "./forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <div className="min-h-screen bg-[var(--background)] px-4 py-10 md:py-16">
      <div className="mb-8 text-center">
        <Link href="/" aria-label="Sambhaal home" className="inline-block text-foreground">
          <SambhalLogo uid="sl-forgot" className="h-8 w-auto" />
        </Link>
      </div>
      <div className="mx-auto w-full max-w-md">
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
