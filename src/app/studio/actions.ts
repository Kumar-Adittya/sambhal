"use server";

import { cookies } from "next/headers";
import { isStudioPin, studioToken, STUDIO_COOKIE, STUDIO_COOKIE_MAX_AGE } from "./access";

export type UnlockState = { error: string | null };

export async function unlockStudio(_prev: UnlockState, formData: FormData): Promise<UnlockState> {
  const pin = String(formData.get("pin") ?? "");
  if (!pin.trim()) return { error: "Enter the PIN to continue." };
  if (!isStudioPin(pin)) {
    // A short pause makes guessing slower.
    await new Promise((r) => setTimeout(r, 600));
    return { error: "That PIN isn't right. Please try again." };
  }
  const jar = await cookies();
  jar.set(STUDIO_COOKIE, studioToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/studio",
    maxAge: STUDIO_COOKIE_MAX_AGE,
  });
  return { error: null };
}
