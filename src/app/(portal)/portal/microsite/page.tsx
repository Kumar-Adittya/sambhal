import { Card, CardContent } from "@/components/ui/card";
import { MicrositeStudio } from "@/components/portal/microsite-studio/studio";
import type { StudioData } from "@/components/portal/microsite-studio/state";
import { getDealerContext } from "@/lib/session";
import { getListings, getMicrosite, getPublicListings } from "@/lib/queries";
import { listProjects } from "@/lib/brands";
import { listTeamMembers } from "@/lib/team/members";
import { ensureSeeded } from "@/lib/db";

export default async function MicrositePage() {
  await ensureSeeded();
  const { account, profile } = await getDealerContext();
  const microsite = await getMicrosite(account.id);

  if (!microsite) {
    return (
      <Card>
        <CardContent className="py-10 text-center text-sm text-muted-foreground">Website settings are missing for this account.</CardContent>
      </Card>
    );
  }

  const [publicListings, allListings, projects, team] = await Promise.all([
    getPublicListings(account.id),
    getListings(account.id, { limit: 500 }),
    listProjects(account.id).catch(() => []),
    listTeamMembers(account.id).catch(() => []),
  ]);

  const closed = allListings.filter((l) => l.active && ["sold", "rented", "unpublished"].includes(l.availability)).length;
  const data: StudioData = {
    accountId: account.id,
    slug: account.slug,
    profile: {
      business_name: profile?.business_name || account.slug,
      owner_name: profile?.owner_name || "",
      mobile: profile?.mobile || "",
      whatsapp_number: profile?.whatsapp_number ?? null,
      email: profile?.email ?? null,
      business_address: profile?.business_address ?? null,
      city: profile?.city ?? null,
      logo_url: profile?.logo_url ?? null,
      profile_photo_url: profile?.profile_photo_url ?? null,
      maps_url: profile?.maps_url ?? null,
      description: profile?.description ?? null,
    },
    // Plain JSON for the client preview.
    listings: JSON.parse(JSON.stringify(publicListings)),
    projects: projects.map((p) => ({
      id: p.id,
      name: p.name,
      locality: p.locality,
      status: p.status,
      description: p.description,
      gallery: p.gallery,
      price_min: p.price_min,
      price_max: p.price_max,
    })),
    hidden: {
      inactive: allListings.filter((l) => !l.active).length,
      closed,
      total: allListings.length,
    },
    teamNames: team
      .filter((m) => m.active)
      .map((m) => ({
        name: m.name,
        role: profile?.owner_name && m.name.trim().toLowerCase() === profile.owner_name.trim().toLowerCase() ? "Founder" : "Property advisor",
      })),
  };

  return <MicrositeStudio initial={JSON.parse(JSON.stringify(microsite))} data={data} />;
}
