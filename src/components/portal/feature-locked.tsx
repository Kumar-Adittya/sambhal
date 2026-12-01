import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Shown when a dealer opens a setup surface without the paid entitlement. */
export function FeatureLocked({
  featureLabel,
  featureKey,
}: {
  featureLabel: string;
  featureKey: string;
}) {
  return (
    <div className="mx-auto max-w-lg space-y-4 rounded-lg border border-border bg-card p-6 text-center">
      <h1 className="text-xl font-semibold tracking-tight">{featureLabel} is not on your plan</h1>
      <p className="text-sm text-muted-foreground">
        This setup is available only after Super Admin activates entitlement{" "}
        <code className="rounded bg-muted px-1 py-0.5 text-xs">{featureKey}</code> for your
        account (cash / manual subscription approval). Existing data is kept; setup stays locked
        until the feature is enabled.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button asChild>
          <Link href="/portal/billing">View plans / request upgrade</Link>
        </Button>
        <Button asChild variant="secondary">
          <Link href="/portal">Back to dashboard</Link>
        </Button>
      </div>
    </div>
  );
}
