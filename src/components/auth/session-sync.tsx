"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const CHANNEL = "sambhal-auth";
const STORAGE_KEY = "sambhal-auth-event";

type AuthEvent = { type: "logout"; at: number };

function isProtectedPath(path: string) {
  return path.startsWith("/portal") || path.startsWith("/admin");
}

/** Tell every other tab in this browser that the session ended. */
export function broadcastLogout() {
  const message: AuthEvent = { type: "logout", at: Date.now() };
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage(message);
    channel.close();
  } catch {
    // BroadcastChannel is unavailable; the storage event below still reaches other tabs.
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(message));
  } catch {
    // Private mode or blocked storage.
  }
}

/**
 * Listens for a logout from another tab and leaves signed-in screens.
 * BroadcastChannel does not deliver the message to the tab that sent it.
 */
export function AuthSessionSync() {
  const router = useRouter();

  useEffect(() => {
    let handledAt = 0;

    function leave() {
      const now = Date.now();
      if (now - handledAt < 1000) return;
      handledAt = now;

      const path = window.location.pathname;
      if (path === "/login" || path.startsWith("/login/")) return;
      if (isProtectedPath(path)) {
        router.replace("/login");
      }
      router.refresh();
    }

    function onMessage(data: unknown) {
      if (data && typeof data === "object" && (data as AuthEvent).type === "logout") {
        leave();
      }
    }

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(CHANNEL);
      channel.onmessage = (event) => onMessage(event.data);
    } catch {
      channel = null;
    }

    function onStorage(event: StorageEvent) {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      try {
        onMessage(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed storage payloads.
      }
    }

    window.addEventListener("storage", onStorage);
    return () => {
      channel?.close();
      window.removeEventListener("storage", onStorage);
    };
  }, [router]);

  return null;
}
