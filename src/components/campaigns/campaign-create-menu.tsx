"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, Mail, MessageCircle, Pencil, Plus, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CAMPAIGN_CHANNELS, type CampaignChannel } from "@/lib/campaigns";
import {
  MessageCampaignForm,
  type CampaignFormInitial,
  type LeadContact,
  type MetaTemplateOption,
  type SegmentOption,
} from "./message-campaign-form";
import type { TemplateRow } from "./template-studio";

const CHANNEL_ICONS: Record<CampaignChannel, typeof MessageCircle> = {
  whatsapp: MessageCircle,
  email: Mail,
  sms: Smartphone,
};

export function CampaignCreateMenu({
  templates,
  metaTemplates,
  leads,
  segments,
  businessName,
}: {
  templates: TemplateRow[];
  metaTemplates: MetaTemplateOption[];
  leads: LeadContact[];
  segments: SegmentOption[];
  businessName: string;
}) {
  const [open, setOpen] = useState(false);
  const [channel, setChannel] = useState<CampaignChannel | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <div className="relative" ref={menuRef}>
        <Button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-haspopup="menu"
        >
          <Plus className="h-4 w-4" />
          Create
          <ChevronDown className="h-4 w-4" />
        </Button>
        {open ? (
          <div
            role="menu"
            aria-label="Campaign channel"
            className="absolute right-0 z-30 mt-2 w-52 overflow-hidden rounded-md border border-[var(--border)] bg-card py-1 shadow-lg"
          >
            {CAMPAIGN_CHANNELS.map((c) => {
              const Icon = CHANNEL_ICONS[c.id];
              return (
                <button
                  key={c.id}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[var(--muted)]"
                  onClick={() => {
                    setChannel(c.id);
                    setOpen(false);
                  }}
                >
                  <Icon className="h-4 w-4" />
                  {c.label}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {channel ? (
        <CampaignFormModal
          title={`Create ${CAMPAIGN_CHANNELS.find((c) => c.id === channel)?.label} campaign`}
          onClose={() => setChannel(null)}
        >
          <MessageCampaignForm
            templates={templates}
            metaTemplates={metaTemplates}
            leads={leads}
            segments={segments}
            businessName={businessName}
            lockedChannel={channel}
            onSuccess={() => setChannel(null)}
          />
        </CampaignFormModal>
      ) : null}
    </>
  );
}

export function CampaignFormModal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:p-8"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative my-4 max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-[var(--border)] bg-card p-5 shadow-xl"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <Button type="button" size="icon" variant="ghost" onClick={onClose} aria-label="Close">
            <X className="h-4 w-4" />
          </Button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function CampaignEditButton({
  campaignId,
  templates,
  metaTemplates,
  leads,
  segments,
  businessName,
}: {
  campaignId: string;
  templates: TemplateRow[];
  metaTemplates: MetaTemplateOption[];
  leads: LeadContact[];
  segments: SegmentOption[];
  businessName: string;
}) {
  const [open, setOpen] = useState(false);
  const [initial, setInitial] = useState<CampaignFormInitial | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function openEditor() {
    setError(null);
    const res = await fetch(`/api/campaigns?id=${encodeURIComponent(campaignId)}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(typeof data.error === "string" ? data.error : "Could not load campaign");
      return;
    }
    const c = data.campaign as Record<string, unknown>;
    const channel = String(c.channel || "whatsapp") as CampaignChannel;
    const leadIds = Array.isArray(data.audience)
      ? (data.audience as { lead_id?: string | null }[])
          .map((row) => row.lead_id)
          .filter((id): id is string => Boolean(id))
      : [];
    setInitial({
      id: String(c.id),
      channel,
      name: String(c.name || ""),
      template_id: c.template_id ? String(c.template_id) : null,
      meta_template_name: c.meta_template_name ? String(c.meta_template_name) : null,
      meta_template_language: c.meta_template_language ? String(c.meta_template_language) : null,
      message_subject: c.message_subject ? String(c.message_subject) : null,
      message_body: c.message_body ? String(c.message_body) : null,
      skip_no_consent: c.skip_no_consent !== false,
      scheduled_at: c.scheduled_at ? String(c.scheduled_at) : null,
      lead_ids: leadIds,
    });
    setOpen(true);
  }

  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className="h-7 w-7"
        title="Edit"
        aria-label="Edit"
        onClick={() => void openEditor()}
      >
        <Pencil className="h-4 w-4" />
      </Button>
      {error ? (
        <span className="max-w-28 truncate text-xs text-destructive" title={error}>
          {error}
        </span>
      ) : null}
      {open && initial ? (
        <CampaignFormModal title="Edit campaign" onClose={() => setOpen(false)}>
          <MessageCampaignForm
            templates={templates}
            metaTemplates={metaTemplates}
            leads={leads}
            segments={segments}
            businessName={businessName}
            lockedChannel={initial.channel}
            initial={initial}
            onSuccess={() => setOpen(false)}
          />
        </CampaignFormModal>
      ) : null}
    </>
  );
}
