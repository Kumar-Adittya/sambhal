import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export function SiteBrand({
  href,
  name,
  logoUrl,
  subtitle,
  tone = "light",
  className,
  nameClassName,
  subtitleClassName,
}: {
  href?: string;
  name: string;
  logoUrl?: string | null;
  subtitle?: string | null;
  /** `dark` for overlay/luxury headers on dark backgrounds. */
  tone?: "light" | "dark";
  className?: string;
  nameClassName?: string;
  subtitleClassName?: string;
}) {
  const content = (
    <>
      {logoUrl ? (
        <Image
          src={logoUrl}
          alt=""
          width={40}
          height={40}
          className={cn(
            "h-9 w-9 shrink-0 rounded-md object-contain",
            tone === "dark" ? "bg-white/10 p-0.5" : "bg-white",
          )}
        />
      ) : null}
      <span className="min-w-0">
        <span
          className={cn(
            "block truncate font-display text-xl leading-tight md:text-2xl",
            tone === "dark" ? "text-white" : "text-[var(--ms-primary)]",
            nameClassName,
          )}
        >
          {name}
        </span>
        {subtitle ? (
          <span
            className={cn(
              "mt-0.5 block truncate text-xs",
              tone === "dark" ? "uppercase tracking-[0.25em] text-[var(--ms-accent)]" : "text-[var(--muted-foreground)]",
              subtitleClassName,
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </span>
    </>
  );

  const rowClass = cn("flex min-w-0 items-center gap-2.5", className);

  if (href) {
    return (
      <Link href={href} className={rowClass}>
        {content}
      </Link>
    );
  }

  return <div className={rowClass}>{content}</div>;
}
