"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminPricingForm() {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [channel, setChannel] = useState("whatsapp");
  const [category, setCategory] = useState("utility");
  const [destination, setDestination] = useState("IN");
  const [providerPaise, setProviderPaise] = useState("40");
  const [markupPaise, setMarkupPaise] = useState("10");
  const [taxBps, setTaxBps] = useState("1800");
  const [status, setStatus] = useState("draft");

  function submit() {
    setMessage(null);
    startTransition(async () => {
      const res = await fetch("/api/admin/communications/pricing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channel,
          category,
          destination,
          provider_paise: Number(providerPaise),
          markup_paise: Number(markupPaise),
          tax_bps: Number(taxBps),
          unit_label: "message",
          status,
          verification_source: "admin_ui",
        }),
      });
      const json = (await res.json()) as { error?: string; price?: { id: string } };
      if (!res.ok) {
        setMessage(json.error || "create_failed");
        return;
      }
      setMessage(`Created price version ${json.price?.id || ""}`.trim());
      window.location.reload();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create price version</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-3 text-sm">
        <label className="space-y-1">
          <span>Channel</span>
          <select
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={channel}
            onChange={(e) => setChannel(e.target.value)}
          >
            <option value="sms">sms</option>
            <option value="email">email</option>
            <option value="whatsapp">whatsapp</option>
            <option value="call">call</option>
          </select>
        </label>
        <label className="space-y-1">
          <span>Category</span>
          <input
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="utility / marketing / promotional"
          />
        </label>
        <label className="space-y-1">
          <span>Destination</span>
          <input
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
          />
        </label>
        <label className="space-y-1">
          <span>Provider paise</span>
          <input
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={providerPaise}
            onChange={(e) => setProviderPaise(e.target.value)}
          />
        </label>
        <label className="space-y-1">
          <span>Markup paise</span>
          <input
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={markupPaise}
            onChange={(e) => setMarkupPaise(e.target.value)}
          />
        </label>
        <label className="space-y-1">
          <span>Tax bps</span>
          <input
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={taxBps}
            onChange={(e) => setTaxBps(e.target.value)}
          />
        </label>
        <label className="space-y-1">
          <span>Status</span>
          <select
            className="w-full rounded border border-[var(--border)] bg-transparent px-3 py-2"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="draft">draft</option>
            <option value="verified">verified</option>
            <option value="active">active</option>
          </select>
        </label>
        <div className="flex items-end">
          <Button type="button" disabled={pending} onClick={submit}>
            Save version
          </Button>
        </div>
        {message ? (
          <p className="md:col-span-3 text-[var(--muted-foreground)]">{message}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
