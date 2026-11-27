import { cn } from "@/lib/utils";

const tones: Record<string, string> = {
  default: "bg-[var(--surface-2)] text-[var(--ink)]",
  success: "bg-emerald-50 text-emerald-800",
  warning: "bg-amber-50 text-amber-800",
  danger: "bg-red-50 text-red-700",
  hot: "bg-orange-100 text-orange-800",
  warm: "bg-amber-100 text-amber-800",
  cold: "bg-slate-100 text-slate-700",
  brand: "bg-[var(--brand-soft)] text-[var(--brand)]",
};

export function Badge({
  className,
  tone = "default",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        tones[tone] ?? tones.default,
        className,
      )}
      {...props}
    />
  );
}
