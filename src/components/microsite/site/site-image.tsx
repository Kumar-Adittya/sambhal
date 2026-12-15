"use client";

import Image from "next/image";
import { useState } from "react";
import { Building2, Home, Store, Trees } from "lucide-react";
import { cn } from "@/lib/utils";

/** Hosts next/image is configured for (next.config.ts). Anything else uses a plain lazy <img>. */
function optimisable(src: string) {
  if (src.startsWith("/")) return !src.startsWith("//");
  try {
    const host = new URL(src).hostname;
    return host === "images.unsplash.com" || host.endsWith(".supabase.co");
  } catch {
    return false;
  }
}

/**
 * Cover image for the public site. Fills its (relative, sized) parent, honours a focal point, and
 * falls back to a quiet icon panel when the photo is missing or fails, never a stock photo.
 */
export function SiteImage({
  src,
  alt,
  sizes = "(max-width: 768px) 100vw, 33vw",
  priority = false,
  focus,
  kind,
  className,
  fallbackLabel = "Photos on request",
}: {
  src: string | null | undefined;
  alt: string;
  sizes?: string;
  priority?: boolean;
  focus?: { x: number; y: number };
  kind?: "residential" | "commercial" | "plot";
  className?: string;
  fallbackLabel?: string;
}) {
  const [failed, setFailed] = useState(false);
  const style = focus ? { objectPosition: `${focus.x}% ${focus.y}%` } : undefined;

  if (!src || failed) {
    const Icon = kind === "commercial" ? Store : kind === "plot" ? Trees : src === undefined ? Building2 : Home;
    return (
      <div
        className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[var(--ms-soft)] text-[var(--ms-muted)]"
        aria-hidden
      >
        <Icon className="h-7 w-7" strokeWidth={1.5} />
        <span className="text-xs font-medium">{fallbackLabel}</span>
      </div>
    );
  }

  const cls = cn("ms-img object-cover", className);
  if (optimisable(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={cls}
        style={style}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      loading={priority ? "eager" : "lazy"}
      decoding="async"
      className={cn("absolute inset-0 h-full w-full", cls)}
      style={style}
      onError={() => setFailed(true)}
    />
  );
}
