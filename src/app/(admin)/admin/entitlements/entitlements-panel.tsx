"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type Row = {
  feature_key: string;
  plan_default: boolean | number;
  override_mode: string;
  effective: boolean | number;
  source: string;
  expires_at: string | null;
};

export function TenantEntitlementsPanel({
  accountId,
  planCode,
  rows,
}: {
  accountId: string;
  planCode: string;
  rows: Row[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [reason, setReason] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [limitDrafts, setLimitDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);

  async function save(body: Record<string, unknown>) {
    setPending(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/features", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          account_id: accountId,
          reason: reason || null,
          expires_at: expiresAt || null,
          ...body,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || "Save failed");
        return;
      }
      setMessage("Entitlement updated");
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>
          Effective access · plan {planCode}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for override (optional)"
          />
          <Input
            type="datetime-local"
            value={expiresAt}
            onChange={(e) => setExpiresAt(e.target.value)}
            placeholder="Temporary expiry"
          />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-muted-foreground">
                <th className="py-2 pr-2 font-medium">Feature</th>
                <th className="py-2 pr-2 font-medium">Plan default</th>
                <th className="py-2 pr-2 font-medium">Override</th>
                <th className="py-2 pr-2 font-medium">Effective</th>
                <th className="py-2 pr-2 font-medium">Source</th>
                <th className="py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const isLimit = r.feature_key.startsWith("max_");
                return (
                  <tr key={r.feature_key} className="border-b border-border/70 align-top">
                    <td className="py-2 pr-2 font-medium">{r.feature_key}</td>
                    <td className="py-2 pr-2">{String(r.plan_default)}</td>
                    <td className="py-2 pr-2 capitalize">
                      {r.override_mode}
                      {r.expires_at ? (
                        <span className="block text-xs text-muted-foreground">
                          until {r.expires_at}
                        </span>
                      ) : null}
                    </td>
                    <td className="py-2 pr-2">{String(r.effective)}</td>
                    <td className="py-2 pr-2 text-xs">{r.source}</td>
                    <td className="py-2">
                      <div className="flex flex-wrap gap-1">
                        {isLimit ? (
                          <>
                            <Input
                              className="h-8 w-20"
                              value={limitDrafts[r.feature_key] ?? String(r.effective)}
                              onChange={(e) =>
                                setLimitDrafts((d) => ({
                                  ...d,
                                  [r.feature_key]: e.target.value,
                                }))
                              }
                            />
                            <Button
                              size="sm"
                              disabled={pending}
                              onClick={() =>
                                save({
                                  feature_key: r.feature_key,
                                  mode: "limit",
                                  limit_value: Number(
                                    limitDrafts[r.feature_key] ?? r.effective,
                                  ),
                                })
                              }
                            >
                              Set limit
                            </Button>
                          </>
                        ) : (
                          <>
                            <Button
                              size="sm"
                              disabled={pending}
                              onClick={() =>
                                save({ feature_key: r.feature_key, mode: "enabled", enabled: true })
                              }
                            >
                              Enable
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={pending}
                              onClick={() =>
                                save({
                                  feature_key: r.feature_key,
                                  mode: "disabled",
                                  enabled: false,
                                })
                              }
                            >
                              Disable
                            </Button>
                          </>
                        )}
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={pending}
                          onClick={() =>
                            save({ feature_key: r.feature_key, reset: true, mode: "inherit" })
                          }
                        >
                          Reset
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {message ? <p className="text-sm text-muted-foreground">{message}</p> : null}
      </CardContent>
    </Card>
  );
}
