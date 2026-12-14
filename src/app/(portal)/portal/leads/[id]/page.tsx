import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAccountAgents,
  getLead,
  getLeadActivities,
  getLeadLinkedQuotation,
  getLeadOpenVisit,
  getListings,
} from "@/lib/queries";
import { getDealerContext } from "@/lib/session";
import { LEAD_STATUS_LABEL, LEAD_STATUS_TONE } from "@/lib/ui-format";
import { formatDateTime, formatInr, isFictionalPhone, whatsappLink } from "@/lib/utils";
import { LeadActions } from "./lead-actions";
import { findDuplicateLeads } from "@/lib/leads/manage";
import { DuplicateList } from "@/components/leads/duplicate-list";
import { DeleteForeverButton, ReactivateButton } from "@/components/leads/archived-actions";
import { ARCHIVE_AFTER_DAYS } from "@/lib/crm/lead-statuses";
import { AlertTriangle, Archive, CheckCircle2 } from "lucide-react";
import { PropertyMatches } from "./property-matches";
import { EditLeadButton } from "@/components/leads/edit-lead-dialog";
import { LinkedPropertyCell, LinkedQuotationCell } from "@/components/leads/lead-linked-refs";

export default async function LeadDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { account } = await getDealerContext();
  const lead = await getLead(account.id, id);
  if (!lead) notFound();
  const [activities, agents, listings, nextVisit, duplicates, linkedQuotation] = await Promise.all([
    getLeadActivities(account.id, id),
    getAccountAgents(account.id),
    getListings(account.id, { limit: 200 }),
    getLeadOpenVisit(account.id, id),
    lead.merged_into_id
      ? Promise.resolve([])
      : findDuplicateLeads(account.id, { mobile: lead.mobile }, lead.id),
    getLeadLinkedQuotation(account.id, id),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/portal/leads" className="text-sm text-muted-foreground hover:underline">
          ← Leads
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold leading-8 tracking-tight text-foreground">{lead.name}</h1>
          <Badge tone={LEAD_STATUS_TONE[lead.status] ?? "default"}>
            {LEAD_STATUS_LABEL[lead.status] ?? lead.status.replaceAll("_", " ")}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {lead.mobile}
          {lead.email ? ` · ${lead.email}` : ""} · source {lead.source}
          {lead.duplicate_of ? " · duplicate enquiry" : ""}
        </p>
      </div>

      {sp.added ? (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-success-soft px-4 py-3 text-sm text-success" role="status">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Lead added.
        </p>
      ) : null}
      {sp.edited ? (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-success-soft px-4 py-3 text-sm text-success" role="status">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Details saved. The changes are listed in the activity timeline.
        </p>
      ) : null}
      {sp.merged ? (
        <p className="flex items-center gap-2 rounded-lg border border-border bg-success-soft px-4 py-3 text-sm text-success" role="status">
          <CheckCircle2 className="h-4 w-4" aria-hidden /> Leads merged. The duplicate&apos;s notes, visits and other records are now on this lead.
        </p>
      ) : null}

      {lead.archived_at ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-border bg-muted px-4 py-3 text-sm">
          <Archive className="h-4 w-4 text-muted-foreground" aria-hidden />
          <p className="min-w-0 flex-1">
            {lead.merged_into_id ? (
              <>
                This lead was merged into{" "}
                <Link href={`/portal/leads/${lead.merged_into_id}`} className="font-medium text-primary underline">
                  the lead that was kept
                </Link>
                . It stays here as a record only.
              </>
            ) : (
              <>
                Archived {formatDateTime(lead.archived_at)}
                {lead.archive_reason === "auto_lost_90d" ? ` after ${ARCHIVE_AFTER_DAYS} days in Lost / Not Interested` : ""}. It
                is hidden from your Leads list.
              </>
            )}
          </p>
          <div className="flex gap-1">
            {!lead.merged_into_id ? <ReactivateButton leadId={lead.id} /> : null}
            <DeleteForeverButton leadId={lead.id} leadName={lead.name} after="/portal/leads?view=archived" />
          </div>
        </div>
      ) : null}

      {duplicates.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-warning" aria-hidden />
              {duplicates.length} duplicate{duplicates.length === 1 ? "" : "s"} by mobile
            </CardTitle>
            <p className="text-sm text-muted-foreground">
              {duplicates.length === 1
                ? "Another lead uses the same mobile number. Review and merge into one record."
                : `${duplicates.length} other leads use the same mobile number (${lead.mobile}). Merge them into one clean enquiry.`}
            </p>
          </CardHeader>
          <CardContent>
            <DuplicateList items={duplicates} mergeFromId={lead.id} />
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between gap-3">
            <CardTitle>Lead details</CardTitle>
            {!lead.merged_into_id ? (
              <EditLeadButton
                lead={{
                  id: lead.id,
                  name: lead.name,
                  mobile: lead.mobile,
                  whatsapp_number: lead.whatsapp_number,
                  email: lead.email,
                  interested_type: lead.interested_type,
                  preferred_location: lead.preferred_location,
                  budget_min: lead.budget_min,
                  budget_max: lead.budget_max,
                  intent: lead.intent,
                  source: lead.source,
                  external_lead_id: lead.external_lead_id ?? null,
                  message: lead.message,
                  consent: Boolean(lead.consent),
                  listing_id: lead.listing_id,
                  listing_title: lead.listing_title ?? null,
                  property_code: lead.property_code ?? null,
                  quotation_id: linkedQuotation?.id ?? null,
                  quotation_number: linkedQuotation?.quotation_number ?? null,
                  quotation_status: linkedQuotation?.status ?? null,
                  quotation_total: linkedQuotation?.total ?? null,
                  quotation_recipient_name: linkedQuotation?.recipient_name ?? null,
                  quotation_listing_title: linkedQuotation?.listing_title ?? null,
                }}
              />
            ) : null}
          </CardHeader>
          <CardContent className="grid gap-3 text-sm md:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Portal / source</p>
              <p className="font-medium">{lead.source}</p>
            </div>
            <div>
              <p className="text-muted-foreground">External lead ID</p>
              <p className="font-medium">{lead.external_lead_id || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Linked property</p>
              <LinkedPropertyCell
                property={
                  lead.listing_id
                    ? {
                        id: lead.listing_id,
                        title: lead.listing_title ?? null,
                        property_code: lead.property_code ?? null,
                      }
                    : null
                }
              />
            </div>
            <div>
              <p className="text-muted-foreground">Linked quotation</p>
              <LinkedQuotationCell quotation={linkedQuotation} />
            </div>
            <div>
              <p className="text-muted-foreground">Intent</p>
              <p className="font-medium capitalize">{lead.intent || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Property type</p>
              <p className="font-medium">{lead.interested_type || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Preferred location</p>
              <p className="font-medium">{lead.preferred_location || "—"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Budget</p>
              <p className="font-medium">
                {lead.budget_min || lead.budget_max
                  ? `${formatInr(Number(lead.budget_min || 0))} – ${formatInr(Number(lead.budget_max || 0))}`
                  : "—"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Assigned agent</p>
              <p className="font-medium">{lead.assignee_name || "Unassigned"}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Follow-up</p>
              <p className="font-medium">
                {lead.follow_up_at ? formatDateTime(lead.follow_up_at) : "—"}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Created</p>
              <p className="font-medium">{formatDateTime(lead.created_at)}</p>
            </div>
            {lead.duplicate_of ? (
              <div>
                <p className="text-muted-foreground">Duplicate of</p>
                <p className="font-medium">
                  <Link
                    href={`/portal/leads/${lead.duplicate_of}`}
                    className="text-primary underline"
                  >
                    Prior enquiry
                  </Link>
                </p>
              </div>
            ) : null}
            <div className="md:col-span-2">
              <p className="text-muted-foreground">Message</p>
              <p className="font-medium">{lead.message || "—"}</p>
            </div>
            {(lead.whatsapp_number || lead.mobile) && isFictionalPhone(lead.whatsapp_number || lead.mobile) ? (
              <p className="text-muted-foreground">Demo contact, WhatsApp is off for sample numbers</p>
            ) : lead.whatsapp_number || lead.mobile ? (
              <a
                className="text-primary underline"
                href={whatsappLink(lead.whatsapp_number || lead.mobile, `Hi ${lead.name}, following up on your property enquiry.`)}
                target="_blank"
                rel="noreferrer"
              >
                Open WhatsApp
              </a>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Update</CardTitle>
          </CardHeader>
          <CardContent>
            <LeadActions
              id={lead.id}
              status={lead.status}
              assignedToUserId={lead.assigned_to_user_id}
              followUpAt={lead.follow_up_at}
              agents={agents}
              listings={listings.map((l) => ({
                id: l.id,
                title: l.title,
                property_code: l.property_code,
              }))}
              listingId={nextVisit?.listing_id ?? lead.listing_id}
              nextVisitAt={nextVisit ? new Date(nextVisit.scheduled_at).toISOString() : null}
            />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Property recommendations</CardTitle>
          <p className="text-sm text-muted-foreground">Top 2 inventory matches for this lead.</p>
        </CardHeader>
        <CardContent>
          <PropertyMatches leadId={lead.id} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>
            {["99acres", "housing", "magicbricks", "justdial", "nobroker"].includes(lead.source)
              ? "Portal enquiry timeline"
              : "Activity timeline"}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {activities.length === 0 ? (
            <p className="text-sm text-muted-foreground">No activities yet.</p>
          ) : (
            activities.map((a) => (
              <div
                key={a.id}
                className={
                  a.activity_type === "merged"
                    ? "rounded-md border border-border bg-muted/40 px-3 py-2"
                    : "border-l-2 border-primary pl-3"
                }
              >
                <p className="text-sm font-medium capitalize">
                  {a.activity_type === "merged" ? "Lead merged" : a.activity_type.replaceAll("_", " ")}
                </p>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{a.body}</p>
                <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
