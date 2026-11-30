import { cn } from "@/lib/utils";

const tones = {
  default: "bg-muted text-foreground",
  outline: "border border-border bg-transparent text-foreground",
  brand: "bg-brand-soft text-brand-soft-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
  destructive: "bg-destructive-soft text-destructive",
  hot: "bg-hot-soft text-hot",
  warm: "bg-warm-soft text-warm",
  cold: "bg-cold-soft text-cold",
} as const;

const dotted = new Set(["hot", "warm", "cold"]);

export function Badge({
  className,
  tone = "default",
  children,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: keyof typeof tones | (string & {}) }) {
  const key = (tone in tones ? tone : "default") as keyof typeof tones;
  return (
    <span
      className={cn(
        "inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-sm px-2 text-xs font-medium",
        tones[key],
        className,
      )}
      {...props}
    >
      {dotted.has(key) ? <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current" aria-hidden /> : null}
      {children}
    </span>
  );
}
