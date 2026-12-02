/**
 * Hero illustration: enquiries from many places flow into Sambhaal and come
 * out as organised next steps. Pure SVG + CSS, decorative (aria-hidden).
 * Names and properties are illustrative, not product data.
 */

import { BRAND_GLYPHS, type BrandName } from "./brand-icons";

type Source = { label: string; mark: string; color: string; brand?: BrandName; x: number; y: number };
type Lead = { x: number; y: number; initials: string; color: string; name: string; detail: string; tag: string; tone: "blue" | "amber" | "green" };
type Layout = { w: number; h: number; hub: [number, number]; sources: Source[]; leads: Lead[]; leadW: number };

const SOURCES = [
  { label: "99acres", mark: "99", color: "#1e6fd9" },
  { label: "Housing.com", mark: "H", color: "#6c3fd1" },
  { label: "WhatsApp", mark: "W", color: BRAND_GLYPHS.whatsapp.color, brand: "whatsapp" as const },
  { label: "Meta lead form", mark: "f", color: BRAND_GLYPHS.facebook.color, brand: "facebook" as const },
  { label: "Your microsite", mark: "S", color: "#0b0d12" },
  { label: "QR on a board", mark: "QR", color: "#d97706" },
];

const LEADS = [
  { initials: "AV", color: "#1f4fd1", name: "Aman Verma", detail: "3BHK · Bandra West", tag: "New", tone: "blue" as const },
  { initials: "PN", color: "#d97706", name: "Priya Nair", detail: "Callback · today 11:30", tag: "Call first", tone: "amber" as const },
  { initials: "SI", color: "#15803d", name: "Sana Iqbal", detail: "Site visit · Sat 11:00", tag: "Booked", tone: "green" as const },
];

const TONES = {
  blue: { bg: "#eaf0ff", fg: "#1f4fd1" },
  amber: { bg: "#fff4e0", fg: "#b45309" },
  green: { bg: "#e9f8ee", fg: "#15803d" },
};

const DESKTOP: Layout = {
  w: 1100,
  h: 440,
  hub: [560, 220],
  leadW: 250,
  sources: [
    [170, 56],
    [96, 140],
    [210, 222],
    [110, 304],
    [230, 388],
    [330, 128],
  ].map(([x, y], i) => ({ ...SOURCES[i], x, y })),
  leads: [
    [900, 110],
    [930, 220],
    [900, 330],
  ].map(([x, y], i) => ({ ...LEADS[i], x, y })),
};

const MOBILE: Layout = {
  w: 360,
  h: 520,
  hub: [180, 250],
  leadW: 250,
  // Two centred rows of two plus one, 14 apart, sized from the measured chips.
  sources: [
    [110, 30],
    [235, 30],
    [105, 80],
    [241, 80],
    [180, 130],
  ].map(([x, y], i) => ({ ...SOURCES[i], x, y })),
  leads: [
    [180, 368],
    [180, 422],
    [180, 476],
  ].map(([x, y], i) => ({ ...LEADS[i], x, y })),
};

// Label widths measured in IBM Plex Sans (12.5px/500 for chips, 10px/600 for
// tags) so every pill gets the same padding on both sides.
const TEXT_W: Record<string, number> = {
  "99acres": 46.1,
  "Housing.com": 74.6,
  WhatsApp: 59.4,
  "Meta lead form": 86.3,
  "Your microsite": 82.4,
  "QR on a board": 80.5,
  New: 20.9,
  "Call first": 39,
  Booked: 34.8,
};

const textW = (t: string, perChar: number) => TEXT_W[t] ?? t.length * perChar;

/** Dot inset 6, label starts at 35, 15 on the right. */
function chipWidth(label: string) {
  return Math.round(35 + textW(label, 6.4) + 15);
}

