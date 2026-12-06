import { redirect } from "next/navigation";

/**
 * Canonical Integrations → WhatsApp entry (Phase 2).
 * Setup UI lives on /portal/whatsapp so existing bookmarks keep working.
 */
export default function SettingsIntegrationsWhatsAppPage() {
  redirect("/portal/whatsapp");
}
