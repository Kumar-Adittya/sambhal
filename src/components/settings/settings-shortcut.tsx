import Link from "next/link";
import { Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SettingsSectionKey } from "@/components/portal/nav-config";
import { SETTINGS_CATEGORIES, settingsHref } from "@/components/settings/settings-catalog";

/**
 * Feature-page shortcut into the Settings Center. It opens the same category the central
 * Settings page shows, so there is one place (and one source of truth) per setting.
 */
export function SettingsShortcut({
  section,
  label,
  className,
}: {
  section: SettingsSectionKey;
  /** Defaults to "<Category> settings". */
  label?: string;
  className?: string;
}) {
  const category = SETTINGS_CATEGORIES.find((c) => c.key === section);
  const text = label ?? `${category?.label ?? "Feature"} settings`;
  return (
    <Link
      href={settingsHref(section)}
      prefetch={false}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2 rounded-md border border-border bg-card px-3 text-[13px] font-medium text-foreground shadow-xs outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <Settings aria-hidden className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
      {text}
    </Link>
  );
}
