"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function AdminRequestActions({
  requestId,
  accountId,
  status,
  planCode,
}: {
  requestId: string;
  accountId: string;
  status: string;
  planCode: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("upi");
  const [txn, setTxn] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  async function run(body: Record<string, unknown>) {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/subscription-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || data.ok === false) {
        setMessage(data.error || "Action failed");
        return;
      }
      setMessage("Saved");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  const open = ["pending", "under_review"].includes(status);

  return (
    <div className="space-y-3 border-t border-border pt-3">
      <Input
        value={remarks}
        onChange={(e) => setRemarks(e.target.value)}
        placeholder="Internal remarks"
      />
      {open ? (
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run({ action: "under_review", request_id: requestId, remarks: remarks || null })
            }
          >
            Mark under review
          </Button>
          <Button
            size="sm"
            disabled={pending}
            onClick={() =>
              run({
                action: "approve",
                request_id: requestId,
                remarks: remarks || null,
              })
            }
          >
            Approve {planCode}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={pending}
            onClick={() =>
              run({ action: "reject", request_id: requestId, remarks: remarks || null })
            }
          >
            Reject
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end gap-2">
        <Input
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount INR"
          className="w-28"
        />
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value)}
          className="h-10 rounded-md border border-border px-2 text-sm"
        >
          <option value="upi">UPI</option>
          <option value="bank_transfer">Bank Transfer</option>
          <option value="cash">Cash</option>
          <option value="other">Other</option>
        </select>
        <Input
          value={txn}
          onChange={(e) => setTxn(e.target.value)}
          placeholder="Txn / reference"
          className="w-40"
        />
        <Button
          size="sm"
          variant="secondary"
          disabled={pending || !amount}
          onClick={() =>
            run({
              action: "record_payment",
              account_id: accountId,
              request_id: requestId,
              amount_inr: Number(amount),
              payment_method: method,
              transaction_reference: txn || null,
              verification_status: "unverified",
              internal_remarks: remarks || null,
            })
          }
        >
          Record payment
        </Button>
        <Button
          size="sm"
          disabled={pending || !amount}
          onClick={() =>
            run({
              action: "record_payment",
              account_id: accountId,
              request_id: requestId,
              amount_inr: Number(amount),
              payment_method: method,
              transaction_reference: txn || null,
              verification_status: "verified",
              internal_remarks: remarks || null,
            })
          }
        >
          Record & verify
        </Button>
      </div>
      {message ? <p className="text-xs text-muted-foreground">{message}</p> : null}
    </div>
  );
}
