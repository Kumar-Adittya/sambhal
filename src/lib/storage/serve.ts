/** Byte responses for locally stored media, with Range support (Safari/iOS video). Server only. */
import { NextResponse } from "next/server";

export function bytesResponse(
  request: Request,
  body: Buffer,
  headers: Record<string, string>,
): NextResponse {
  const base = {
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
    ...headers,
  };
  const range = request.headers.get("range");
  const m = range ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
  if (m && (m[1] || m[2])) {
    const size = body.byteLength;
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    start = Math.max(0, start);
    end = Math.min(end, size - 1);
    if (start > end || start >= size) {
      return new NextResponse(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
    }
    const chunk = body.subarray(start, end + 1);
    return new NextResponse(new Uint8Array(chunk), {
      status: 206,
      headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(chunk.byteLength) },
    });
  }
  return new NextResponse(new Uint8Array(body), {
    status: 200,
    headers: { ...base, "Content-Length": String(body.byteLength) },
  });
}
