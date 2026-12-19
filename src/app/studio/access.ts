import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Soft PIN gate for /studio while the page is a preview. The PIN lives only
 * on the server (STUDIO_PIN overrides the default) and the browser only ever
 * holds a hash of it in an httpOnly cookie. Changing the PIN logs everyone out.
 */
export const STUDIO_COOKIE = "sambhaal_studio";
export const STUDIO_COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

function studioPin() {
  return process.env.STUDIO_PIN || "rockstar";
}

export function studioToken(pin = studioPin()) {
  return createHash("sha256").update(`sambhaal-studio:${pin}`).digest("hex");
}

function same(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isStudioPin(input: string) {
  return same(studioToken(input.trim()), studioToken());
}

export function hasStudioAccess(cookieValue: string | undefined) {
  return Boolean(cookieValue) && same(cookieValue as string, studioToken());
}
