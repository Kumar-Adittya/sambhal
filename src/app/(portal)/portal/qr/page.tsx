import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { getDealerContext } from "@/lib/session";
import { getListings, getQrCodes } from "@/lib/queries";
import { formatDate } from "@/lib/utils";
import { QrCreateForm } from "./qr-form";

export default async function QrPage() {
  const { account } = await getDealerContext();
  const [codes, listings] = await Promise.all([
    getQrCodes(account.id),
    getListings(account.id),
  ]);

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--ink)]">QR codes</h1>
        <p className="text-[var(--muted)]">Track scans from boards, cards, and ads.</p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>{codes.length} codes</CardTitle>
          </CardHeader>
          <CardContent>
            {codes.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--muted)]">No QR codes yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Kind</th>
                      <th>Target</th>
                      <th>Scans</th>
                      <th>Enquiries</th>
                      <th>Created</th>
                    </tr>
                  </thead>
                  <tbody>
                    {codes.map((q) => (
                      <tr key={q.id}>
                        <td>
                          <Badge tone="brand">{q.kind}</Badge>
                          {q.listing_title && (
                            <p className="mt-1 text-xs text-[var(--muted)]">{q.listing_title}</p>
                          )}
                        </td>
                        <td className="max-w-[220px] truncate font-mono text-xs">{q.target_url}</td>
                        <td>{q.scan_count}</td>
                        <td>{q.enquiry_count}</td>
                        <td>{formatDate(q.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create QR</CardTitle>
          </CardHeader>
          <CardContent>
            <QrCreateForm
              slug={account.slug}
              listings={listings.map((l) => ({ id: l.id, title: l.title }))}
            />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
