/** Structured "Why choose us" content stored in microsite_settings.why_choose_us (text[]). */

export type WhyBenefit = { title: string; body: string };

export type WhyChooseContent = {
  heading: string;
  intro: string;
  items: WhyBenefit[];
};

const HEADING_PREFIX = "__heading__:";
const INTRO_PREFIX = "__intro__:";
const PAIR_SEP = "|||";

export const DEFAULT_WHY_HEADING = "Why choose us";

export function parseWhyChooseUs(raw: string[] | null | undefined): WhyChooseContent {
  const lines = Array.isArray(raw) ? raw : [];
  let heading = DEFAULT_WHY_HEADING;
  let intro = "";
  const items: WhyBenefit[] = [];
  for (const line of lines) {
    const s = String(line ?? "");
    if (s.startsWith(HEADING_PREFIX)) {
      heading = s.slice(HEADING_PREFIX.length).trim() || DEFAULT_WHY_HEADING;
      continue;
    }
    if (s.startsWith(INTRO_PREFIX)) {
      intro = s.slice(INTRO_PREFIX.length).trim();
      continue;
    }
    if (!s.trim()) continue;
    const sep = s.indexOf(PAIR_SEP);
    if (sep >= 0) {
      items.push({
        title: s.slice(0, sep).trim(),
        body: s.slice(sep + PAIR_SEP.length).trim(),
      });
    } else {
      // Legacy single-line points become the benefit title.
      items.push({ title: s.trim(), body: "" });
    }
  }
  return { heading, intro, items };
}

export function serializeWhyChooseUs(content: WhyChooseContent): string[] {
  const out: string[] = [];
  const heading = content.heading.trim() || DEFAULT_WHY_HEADING;
  out.push(`${HEADING_PREFIX}${heading}`);
  if (content.intro.trim()) out.push(`${INTRO_PREFIX}${content.intro.trim()}`);
  for (const item of content.items) {
    const title = item.title.trim();
    const body = item.body.trim();
    if (!title && !body) continue;
    out.push(body ? `${title || "Benefit"}${PAIR_SEP}${body}` : title);
  }
  return out;
}

/** Section is on unless the dealer explicitly toggled it off. */
export function whySectionEnabled(sections: Record<string, boolean> | null | undefined) {
  if (!sections || typeof sections.why !== "boolean") return true;
  return sections.why;
}
