import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { requireSuperAdmin } from "@/lib/auth";
import { ensureSeeded, sql } from "@/lib/db";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

type DemoRequest = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  agency_name: string | null;
  city: string | null;
  source_path: string | null;
  created_at: string;
};

/** "Book a demo" requests from the marketing site, newest first. Read-only. */
export default async function AdminDemoRequestsPage() {
  await ensureSeeded();
  await requireSuperAdmin();
  const rows = await sql<DemoRequest>(
    `select id, name, phone, email, agency_name, city, source_path, created_at
     from demo_requests order by created_at desc limit 500`,
  );

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl">Demo requests</h1>
          <p className="text-muted-foreground">
            Sent from &ldquo;Book a demo&rdquo; on the homepage. Contact each person on the phone or email they gave.
          </p>
        </div>
        <Link href="/admin" className="text-sm text-primary underline">
          Super admin
        </Link>
      </div>

      <Card>
        <CardContent className="p-0">
          {rows.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No demo requests yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-medium">Received</th>
                    <th className="px-4 py-3 font-medium">Name</th>
                    <th className="px-4 py-3 font-medium">Phone</th>
                    <th className="px-4 py-3 font-medium">Email</th>
                    <th className="px-4 py-3 font-medium">Agency</th>
                    <th className="px-4 py-3 font-medium">City</th>
                    <th className="px-4 py-3 font-medium">Button</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-border last:border-0">
                      <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(r.created_at)}</td>
                      <td className="px-4 py-3 font-medium">{r.name}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        {r.phone ? (
                          <a className="text-primary underline" href={`tel:${r.phone}`}>
                            {r.phone}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {r.email ? (
                          <a className="text-primary underline" href={`mailto:${r.email}`}>
                            {r.email}
                          </a>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="px-4 py-3">{r.agency_name || "—"}</td>
                      <td className="px-4 py-3">{r.city || "—"}</td>
                      <td className="px-4 py-3 text-muted-foreground">{r.source_path?.split("#")[1] || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
