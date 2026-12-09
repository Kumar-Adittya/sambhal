import Link from "next/link";
import { Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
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
  iconOnlyOnMobile = false,
}: {
  /** Show just the gear icon on phones so crowded page headers fit on one line. */
  iconOnlyOnMobile?: boolean;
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
        // Same size and style as the other secondary (outline) actions in page headers.
        buttonVariants({ variant: "outline" }),
        "shrink-0 px-3 [&_svg]:text-muted-foreground",
        className,
      )}
    >
      <Settings aria-hidden strokeWidth={1.75} />
      <span className={cn(iconOnlyOnMobile && "max-sm:sr-only")}>{text}</span>
    </Link>
  );
}
