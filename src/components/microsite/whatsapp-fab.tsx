"use client";

import { MessageCircle } from "lucide-react";
import { isFictionalPhone, whatsappLink } from "@/lib/utils";

export function WhatsAppFab({
  phone,
  businessName,
  listingTitle,
}: {
  phone: string;
  businessName: string;
  listingTitle?: string;
}) {
  const message = listingTitle
    ? `Hi ${businessName}, I'm interested in ${listingTitle}. Please share more details.`
    : `Hi ${businessName}, I'd like to enquire about your properties.`;

  // Demo microsites use fictional numbers; never send visitors to wa.me.
  if (isFictionalPhone(phone)) return null;
  const href = whatsappLink(phone, message);
  if (!href) return null;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat on WhatsApp"
      className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition hover:scale-105 hover:shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#25D366] focus-visible:ring-offset-2"
    >
      <MessageCircle className="h-7 w-7" strokeWidth={2.2} />
    </a>
  );
}
