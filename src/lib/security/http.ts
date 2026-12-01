import { NextResponse } from "next/server";
import { headers } from "next/headers";

export function jsonError(
  status: number,
  error: string,
  extra?: Record<string, unknown>,
) {
  return NextResponse.json({ error, ...extra }, { status });
}

/** True when middleware marked this request as an API call. */
export async function isApiRequest() {
  const h = await headers();
  return h.get("x-sambhal-api") === "1";
}

export type ApiOk<T> = { ok: true } & T;
export type ApiErr = { ok: false; response: NextResponse };
export type ApiResult<T> = ApiOk<T> | ApiErr;

export function apiUnauthorized(extra?: Record<string, unknown>): ApiErr {
  return { ok: false, response: jsonError(401, "unauthorized", extra) };
}

export function apiForbidden(extra?: Record<string, unknown>): ApiErr {
  return { ok: false, response: jsonError(403, "forbidden", extra) };
}

export function apiNotFound(error = "not_found"): ApiErr {
  return { ok: false, response: jsonError(404, error) };
}

export function apiBadRequest(error: string, extra?: Record<string, unknown>): ApiErr {
  return { ok: false, response: jsonError(400, error, extra) };
}
