import { redirect } from "next/navigation";
import { getSessionUser, signedInAppPath, type PortalRole } from "@/lib/auth";
import { showBootstrapLoginHints } from "@/lib/bootstrap-hints";
import { LoginScreen } from "./login-form";

function safeNext(next: string | undefined, role: PortalRole) {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  if (role === "super_admin" && (next.startsWith("/admin") || next.startsWith("/portal"))) return next;
  if ((role === "dealer_admin" || role === "agent") && next.startsWith("/portal")) return next;
  return null;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await getSessionUser();
  if (user) {
    const next = safeNext((await searchParams).next, user.role);
    redirect(next || signedInAppPath(user.role));
  }
  return <LoginScreen showBootstrapHints={showBootstrapLoginHints()} />;
}
