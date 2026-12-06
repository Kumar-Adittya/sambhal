import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ListFilters, ListPagination } from "@/components/portal/list-toolbar";
import { matchesQuery, paginate, parsePage, spGet } from "@/lib/list-query";
import { getDealerContext } from "@/lib/session";
import {
  getCampaignAudienceContacts,
  getCampaignMessageTemplates,
  getCampaigns,
} from "@/lib/queries";
import { listCampaignSendableWaTemplates } from "@/lib/whatsapp/templates";
import Link from "next/link";
import { formatDate, formatDateTime } from "@/lib/utils";
import { formatPaise } from "@/lib/communications/money";
import { getCommunicationOverview } from "@/lib/communications/overview";
import { StatusAction } from "@/components/portal/forms";
import { TemplateStudio } from "@/components/campaigns/template-studio";
import { MessageCampaignForm } from "@/components/campaigns/message-campaign-form";
import { AudienceStudio } from "@/components/campaigns/audience-studio";
import { WalletTopupForm } from "@/components/campaigns/wallet-topup";

export default async function CampaignsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const q = spGet(sp, "q");
  const source = spGet(sp, "source", "all");
  const channelFilter = spGet(sp, "channel", "all");
  const rawTab = spGet(sp, "tab", "overview");
  const tab = rawTab === "messages" ? "campaigns" : rawTab;
  const { page, pageSize } = parsePage(sp);
  const { account, profile } = await getDealerContext();
  const [campaigns, templates, leads, communication, metaTemplates] = await Promise.all([
    getCampaigns(account.id),
    getCampaignMessageTemplates(account.id),
    getCampaignAudienceContacts(account.id),
    getCommunicationOverview(account.id),
    listCampaignSendableWaTemplates(account.id, 200),
  ]);

  const filtered = campaigns.filter((c) => {
    const ch = c.channel || "";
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
    { id: "overview", label: "Overview" },
    { id: "campaigns", label: "Campaigns" },
    { id: "audiences", label: "Audiences" },
    { id: "credits", label: "Credits" },
    { id: "templates", label: "Templates" },
  ] as const;

  return (
    <div className="space-y-6 animate-rise">
      <div>
        <h1 className="font-display text-3xl text-[var(--foreground)]">Communications</h1>
        <p className="text-[var(--muted-foreground)]">
          One place for campaigns, CRM audiences, messaging templates, prepaid credits, subscription
          limits, and channel performance. {messaging.length} message campaigns ·{" "}
          {communication.audience.contacts} CRM contacts · {templates.length} templates.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Campaigns", communication.campaigns.total],
          ["Wallet", formatPaise(communication.wallet.balancePaise)],
          ["Spent", formatPaise(communication.spentPaise)],
          [
            "Plan",
            `${communication.subscription.planName} · ${communication.subscription.campaignsUsed}/${
              communication.subscription.campaignsLimit || "∞"
            }`,
          ],
        ].map(([label, value]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
              <p className="mt-1 text-xl font-semibold">{value}</p>
            </CardContent>
          </Card>
        ))}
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
                  : "border border-[var(--border)] bg-card text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              {t.label}
            </a>
          );
        })}
      </div>

      {tab === "overview" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Campaign performance</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  ["Draft", communication.campaigns.draft],
                  ["Scheduled", communication.campaigns.scheduled],
                  ["Sending", communication.campaigns.sending],
                  ["Sent", communication.campaigns.sent],
                  ["Paused", communication.campaigns.paused],
                  ["Failed", communication.campaigns.failed],
                ].map(([label, value]) => (
                  <div key={String(label)} className="rounded-md border border-[var(--border)] p-3">
                    <p className="text-xs text-[var(--muted-foreground)]">{label}</p>
                    <p className="text-lg font-semibold">{value}</p>
                  </div>
                ))}
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Channel</th>
                      <th>Accepted</th>
                      <th>Delivered</th>
                      <th>Failed</th>
                      <th>Reads</th>
                      <th>Clicks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {communication.channels.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="text-sm text-[var(--muted-foreground)]">
                          No message activity yet.
                        </td>
                      </tr>
                    ) : (
                      communication.channels.map((row) => (
                        <tr key={row.channel}>
                          <td>
                            <Badge>{row.channel}</Badge>
                          </td>
                          <td>{row.accepted}</td>
                          <td>{row.delivered}</td>
                          <td>{row.failed}</td>
                          <td>{row.reads}</td>
                          <td>{row.clicks}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">
                {communication.tracking.delivery} {communication.tracking.reads}{" "}
                {communication.tracking.clicks}
              </p>
            </CardContent>
          </Card>

          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Subscription & messaging</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p>
                  <span className="text-[var(--muted-foreground)]">Plan</span>
                  <br />
                  <strong>{communication.subscription.planName}</strong> ·{" "}
                  {communication.subscription.status}
                </p>
                <p>
                  Campaigns this month: {communication.subscription.campaignsUsed}/
                  {communication.subscription.campaignsLimit || "∞"}
                </p>
                <p>
                  WhatsApp campaigns feature:{" "}
                  {communication.subscription.whatsappCampaigns ? "enabled" : "upgrade required"}
                </p>
                <div className="flex flex-wrap gap-3">
                  <Link href="/portal/billing" className="text-[var(--primary)] underline">
                    Manage subscription
                  </Link>
                  <Link href="/portal/whatsapp" className="text-[var(--primary)] underline">
                    WhatsApp connection
                  </Link>
                  <Link href="/portal/leads" className="text-[var(--primary)] underline">
                    CRM contacts
                  </Link>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Audience readiness</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>CRM contacts: {communication.audience.contacts}</p>
                <p>SMS-ready: {communication.audience.smsReady}</p>
                <p>Email-ready: {communication.audience.emailReady}</p>
                <p>WhatsApp-ready: {communication.audience.whatsappReady}</p>
                <p>Saved segments: {communication.audience.segments}</p>
                <Link
                  href="/portal/campaigns?tab=audiences"
                  className="text-[var(--primary)] underline"
                >
                  Build audience
                </Link>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Channel status</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p>
                  SMS · {communication.verification.sms.development} / live{" "}
                  {communication.verification.sms.live}
                </p>
                <p>
                  Email · {communication.verification.email.development} / live{" "}
                  {communication.verification.email.live}
                </p>
                <p>
                  WhatsApp · {communication.verification.whatsapp.development} / live{" "}
                  {communication.verification.whatsapp.live}
                </p>
                {communication.wallet.lowBalance && (
                  <p className="text-destructive">Wallet is below the low-balance mark.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "audiences" && (
        <Card>
          <CardHeader>
            <CardTitle>Audience builder</CardTitle>
          </CardHeader>
          <CardContent>
            <AudienceStudio
              initialSegments={communication.segments.map((segment) => ({
                id: String(segment.id),
                name: String(segment.name),
                filters: segment.filters,
                created_at: String(segment.created_at),
              }))}
            />
          </CardContent>
        </Card>
      )}

      {tab === "credits" && (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Communication credits</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <p className="text-3xl font-semibold">
                {formatPaise(communication.wallet.balancePaise)}
              </p>
              {communication.wallet.lowBalance && (
                <p className="text-destructive">
                  Low credit alert — balance is below{" "}
                  {formatPaise(communication.wallet.lowBalancePaise)}. Contact Sambhal Admin for
                  more credits.
                </p>
              )}
              <p className="text-[var(--muted-foreground)]">
                Subscription pays for platform features. These prepaid credits pay for accepted SMS,
                email, and WhatsApp messages. Admin-issued credits are not payment receipts or GST
                invoices.
              </p>
              <ul className="space-y-1 text-[var(--muted-foreground)]">
                <li>
                  Credits issued:{" "}
                  {formatPaise(communication.walletExtras?.creditsIssuedPaise ?? 0)}
                </li>
                <li>
                  Campaign spending:{" "}
                  {formatPaise(
                    communication.walletExtras?.campaignSpendPaise ?? communication.spentPaise,
                  )}
                </li>
                <li>Settled usage: {formatPaise(communication.spentPaise)}</li>
              </ul>
              <Link href="/portal/billing" className="text-[var(--primary)] underline">
                Open billing for plan changes
              </Link>
              {/* Razorpay Checkout retained behind COMMUNICATIONS_WALLET_TOPUP_ENABLED */}
              <WalletTopupForm />
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Credit ledger</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {(communication.walletExtras?.campaignSpend?.length ?? 0) > 0 && (
                <div>
                  <h3 className="mb-2 text-sm font-medium">Campaign-wise spending</h3>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Campaign</th>
                          <th>Channel</th>
                          <th>Spent</th>
                        </tr>
                      </thead>
                      <tbody>
                        {communication.walletExtras!.campaignSpend.map((row) => (
                          <tr key={row.campaign_id}>
                            <td className="text-sm">{row.campaign_name || row.campaign_id}</td>
                            <td>
                              <Badge>{row.channel || "—"}</Badge>
                            </td>
                            <td>{formatPaise(Number(row.spent_paise))}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
              {communication.transactions.length === 0 ? (
                <p className="text-sm text-[var(--muted-foreground)]">No wallet transactions yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>When</th>
                        <th>Type</th>
                        <th>Amount</th>
                        <th>Balance</th>
                        <th>Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {communication.transactions.map((row) => (
                        <tr key={String(row.id)}>
                          <td className="text-sm">
                            {formatDateTime(String(row.created_at))}
                          </td>
                          <td>
                            <Badge>{String(row.type)}</Badge>
                          </td>
                          <td>{formatPaise(Number(row.amount_paise))}</td>
                          <td>{formatPaise(Number(row.balance_after_paise))}</td>
                          <td className="text-sm">{String(row.reason)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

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

      {tab === "campaigns" && (
        <div className="grid gap-4 lg:grid-cols-5">
          <Card className="lg:col-span-3">
            <CardHeader>
              <CardTitle>Scheduled & sent messages</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <ListFilters
                action="/portal/campaigns?tab=campaigns"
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
                              <Badge>{c.channel || "—"}</Badge>
                            </td>
                            <td>
                              <Badge>{c.status}</Badge>
                              <p className="mt-1 text-xs text-[var(--muted-foreground)]">
                                accepted {c.sent_count}/{c.audience_count}
                                {c.failed_count ? ` · ${c.failed_count} failed` : ""}
                                {c.estimated_cost_paise
                                  ? ` · est. ${formatPaise(Number(c.estimated_cost_paise))}`
                                  : ""}
                              </p>
                              {c.last_skip_reason && Number(c.failed_count || 0) > 0 ? (
                                <p className="mt-1 text-xs text-warning">
                                  {String(c.last_skip_reason).replaceAll("_", " ")}
                                </p>
                              ) : null}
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
                              {["scheduled", "sending", "paused", "sent"].includes(c.status) &&
                                ["whatsapp", "email", "sms"].includes(c.channel || "") && (
                                  <StatusAction
                                    action="/api/campaigns"
                                    method="PATCH"
                                    body={{
                                      id: c.id,
                                      action: "run_now",
                                      ...(() => {
                                        const mapped = (
                                          c as { meta_template_name?: string | null }
                                        ).meta_template_name;
                                        if (c.channel !== "whatsapp" || mapped) return {};
                                        const fallback =
                                          metaTemplates.find(
                                            (t) =>
                                              String(t.status).toLowerCase() === "approved" &&
                                              t.name === "hello_world",
                                          ) ||
                                          metaTemplates.find(
                                            (t) => String(t.status).toLowerCase() === "approved",
                                          );
                                        return fallback
                                          ? {
                                              meta_template_name: fallback.name,
                                              meta_template_language: fallback.language,
                                            }
                                          : {};
                                      })(),
                                    }}
                                    label="Run now"
                                    variant="outline"
                                  />
                                )}
                              {["scheduled", "sending"].includes(c.status) && (
                                <StatusAction
                                  action="/api/campaigns"
                                  method="PATCH"
                                  body={{ id: c.id, action: "pause" }}
                                  label="Pause"
                                  variant="outline"
                                />
                              )}
                              {c.status === "paused" && (
                                <StatusAction
                                  action="/api/campaigns"
                                  method="PATCH"
                                  body={{ id: c.id, action: "resume" }}
                                  label="Resume"
                                  variant="outline"
                                />
                              )}
                              {["scheduled", "draft", "sending", "paused"].includes(c.status) && (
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
                                method="PATCH"
                                body={{ id: c.id, action: "duplicate" }}
                                label="Duplicate"
                                variant="outline"
                              />
                              <a
                                className="inline-flex text-xs text-[var(--primary)] underline"
                                href={`/api/communications/reports?campaign_id=${c.id}`}
                              >
                                Report CSV
                              </a>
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
                audience (CRM, saved segment, or CSV import), and schedule or send now. Email needs a
                subject.
              </p>
              <MessageCampaignForm
                templates={templates}
                metaTemplates={metaTemplates}
                leads={leads}
                segments={communication.segments.map((segment) => ({
                  id: String(segment.id),
                  name: String(segment.name),
                  created_at: String(segment.created_at),
                }))}
                businessName={profile?.business_name || account.product_name || "Your dealership"}
              />
            </CardContent>
          </Card>
        </div>
      )}

    </div>
  );
}
