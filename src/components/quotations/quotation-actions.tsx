"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
    <div className="space-y-4 rounded-lg border border-[var(--border)] p-4">
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-foreground">Send & download</h2>
        <p className="text-sm text-[var(--muted-foreground)]">
          Open WhatsApp with a ready message, or download Excel / Word copies.
        </p>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
        <div>
          <Label htmlFor="wa_phone">WhatsApp number</Label>
          <Input
            id="wa_phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="9198XXXXXXXX"
          />
        </div>
        <Button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError(null);
              const digits = phone.replace(/\D/g, "");
              if (!digits) {
                setError("Enter a WhatsApp number.");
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
          Open WhatsApp
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" onClick={() => download("xlsx")}>
          Download Excel
        </Button>
        <Button type="button" variant="outline" onClick={() => download("docx")}>
          Download Word
        </Button>
      </div>
    </div>
  );
}