function Flow({ layout, className }: { layout: Layout; className?: string }) {
  const { w, h, hub, sources, leads, leadW } = layout;
  const [hx, hy] = hub;
  const vertical = w < h;

  const inPath = (x: number, y: number) =>
    vertical
      ? `M${x} ${y} C${x} ${y + 70}, ${hx} ${hy - 90}, ${hx} ${hy}`
      : `M${x} ${y} C${x + 180} ${y}, ${hx - 170} ${hy}, ${hx} ${hy}`;
  const outPath = (x: number, y: number) =>
    vertical
      ? `M${hx} ${hy} C${hx} ${hy + 50}, ${x - leadW / 2 - 14} ${y}, ${x - leadW / 2} ${y}`
      : `M${hx} ${hy} C${hx + 150} ${hy}, ${x - leadW / 2 - 120} ${y}, ${x - leadW / 2} ${y}`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className={className} aria-hidden="true" focusable="false" role="presentation">
      <defs>
        <linearGradient id={`mk-flow-in-${w}`} x1="0" x2={vertical ? "0" : "1"} y1="0" y2={vertical ? "1" : "0"}>
          <stop offset="0" stopColor="#c9d3e6" stopOpacity="0.2" />
          <stop offset="1" stopColor="#1f4fd1" stopOpacity="0.55" />
        </linearGradient>
      </defs>

      {/* paths */}
      <g fill="none" strokeWidth="1.4">
        {sources.map((s) => (
          <path key={s.label} id={`mk-in-${w}-${s.label.replace(/\W/g, "")}`} d={inPath(s.x, s.y)} stroke={`url(#mk-flow-in-${w})`} />
        ))}
        {!vertical &&
          leads.map((l) => <path key={l.name} id={`mk-out-${w}-${l.initials}`} d={outPath(l.x, l.y)} stroke="#1f4fd1" strokeOpacity="0.35" strokeDasharray="3 5" />)}
      </g>

      {/* travelling dots: enquiries on their way in */}
      <g className="mk-motion-only">
        {sources.map((s, i) => (
          <circle key={s.label} r="3.5" fill="#1f4fd1">
            <animateMotion dur="3.2s" begin={`-${i * 0.55}s`} repeatCount="indefinite" keyPoints="0;1" keyTimes="0;1" calcMode="linear">
              <mpath href={`#mk-in-${w}-${s.label.replace(/\W/g, "")}`} />
            </animateMotion>
          </circle>
        ))}
      </g>

      {/* source chips */}
      {sources.map((s, i) => {
        const cw = chipWidth(s.label);
        return (
          <g key={s.label} transform={`translate(${s.x - cw / 2} ${s.y - 17})`}>
            <g className={["mk-float", "mk-float-2", "mk-float-3"][i % 3]}>
              <rect width={cw} height="34" rx="17" fill="#fff" stroke="#e3e7ee" />
              {s.brand === "facebook" ? (
                // The Facebook mark is already a filled circle.
                <svg x="6" y="6" width="22" height="22" viewBox="0 0 24 24">
                  <path d={BRAND_GLYPHS.facebook.path} fill={s.color} />
                </svg>
              ) : s.brand ? (
                <>
                  <circle cx="17" cy="17" r="11" fill={s.color} />
                  <svg x="10" y="10" width="14" height="14" viewBox="0 0 24 24">
                    <path d={BRAND_GLYPHS[s.brand].path} fill="#fff" />
                  </svg>
                </>
              ) : (
                <>
                <circle cx="17" cy="17" r="11" fill={s.color} />
                <text x="17" y="20.5" textAnchor="middle" fontSize={s.mark.length > 1 ? 8.5 : 10.5} fontWeight="700" fill="#fff" fontFamily="var(--mk-sans)">
                  {s.mark}
                </text>
                </>
              )}
              <text x="35" y="21.5" fontSize="12.5" fontWeight="500" fill="#2a2f3a" fontFamily="var(--mk-sans)">
                {s.label}
              </text>
            </g>
          </g>
        );
      })}

      {/* hub */}
      <g transform={`translate(${hx - 42} ${hy - 42})`}>
        <circle cx="42" cy="42" r="66" fill="#1f4fd1" opacity="0.05" />
        <circle cx="42" cy="42" r="54" fill="#1f4fd1" opacity="0.07" />
        <rect width="84" height="84" rx="24" fill="#1f4fd1" />
        <text x="42" y="56" textAnchor="middle" fontSize="40" fontWeight="700" fill="#fff" fontFamily="var(--mk-display)" letterSpacing="-1">
          S
        </text>
      </g>

      {/* organised next steps */}
      {leads.map((l, i) => {
        const t = TONES[l.tone];
        const tagW = Math.round(textW(l.tag, 5.6) + 20);
        return (
          <g key={l.name} transform={`translate(${l.x - leadW / 2} ${l.y - 24})`}>
            <g className="mk-lead-cycle" style={{ animationDelay: `-${i * 3}s` }}>
              <rect width={leadW} height="48" rx="12" fill="#fff" stroke="#e3e7ee" />
              <circle cx="24" cy="24" r="13" fill={l.color} />
              <text x="24" y="28" textAnchor="middle" fontSize="10" fontWeight="600" fill="#fff" fontFamily="var(--mk-sans)">
                {l.initials}
              </text>
              <text x="46" y="21" fontSize="12.5" fontWeight="600" fill="#0b0d12" fontFamily="var(--mk-sans)">
                {l.name}
              </text>
              <text x="46" y="36" fontSize="11" fill="#5b616e" fontFamily="var(--mk-sans)">
                {l.detail}
              </text>
              <rect x={leadW - tagW - 10} y="15" width={tagW} height="18" rx="9" fill={t.bg} />
              <text x={leadW - tagW / 2 - 10} y="27.5" textAnchor="middle" fontSize="10" fontWeight="600" fill={t.fg} fontFamily="var(--mk-sans)">
                {l.tag}
              </text>
            </g>
          </g>
        );
      })}
    </svg>
  );
}

export function HeroFlow() {
  return (
    <div className="relative">
      <Flow layout={DESKTOP} className="hidden h-auto w-full md:block" />
      <Flow layout={MOBILE} className="mx-auto block h-auto w-full max-w-[420px] md:hidden" />
    </div>
  );
}
