import type { PublicDealer } from "@/lib/types";
import { parseWhyChooseUs, whySectionEnabled } from "@/lib/microsite/why-choose-us";
import { cn } from "@/lib/utils";

/**
 * Dedicated Why Choose Us block for microsite templates.
 * Hidden when the section toggle is off or there is nothing to show.
 */
export function WhyChooseUsSection({
  dealer,
  tone = "light",
  className,
}: {
  dealer: PublicDealer;
  tone?: "light" | "dark";
  className?: string;
}) {
  if (!whySectionEnabled(dealer.sections)) return null;
  const { heading, intro, items } = parseWhyChooseUs(dealer.why_choose_us);
  if (!items.length && !intro.trim()) return null;

  const dark = tone === "dark";

  return (
    <section
      id="why"
      className={cn(
        dark ? "border-y border-white/10 px-5 py-20 md:px-10" : "border-y border-[var(--border)] bg-white py-12",
        className,
      )}
    >
      <div className={cn(!dark && "mx-auto max-w-6xl px-5", dark && "mx-auto max-w-5xl")}>
        <p
          className={cn(
            "text-xs font-semibold uppercase tracking-[0.25em]",
            dark ? "text-[var(--ms-accent)]" : "text-[var(--ms-accent)]",
          )}
        >
          Why us
        </p>
        <h2
          className={cn(
            "mt-2 font-display text-3xl md:text-4xl",
            dark ? "text-[#f4efe6]" : "text-[var(--ms-ink)]",
          )}
        >
          {heading}
        </h2>
        {intro ? (
          <p
            className={cn(
              "mt-4 max-w-2xl text-sm leading-relaxed md:text-base",
              dark ? "text-white/75" : "text-[var(--muted-foreground)]",
            )}
          >
            {intro}
          </p>
        ) : null}
        {items.length > 0 ? (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item, i) => (
              <li
                key={`${item.title}-${i}`}
                className={cn(
                  "rounded-xl border p-5",
                  dark ? "border-white/10 bg-white/[0.03]" : "border-[var(--border)] bg-[var(--ms-ink)]/[0.02]",
                )}
              >
                <div className="flex gap-3">
                  <span
                    className={cn(
                      "mt-1.5 h-2 w-2 shrink-0 rounded-full",
                      dark ? "bg-[var(--ms-accent)]" : "bg-[var(--ms-primary)]",
                    )}
                    aria-hidden
                  />
                  <div className="min-w-0 space-y-1.5">
                    <h3
                      className={cn(
                        "text-base font-semibold",
                        dark ? "text-white" : "text-[var(--ms-ink)]",
                      )}
                    >
                      {item.title}
                    </h3>
                    {item.body ? (
                      <p
                        className={cn(
                          "text-sm leading-relaxed",
                          dark ? "text-white/70" : "text-[var(--muted-foreground)]",
                        )}
                      >
                        {item.body}
                      </p>
                    ) : null}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
