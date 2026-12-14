import Link from "next/link";
import { SambhalLogo } from "@/components/brand/sambhal-logo";
import { ResetPasswordForm } from "./reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const token = (await searchParams).token || "";

  return (
    <div className="min-h-screen bg-[var(--background)] px-4 py-10 md:py-16">
      <div className="mb-8 text-center">
        <Link href="/" aria-label="Sambhaal home" className="inline-block text-foreground">
          <SambhalLogo uid="sl-reset" className="h-8 w-auto" />
        </Link>
      </div>
      <div className="mx-auto w-full max-w-md">
        <ResetPasswordForm token={token} />
      </div>
    </div>
  );
}
