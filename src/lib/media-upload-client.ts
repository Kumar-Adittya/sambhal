/**
 * Browser upload helper for the central media service (client-safe, no secrets).
 * 1. POST /api/media/uploads           -> pending asset + where to PUT
 * 2. PUT the bytes (presigned bucket URL, or the app in server mode), with progress
 * 3. POST /api/media/uploads/:id/complete (direct mode) -> server verifies the real file type
 * Never throws: failures come back as a short, human message.
 */
import type { MediaModule } from "@/lib/media-rules";
import { mimeFromFileName } from "@/lib/media-rules";

export type UploadedAsset = {
  id: string;
  url: string;
  thumbnail_url: string | null;
  name: string | null;
  mime_type: string;
  size: number;
  visibility: "public" | "private";
  role: string;
};

export type MediaUploadResult = { ok: true; asset: UploadedAsset } | { ok: false; error: string };

type InitResponse = {
  asset?: UploadedAsset;
  upload?: { method: "PUT"; url: string; headers: Record<string, string>; mode: "direct" | "server" };
  error?: string;
};

function put(
  url: string,
  file: File,
  headers: Record<string, string>,
  onProgress: (pct: number) => void,
): Promise<{ ok: boolean; status: number; body: string }> {
  return new Promise((resolve) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.min(97, Math.round((e.loaded / e.total) * 97)));
    };
    xhr.onload = () => resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, body: xhr.responseText });
    xhr.onerror = () => resolve({ ok: false, status: 0, body: "" });
    xhr.ontimeout = () => resolve({ ok: false, status: 0, body: "" });
    xhr.send(file);
  });
}

function errorFrom(body: string, fallback: string) {
  try {
    const data = JSON.parse(body || "{}") as { error?: string };
    if (typeof data.error === "string" && !/^[a-z_]+$/.test(data.error)) return data.error;
  } catch {
    /* not JSON (e.g. bucket XML error) */
  }
  return fallback;
}

export async function uploadMedia(
  file: File,
  target: { module: MediaModule; role: string; entityId?: string | null },
  onProgress: (pct: number) => void = () => undefined,
): Promise<MediaUploadResult> {
  const mime = file.type || mimeFromFileName(file.name) || "application/octet-stream";
  let init: InitResponse;
  try {
    const res = await fetch("/api/media/uploads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        module: target.module,
        role: target.role,
        entity_id: target.entityId || undefined,
        file_name: file.name,
        mime_type: mime,
        size: file.size,
      }),
    });
    init = (await res.json().catch(() => ({}))) as InitResponse;
    if (!res.ok || !init.asset || !init.upload) {
      return { ok: false, error: init.error && !/^[a-z_]+$/.test(init.error) ? init.error : "Upload failed. Try again." };
    }
  } catch {
    return { ok: false, error: "No connection. Try again." };
  }

  onProgress(1);
  const sent = await put(init.upload.url, file, init.upload.headers, onProgress);
  if (!sent.ok) {
    if (sent.status === 0) return { ok: false, error: "No connection. Try again." };
    if (sent.status === 403 && init.upload.mode === "direct") return { ok: false, error: "The upload link expired. Try again." };
    return { ok: false, error: errorFrom(sent.body, "Upload failed. Try again.") };
  }

  if (init.upload.mode === "server") {
    try {
      const data = JSON.parse(sent.body || "{}") as { asset?: UploadedAsset };
      onProgress(100);
      return data.asset ? { ok: true, asset: data.asset } : { ok: false, error: "Upload failed. Try again." };
    } catch {
      return { ok: false, error: "Upload failed. Try again." };
    }
  }

  try {
    const res = await fetch(`/api/media/uploads/${init.asset.id}/complete`, { method: "POST" });
    const data = (await res.json().catch(() => ({}))) as { asset?: UploadedAsset; error?: string };
    if (!res.ok || !data.asset) return { ok: false, error: errorFrom(JSON.stringify(data), "Upload failed. Try again.") };
    onProgress(100);
    return { ok: true, asset: data.asset };
  } catch {
    return { ok: false, error: "No connection. Try again." };
  }
}
