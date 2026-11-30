import Link from "next/link";
import { PropertyForm } from "@/components/forms/property-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NewPropertyPage() {
  return (
    <div className="space-y-4 animate-rise">
      <div>
        <Link href="/portal/properties" className="text-sm text-[var(--muted-foreground)] hover:underline">
          ← Inventory
        </Link>
        <h1 className="mt-2 text-2xl font-semibold leading-8 tracking-tight text-foreground">New property</h1>
      </div>
      <Card>
        <CardHeader>
          <CardTitle className="font-display">Listing details</CardTitle>
        </CardHeader>
        <CardContent>
          <PropertyForm mode="create" />
        </CardContent>
      </Card>
    </div>
  );
}
