import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ensureSeeded, sql } from "@/lib/db";
import { getDealerContext } from "@/lib/session";
import { getListings } from "@/lib/queries";
import { BrochureActions } from "@/components/portal/brochure-actions";

export default async function BrochuresPage() {
  const { account } = await getDealerContext();
  await ensureSeeded();
  const brochures = await sql<{ id: string; public_token: string; download_count: number; title: string; listing_id: string }>(
    `select b.id, b.public_token, b.download_count, b.listing_id, l.title
     from brochures b join listings l on l.id = b.listing_id
     where b.account_id = $1 order by b.generated_at desc`,
    [account.id],
  );
  const listings = await getListings(account.id, { activeOnly: true });
  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl">Digital brochures</h1>
        <p className="text-[var(--muted)]">Generate branded property brochures with WhatsApp enquiry links.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>Generate brochure</CardTitle></CardHeader>
        <CardContent>
          <BrochureActions listings={listings.map((l) => ({ id: l.id, title: l.title }))} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Existing brochures</CardTitle></CardHeader>
        <CardContent>
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Property</th><th>Downloads</th><th>Link</th></tr></thead>
              <tbody>
                {brochures.map((b) => (
                  <tr key={b.id}>
                    <td>{b.title}</td>
                    <td>{b.download_count}</td>
                    <td>
                      <Link className="text-[var(--brand)]" href={`/site/${account.slug}/brochure/${b.public_token}`} target="_blank">
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {brochures.length === 0 && <p className="text-sm text-[var(--muted)]">No brochures yet.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
