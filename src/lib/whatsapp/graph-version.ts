/**
 * Single source for the WhatsApp Cloud API Graph version.
 * v21.0 expires 2027-01-21 (Meta Graph API versions page); default to v25.0
 * (supported until 2028-07-29). Override with WHATSAPP_GRAPH_VERSION.
 */
export const DEFAULT_WA_GRAPH_VERSION = "v25.0";

export function waGraphVersion(): string {
  const fromEnv = process.env.WHATSAPP_GRAPH_VERSION?.trim();
  return fromEnv && /^v\d+\.\d+$/.test(fromEnv) ? fromEnv : DEFAULT_WA_GRAPH_VERSION;
}
