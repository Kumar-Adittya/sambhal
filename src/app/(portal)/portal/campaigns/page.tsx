import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import {
  getCampaignAudienceContacts,
  getCampaignMessageTemplates,
  getCampaigns,
  getListings,
} from "@/lib/queries";
import { formatDate, formatDateTime, formatInr } from "@/lib/utils";
import { ApiForm, StatusAction } from "@/components/portal/forms";
import { TemplateStudio } from "@/components/campaigns/template-studio";
import { MessageCampaignForm } from "@/components/campaigns/message-campaign-form";

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const source = spGet(sp, "source", "all");
  const channelFilter = spGet(sp, "channel", "all");
  const tab = spGet(sp, "tab", "messages");
  const { page, pageSize } = parsePage(sp);
  const { account, profile } = await getDealerContext();
  const [campaigns, listings, templates, leads] = await Promise.all([
    getCampaigns(account.id),
    getListings(account.id),
    getCampaignMessageTemplates(account.id),
    getCampaignAudienceContacts(account.id),
  ]);

  const filtered = campaigns.filter((c) => {
    const ch = c.channel || "attribution";
    if (tab === "attribution" && ch !== "attribution") return false;
    if (tab === "messages" && channelFilter === "all" && ch === "attribution") return false;
    if (source !== "all" && c.source !== source) return false;
    if (channelFilter !== "all" && ch !== channelFilter) return false;
    return matchesQuery(
      [c.name, c.campaign_key, c.source, c.medium, c.channel, c.status],
      q,
    );
  });
  const pageData = paginate(filtered, page, pageSize);
  const sources = Array.from(new Set(campaigns.map((c) => c.source).filter(Boolean))).sort();
  const messaging = campaigns.filter((c) =>
    ["whatsapp", "email", "sms"].includes(c.channel || ""),
  );

  const tabs = [
    { id: "messages", label: "Message campaigns" },
    { id: "templates", label: "Templates" },
    { id: "attribution", label: "Attribution" },
  ] as const;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Campaigns</h1>
        <p className="text-[var(--muted-foreground)]">
          Create WhatsApp, Email, and SMS templates, schedule blasts to your CRM customers or an
          imported list, and track attribution spend. {messaging.length} message campaigns ·{" "}
          {templates.length} templates.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {tabs.map((t) => {
          const href = `/portal/campaigns?tab=${t.id}`;
          const active = tab === t.id;
          return (
            <a
              key={t.id}
              href={href}
              className={`rounded-md px-3 py-1.5 text-sm transition ${
                active
                  ? "bg-[var(--primary)] text-white"
                  : "border border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              {t.label}
            </a>
          );
        })}
      </div>

      {tab === "templates" && (
        <Card>
          <CardHeader>
            <CardTitle>WhatsApp · Email · SMS templates</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-4 text-sm text-[var(--muted-foreground)]">
              Mandatory: channel, name, message body. Email also requires a subject. Use placeholders
              like {"{{name}}"} and {"{{business}}"}.
            </p>
            <TemplateStudio templates={templates} />
          </CardContent>
        </Card>
      )}

      {tab === "messages" && (
        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Scheduled & sent messages</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ListFilters
                action="/portal/campaigns?tab=messages"
                searchParams={sp}
                searchPlaceholder="Search name, channel, status"
                filters={[
                  {
                    name: "channel",
                    label: "Channel",
                    options: [
                      { value: "all", label: "All channels" },
                      { value: "whatsapp", label: "WhatsApp" },
                      { value: "email", label: "Email" },
                      { value: "sms", label: "SMS" },
                      { value: "attribution", label: "Attribution" },
                    ],
                  },
                  {
                    name: "source",
                    label: "Source",
                    options: [
                      { value: "all", label: "All sources" },
                      ...sources.map((s) => ({ value: s, label: s })),
                    ],
                  },
                ]}
              />

              {filtered.length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">
                  No campaigns yet — schedule your first blast on the right.
                </p>
              ) : (
                <>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Campaign</th>
                          <th>Channel</th>
                          <th>Status</th>
                          <th>Audience</th>
                          <th>Schedule</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {pageData.rows.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <p className="font-medium">{c.name}</p>
                              <p className="text-xs text-[var(--muted-foreground)]">
                                {c.campaign_key} · {formatDate(c.created_at)}
                              </p>
                            </td>
                            <td>
                              <Badge>{c.channel || "attribution"}</Badge>
                            </td>
                            <td>
                              <Badge>{c.status}</Badge>
                              {(c.channel === "whatsapp" ||
                                c.channel === "email" ||
                                c.channel === "sms") && (
                                <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                                  sent {c.sent_count}/{c.audience_count}
                                  {c.failed_count ? ` · ${c.failed_count} failed` : ""}
                                </p>
                              )}
                            </td>
                            <td>
                              <span className="text-sm">{c.audience_count || "—"}</span>
                              {c.audience_source && (
                                <p className="text-xs text-[var(--muted-foreground)]">
                                  {c.audience_source.replace("_", " ")}
                                </p>
                              )}
                            </td>
                            <td className="text-sm">
                              {c.scheduled_at ? formatDateTime(c.scheduled_at) : "—"}
                            </td>
                            <td className="space-y-1">
                              {["scheduled", "draft", "sending"].includes(c.status) &&
                                c.channel !== "attribution" && (
                                  <StatusAction
                                    action="/api/campaigns"
                                    method="PATCH"
                                    body={{ id: c.id, action: "cancel" }}
                                    label="Cancel"
                                    variant="outline"
                                  />
                                )}
                              <StatusAction
                                action="/api/campaigns"
                                method="DELETE"
                                body={{ id: c.id }}
                                label="Delete"
                                variant="outline"
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <ListPagination
                    pathname="/portal/campaigns"
                    searchParams={sp}
                    page={pageData.page}
                    totalPages={pageData.totalPages}
                    total={pageData.total}
                    from={pageData.from}
                    to={pageData.to}
                  />
                </>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Create & schedule</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="mb-4 text-sm text-[var(--muted-foreground)]">
                Required: channel, name, template/body
                {", "}
                audience (CRM or import), and schedule or send now. Email needs a subject.
              </p>
              <MessageCampaignForm
                templates={templates}
                leads={leads}
                businessName={profile?.business_name || account.product_name || "Your dealership"}
              />
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "attribution" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>
                {filtered.filter((c) => (c.channel || "attribution") === "attribution").length}{" "}
                attribution campaigns
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ListFilters
                action="/portal/campaigns?tab=attribution"
                searchParams={{ ...sp, tab: "attribution", channel: "attribution" }}
                searchPlaceholder="Search name, key, source"
                filters={[
                  {
                    name: "source",
                    label: "Source",
                    options: [
                      { value: "all", label: "All sources" },
                      ...sources.map((s) => ({ value: s, label: s })),
                    ],
                  },
                ]}
              />
              {pageData.rows.filter((c) => (c.channel || "attribution") === "attribution")
                .length === 0 ? (
                <p className="py-8 text-center text-sm text-[var(--muted-foreground)]">No attribution rows.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Source</th>
                        <th>Spend</th>
                        <th>Events</th>
                        <th>Leads</th>
                        <th></th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageData.rows
                        .filter((c) => (c.channel || "attribution") === "attribution")
                        .map((c) => (
                          <tr key={c.id}>
                            <td>
                              <p className="font-medium">{c.name}</p>
                              <p className="text-xs text-[var(--muted-foreground)]">
                                {c.campaign_key} · {formatDate(c.created_at)}
                              </p>
                            </td>
                            <td>
                              <Badge>{c.source}</Badge>
                              {c.medium && (
                                <span className="ml-1 text-xs text-[var(--muted-foreground)]">{c.medium}</span>
                              )}
                            </td>
                            <td>{formatInr(c.spend_inr)}</td>
                            <td>{c.event_count}</td>
                            <td>{c.lead_count}</td>
                            <td>
                              <StatusAction
                                action="/api/campaigns"
                                method="DELETE"
                                body={{ id: c.id }}
                                label="Delete"
                                variant="outline"
                              />
                            </td>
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
              <CardTitle>New attribution campaign</CardTitle>
            </CardHeader>
            <CardContent>
              <ApiForm action="/api/campaigns" method="POST" submitLabel="Create">
                <input type="hidden" name="kind" value="attribution" />
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="name">Name</Label>
                    <Input id="name" name="name" required />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="source">Source</Label>
                    <Input id="source" name="source" defaultValue="facebook" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="medium">Medium</Label>
                    <Input id="medium" name="medium" defaultValue="cpc" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="campaign_key">Campaign key</Label>
                    <Input id="campaign_key" name="campaign_key" placeholder="fb_spring_26" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="spend_inr">Spend (INR)</Label>
                    <Input id="spend_inr" name="spend_inr" type="number" defaultValue={0} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="listing_id">Listing</Label>
                    <select
                      id="listing_id"
                      name="listing_id"
                      className="flex h-10 w-full rounded-md border border-[var(--border)] bg-white px-3 text-sm"
                    >
                      <option value="">Optional</option>
                      {listings.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="landing_path">Landing path</Label>
                    <Input
                      id="landing_path"
                      name="landing_path"
                      defaultValue={`/site/${account.slug}`}
                    />
                  </div>
                </div>
              </ApiForm>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
