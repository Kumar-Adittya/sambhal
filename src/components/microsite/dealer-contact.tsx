import { Mail, MapPin, Phone } from "lucide-react";
import type { PublicDealer } from "@/lib/types";
import { EnquiryForm } from "./lead-forms";

export function dealerPhone(dealer: PublicDealer) {
  return dealer.contact_whatsapp || dealer.whatsapp_number || dealer.contact_phone || dealer.mobile;
}

export function DealerContactSection({ dealer }: { dealer: PublicDealer }) {
  return (
    <section className="grid gap-8 lg:grid-cols-2">
      <div className="space-y-4">
        <h2 className="font-display text-3xl text-[var(--ms-ink)]">Get in touch</h2>
        <p className="max-w-md text-[var(--muted-foreground)]">
          Speak with {dealer.owner_name} at {dealer.business_name} about homes in{" "}
          {dealer.city || "your city"}.
        </p>
        <ul className="space-y-3 text-sm">
          <li className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-[var(--ms-accent)]" />
            {dealer.contact_phone || dealer.mobile}
          </li>
          {(dealer.contact_email || dealer.email) && (
            <li className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[var(--ms-accent)]" />
              {dealer.contact_email || dealer.email}
            </li>
          )}
          {dealer.business_address && (
            <li className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 text-[var(--ms-accent)]" />
              <span>
                {dealer.business_address}
                {dealer.maps_url && (
                  <>
                    {" · "}
                    <a
                      href={dealer.maps_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-2"
                    >
                      Open map
                    </a>
                  </>
                )}
              </span>
            </li>
          )}
        </ul>
      </div>
      <div className="rounded-xl border border-[var(--border)] bg-white p-5 shadow-sm">
        <EnquiryForm
          accountId={dealer.account_id}
          slug={dealer.slug}
          source="website"
          submitLabel="Send microsite enquiry"
        />
      </div>
    </section>
  );
}
