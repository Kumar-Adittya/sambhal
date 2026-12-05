"use client";

import Link from "next/link";
import { Building2, Calendar, MessageCircle, UserRound, X } from "lucide-react";
import { formatInr } from "@/lib/utils";

export type LeadDetails = {
  name: string | null;
  phone: string | null;
  source: string | null;
  budgetMin: number | null;
  budgetMax: number | null;
  propertyTitle: string | null;
  propertyLocality: string | null;
  assigneeName: string | null;
  followUpRequired: boolean;
  conversationStatus: string;
};

function initials(name: string | null, phone: string | null) {
  const raw = (name || phone || "?").trim();
  const parts = raw.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  return raw.slice(0, 2).toUpperCase();
}

function formatBudget(min: number | null, max: number | null) {
  if (min == null && max == null) return null;
  if (min != null && max != null) return `Budget ${formatInr(min)}–${formatInr(max)}`;
  if (min != null) return `Budget from ${formatInr(min)}`;
  return `Budget up to ${formatInr(max!)}`;
}

function statusTone(status: string) {
  const s = status.toLowerCase();
  if (s === "pending") return "bg-[var(--warning-soft)] text-[var(--warning)]";
  if (s === "assigned") return "bg-[var(--brand-soft)] text-[var(--brand-soft-foreground)]";
  if (s === "resolved") return "bg-[var(--muted)] text-[var(--muted-foreground)]";
  return "bg-[var(--success-soft)] text-[var(--success)]";
}

export function LeadDetailsModal({
  open,
  details,
  onClose,
  leadId,
}: {
  open: boolean;
  details: LeadDetails;
  onClose: () => void;
  leadId?: string | null;
}) {
  if (!open) return null;

  const propertyLine =
    [details.propertyTitle, details.propertyLocality].filter(Boolean).join(" · ") ||
    "No property linked yet";
  const budget = formatBudget(details.budgetMin, details.budgetMax);

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Lead details"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border)] px-5 py-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--foreground)]">Lead details</h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              Contact, property interest, and assignment.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[var(--muted-foreground)] hover:bg-[var(--muted)]"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--brand-soft)] text-sm font-semibold text-[var(--brand-soft-foreground)]">
              {initials(details.name, details.phone)}
            </div>
            <div className="min-w-0">
              <p className="truncate font-semibold text-[var(--foreground)]">
                {details.name || "Unknown contact"}
              </p>
              <p className="text-sm text-[var(--muted-foreground)]">
                {details.phone || "No phone on file"}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/40 p-3">
            <div className="flex items-start gap-2.5">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--brand-soft)] text-[var(--primary)]">
                <Building2 className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--foreground)]">{propertyLine}</p>
                {budget ? (
                  <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">{budget}</p>
                ) : null}
              </div>
            </div>
          </div>

          <div className="space-y-2.5 text-sm">
            <div className="flex items-center gap-2.5 text-[var(--muted-foreground)]">
              <UserRound className="h-4 w-4 shrink-0" />
              <span>
                Assigned to{" "}
                <span className="font-medium text-[var(--foreground)]">
                  {details.assigneeName || "Unassigned"}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-[var(--muted-foreground)]">
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>
                Lead source{" "}
                <span className="font-medium text-[var(--foreground)]">
                  {details.source || "WhatsApp inbox"}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-[var(--muted-foreground)]">
              <Calendar className="h-4 w-4 shrink-0" />
              <span>
                Follow-up{" "}
                <span className="font-medium text-[var(--foreground)]">
                  {details.followUpRequired ? "Required" : "Not scheduled"}
                </span>
              </span>
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs text-[var(--muted-foreground)]">Conversation status</p>
            <span
              className={`inline-flex rounded-full px-2.5 py-1 text-xs font-medium capitalize ${statusTone(details.conversationStatus)}`}
            >
              {details.conversationStatus}
            </span>
          </div>

          <div className="rounded-lg border border-[var(--primary)]/20 bg-[var(--brand-soft)] px-3 py-3">
            <p className="text-xs font-semibold text-[var(--brand-soft-foreground)]">
              Property match
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--muted-foreground)]">
              This lead&apos;s preferred location and budget can guide brochure recommendations.
            </p>
          </div>

          {leadId ? (
            <Link
              href={`/portal/leads/${leadId}`}
              onClick={onClose}
              className="inline-flex h-9 items-center justify-center rounded-md border border-[var(--border)] bg-[var(--card)] px-3 text-sm font-medium text-[var(--foreground)] hover:bg-[var(--muted)]"
            >
              Open lead record
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
