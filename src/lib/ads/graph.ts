/** Official Meta Graph API helpers. Version pinned; override via META_GRAPH_API_VERSION. */

export function graphApiVersion() {
  const raw = process.env.META_GRAPH_API_VERSION?.trim();
  if (raw && /^v\d+\.\d+$/.test(raw)) return raw;
  return "v21.0";
}

export function graphBaseUrl() {
  return `https://graph.facebook.com/${graphApiVersion()}`;
}

export function metaAppId() {
  return process.env.META_APP_ID?.trim() || "";
}

export function metaAppSecret() {
  return process.env.META_APP_SECRET?.trim() || "";
}

export function metaOAuthConfigured() {
  return Boolean(metaAppId() && metaAppSecret());
}

export type GraphError = {
  message: string;
  type?: string;
  code?: number;
  error_subcode?: number;
  fbtrace_id?: string;
};

export async function graphGet<T = Record<string, unknown>>(
  path: string,
  accessToken: string,
  params: Record<string, string> = {},
): Promise<{ ok: true; data: T } | { ok: false; error: GraphError; status: number }> {
  const url = new URL(path.startsWith("http") ? path : `${graphBaseUrl()}${path}`);
  url.searchParams.set("access_token", accessToken);
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") url.searchParams.set(k, v);
  }
  const res = await fetch(url.toString(), { method: "GET" });
  const json = (await res.json().catch(() => ({}))) as {
    error?: GraphError;
  } & T;
  if (!res.ok || json.error) {
    return {
      ok: false,
      status: res.status,
      error: json.error || { message: `graph_http_${res.status}` },
    };
  }
  return { ok: true, data: json as T };
}

export async function graphPost<T = Record<string, unknown>>(
  path: string,
  accessToken: string,
  body: Record<string, string>,
): Promise<{ ok: true; data: T } | { ok: false; error: GraphError; status: number }> {
  const url = new URL(path.startsWith("http") ? path : `${graphBaseUrl()}${path}`);
  const form = new URLSearchParams({ ...body, access_token: accessToken });
  const res = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: form.toString(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    error?: GraphError;
  } & T;
  if (!res.ok || json.error) {
    return {
      ok: false,
      status: res.status,
      error: json.error || { message: `graph_http_${res.status}` },
    };
  }
  return { ok: true, data: json as T };
}

export async function graphDelete<T = Record<string, unknown>>(
  path: string,
  accessToken: string,
): Promise<{ ok: true; data: T } | { ok: false; error: GraphError; status: number }> {
  const url = new URL(path.startsWith("http") ? path : `${graphBaseUrl()}${path}`);
  url.searchParams.set("access_token", accessToken);
  const res = await fetch(url.toString(), { method: "DELETE" });
  const json = (await res.json().catch(() => ({}))) as {
    error?: GraphError;
  } & T;
  if (!res.ok || json.error) {
    return {
      ok: false,
      status: res.status,
      error: json.error || { message: `graph_http_${res.status}` },
    };
  }
  return { ok: true, data: json as T };
}

/**
 * Permissions requested for Lead Ads connection + asset discovery.
 * Sourced from Meta Lead Ads / Page subscribed_apps docs — not invented.
 * App Review may be required for production use outside app roles.
 */
export const META_OAUTH_SCOPES = [
  "ads_management",
  "ads_read",
  "business_management",
  "leads_retrieval",
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_metadata",
  "pages_manage_ads",
] as const;

export type MetaOauthScope = (typeof META_OAUTH_SCOPES)[number];

export const REQUIRED_LEADGEN_SCOPES: MetaOauthScope[] = [
  "leads_retrieval",
  "pages_show_list",
  "pages_manage_metadata",
  "pages_read_engagement",
  "ads_management",
];
