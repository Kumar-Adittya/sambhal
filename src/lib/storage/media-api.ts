/** Shared helpers for media API routes (server only). */
import { NextResponse } from "next/server";
import { MediaError } from "./media-service";

export function mediaErrorResponse(error: unknown) {
  if (error instanceof MediaError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  const e = error as { name?: string; message?: string };
  if (e?.name === "StorageUnavailableError" || e?.message === "object_storage_not_configured") {
    return NextResponse.json(
      { error: "File storage isn't reachable right now. Your other changes are safe. Try the upload again in a minute." },
      { status: 503 },
    );
  }
  console.error("[media] unexpected error", e?.name, e?.message);
  return NextResponse.json({ error: "Upload failed. Try again." }, { status: 500 });
}
