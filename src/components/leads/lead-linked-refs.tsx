"use client";

import Link from "next/link";
import { useState } from "react";
import { Building2, ExternalLink, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatInr } from "@/lib/utils";

export type LinkedPropertyRef = {
  id: string;
  title: string | null;
  property_code: string | null;
};

export type LinkedQuotationRef = {
  id: string;
  quotation_number: string;
  status: string;
  total: number | string | null;
  recipient_name: string | null;
  listing_title: string | null;
  validity_date: string | null;
};

export function LinkedPropertyCell({ property }: { property: LinkedPropertyRef | null }) {
  if (!property?.id) {
    return <p className="font-medium">—</p>;
  }
  const label = [property.property_code, property.title].filter(Boolean).join(" · ") || "Property";
  return (
    <p className="font-medium">
      <Link
        href={`/portal/properties/${property.id}`}
        className="inline-flex items-center gap-1.5 text-primary underline-offset-2 hover:underline"
      >
        <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {label}
      </Link>
    </p>
  );
}

export function LinkedQuotationCell({ quotation }: { quotation: LinkedQuotationRef | null }) {
  const [open, setOpen] = useState(false);
  if (!quotation?.id) {
    return <p className="font-medium">—</p>;
  }
  return (
    <>
      <p className="font-medium">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 text-left text-primary underline-offset-2 hover:underline"
        >
          <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {quotation.quotation_number}
          <span className="font-normal text-muted-foreground">· {quotation.status}</span>
        </button>
      </p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Quotation {quotation.quotation_number}</DialogTitle>
            <DialogDescription>Linked quotation for this lead.</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-muted-foreground">Status</p>
                <p className="font-medium capitalize">{quotation.status}</p>
              </div>
              <div>
                <p className="text-muted-foreground">Total</p>
                <p className="font-medium">
                  {quotation.total != null ? formatInr(Number(quotation.total)) : "—"}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-muted-foreground">Recipient</p>
                <p className="font-medium">{quotation.recipient_name || "—"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-muted-foreground">Property on quotation</p>
                <p className="font-medium">{quotation.listing_title || "—"}</p>
              </div>
              <div className="col-span-2">
                <p className="text-muted-foreground">Valid until</p>
                <p className="font-medium">{quotation.validity_date || "—"}</p>
              </div>
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Close
            </Button>
            <Button asChild>
              <Link href={`/portal/quotations/${quotation.id}`}>
                Open quotation <ExternalLink className="h-4 w-4" aria-hidden />
              </Link>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
