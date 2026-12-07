"use client";

import {
  Ban,
  Copy,
  Download,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import { StatusAction } from "@/components/portal/forms";
import { CampaignEditButton } from "@/components/campaigns/campaign-create-menu";
import type { LeadContact, MetaTemplateOption, SegmentOption } from "@/components/campaigns/message-campaign-form";
import type { TemplateRow } from "@/components/campaigns/template-studio";

export type CampaignRow = {
  id: string;
  status: string;
  channel: string | null;
  sent_count: number;
  meta_template_name?: string | null;
};

export function campaignHasRun(c: CampaignRow) {
  return ["sending", "sent"].includes(c.status) || Number(c.sent_count || 0) > 0;
}

export function CampaignRowActions({
  campaign,
  templates,
  metaTemplates,
  leads,
  segments,
  businessName,
}: {
  campaign: CampaignRow;
  templates: TemplateRow[];
  metaTemplates: MetaTemplateOption[];
  leads: LeadContact[];
  segments: SegmentOption[];
  businessName: string;
}) {
  const status = campaign.status;
  const ran = campaignHasRun(campaign);
  const isDraft = status === "draft";
  const fallback =
    campaign.channel === "whatsapp" && !campaign.meta_template_name
      ? metaTemplates.find(
          (t) => String(t.status).toLowerCase() === "approved" && t.name === "hello_world",
        ) || metaTemplates.find((t) => String(t.status).toLowerCase() === "approved")
      : null;

  if (isDraft) {
    return (
      <div className="ml-auto flex max-w-[16.5rem] flex-wrap items-center justify-end gap-0.5">
        <CampaignEditButton
          campaignId={campaign.id}
          templates={templates}
          metaTemplates={metaTemplates}
          leads={leads}
          segments={segments}
          businessName={businessName}
        />
        <StatusAction
          action="/api/campaigns"
          method="DELETE"
          body={{ id: campaign.id }}
          label="Delete"
          variant="ghost"
          confirmMessage="Delete this draft campaign?"
          icon={<Trash2 className="h-4 w-4" />}
        />
      </div>
    );
  }

  return (
    <div className="ml-auto flex max-w-[16.5rem] flex-wrap items-center justify-end gap-0.5">
      {status === "scheduled" ? (
        <CampaignEditButton
          campaignId={campaign.id}
          templates={templates}
          metaTemplates={metaTemplates}
          leads={leads}
          segments={segments}
          businessName={businessName}
        />
      ) : null}
      {!ran && ["scheduled", "paused"].includes(status) ? (
        <StatusAction
          action="/api/campaigns"
          method="PATCH"
          body={{
            id: campaign.id,
            action: "run_now",
            ...(fallback
              ? {
                  meta_template_name: fallback.name,
                  meta_template_language: fallback.language,
                }
              : {}),
          }}
          label="Run now"
          variant="ghost"
          icon={<Play className="h-4 w-4" />}
        />
      ) : null}
      {["scheduled", "sending"].includes(status) ? (
        <StatusAction
          action="/api/campaigns"
          method="PATCH"
          body={{ id: campaign.id, action: "pause" }}
          label="Pause"
          variant="ghost"
          icon={<Pause className="h-4 w-4" />}
        />
      ) : null}
      {status === "paused" ? (
        <StatusAction
          action="/api/campaigns"
          method="PATCH"
          body={{ id: campaign.id, action: "resume" }}
          label="Resume"
          variant="ghost"
          icon={<Play className="h-4 w-4" />}
        />
      ) : null}
      {["scheduled", "sending", "paused"].includes(status) ? (
        <StatusAction
          action="/api/campaigns"
          method="PATCH"
          body={{ id: campaign.id, action: "cancel" }}
          label="Cancel"
          variant="ghost"
          confirmMessage="Cancel this campaign?"
          icon={<Ban className="h-4 w-4" />}
        />
      ) : null}
      <StatusAction
        action="/api/campaigns"
        method="PATCH"
        body={{ id: campaign.id, action: "duplicate" }}
        label="Duplicate"
        variant="ghost"
        icon={<Copy className="h-4 w-4" />}
      />
      <a
        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--foreground)] hover:bg-[var(--muted)]"
        href={`/api/communications/reports?campaign_id=${campaign.id}`}
        title="Report CSV"
        aria-label="Report CSV"
      >
        <Download className="h-4 w-4" />
      </a>
      {!ran ? (
        <StatusAction
          action="/api/campaigns"
          method="DELETE"
          body={{ id: campaign.id }}
          label="Delete"
          variant="ghost"
          confirmMessage="Delete this campaign?"
          icon={<Trash2 className="h-4 w-4" />}
        />
      ) : null}
    </div>
  );
}
