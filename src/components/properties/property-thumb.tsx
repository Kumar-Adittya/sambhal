"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Home, Store } from "lucide-react";
import { thumbnailUrl } from "@/lib/media-rules";
import { cn } from "@/lib/utils";

/**
 * Small listing photo with a calm fallback. Uses the first photo (the cover);
 * falls back to an icon tile for the category when there is no photo or it fails to load.
 */
export function PropertyThumb({
  src,
  category,
  alt = "",
  className,
}: {
  src?: string | null;
  category?: string | null;
  alt?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const imgRef = useRef<HTMLImageElement>(null);
  // A photo that failed before hydration never fires onError, so check once on mount
  // and show the fallback tile instead of a broken-image icon.
  useEffect(() => {
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth === 0) setFailed(true);
  }, [src]);
  const Icon = category === "commercial" ? Store : category === "industrial" ? Building2 : Home;
  const showImage = Boolean(src) && !failed;

  return (
    <span
      className={cn(
        "relative grid h-10 w-12 shrink-0 place-items-center overflow-hidden rounded-md border border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={thumbnailUrl(src as string)}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
      )}
    </span>
  );
}
