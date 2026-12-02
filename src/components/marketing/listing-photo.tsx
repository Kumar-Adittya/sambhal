"use client";

import { useState } from "react";

/**
 * Sample listing photo with a soft gradient fallback: if the image fails to
 * load, the frame keeps its size and shows a neutral tone instead of a broken icon.
 */
export function ListingPhoto({
  src,
  srcSet,
  sizes,
  alt,
  className = "",
  position = "center",
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  className?: string;
  position?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <span
      className={`relative block overflow-hidden bg-gradient-to-br from-[#dfe6f3] via-[#eef1f6] to-[#f6efe4] ${className}`}
      role={failed ? "img" : undefined}
      aria-label={failed ? alt : undefined}
    >
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element -- tiny decorative-scale image, already sized and compressed
        <img
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
          style={{ objectPosition: position }}
        />
      )}
    </span>
  );
}
