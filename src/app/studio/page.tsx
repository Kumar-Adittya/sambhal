import { cookies } from "next/headers";
import { DemoRequestDialog } from "@/components/marketing/demo-request";
import { hasStudioAccess, STUDIO_COOKIE } from "./access";
import { StudioGate } from "./studio-gate";
import { StudioSite } from "./studio-site";

// Depends on the access cookie, so it is rendered per request.
export const dynamic = "force-dynamic";

export default async function StudioPage() {
  const jar = await cookies();
  if (!hasStudioAccess(jar.get(STUDIO_COOKIE)?.value)) return <StudioGate />;
  return (
    <>
      <StudioSite />
      <DemoRequestDialog scopeClassName="mk st-form" />
    </>
  );
}
