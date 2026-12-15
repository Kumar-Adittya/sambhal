"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileText, Loader2, Send, Sheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { buildWhatsAppQuotationMessage, type QuotationExportInput } from "@/lib/quotation";
import { whatsappLink } from "@/lib/utils";

export function QuotationActions({
  quotationId,
  exportPayload,
  initialPhone,
}: {
  quotationId: string;
  exportPayload: QuotationExportInput;
  initialPhone?: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [phone, setPhone] = useState(
    initialPhone || exportPayload.recipient_whatsapp || "",
  );
  const [error, setError] = useState<string | null>(null);

  function download(format: "xlsx" | "docx") {
    window.location.href = `/api/quotations/${quotationId}/export?format=${format}`;
  }

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <div>
        <h2 className="text-base font-semibold tracking-tight text-foreground">Send to buyer</h2>
        <p className="text-sm text-muted-foreground">
          Opens WhatsApp with a ready message and marks the quote as sent.
        </p>
      </div>

      <div className="space-y-2">
        <div className="space-y-1.5">
          <Label htmlFor="wa_phone">WhatsApp number</Label>
          <Input
            id="wa_phone"
            type="tel"
            inputMode="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="+91 98XXX XXXXX"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "wa_phone-error" : undefined}
          />
        </div>
        <Button
          type="button"
          className="w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const digits = phone.replace(/\D/g, "");
              if (!digits) {
                setError("Enter the buyer's WhatsApp number.");
                return;
              }
              await fetch(`/api/quotations/${quotationId}`, {
                method: "PATCH",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  recipient_whatsapp: phone,
                  status: "sent",
                }),
              });
              const message = buildWhatsAppQuotationMessage({
                ...exportPayload,
                recipient_whatsapp: phone,
              });
              window.open(whatsappLink(phone, message), "_blank", "noopener,noreferrer");
              router.refresh();
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <Send />}
          Send on WhatsApp
        </Button>
        {error ? (
          <p id="wa_phone-error" className="text-xs text-destructive" role="alert">
            {error}
          </p>
        ) : null}
      </div>

      <div className="space-y-2 border-t border-border pt-4">
        <p className="text-sm font-medium text-foreground">Download a copy</p>
        <div className="grid grid-cols-2 gap-2">
          <Button type="button" variant="outline" onClick={() => download("docx")}>
            <FileText /> Word
          </Button>
          <Button type="button" variant="outline" onClick={() => download("xlsx")}>
            <Sheet /> Excel
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Downloads use a standard table layout for every template.</p>
      </div>
    </div>
  );
}
