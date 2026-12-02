import { BRAND_GLYPHS } from "./brand-icons";
import { ListingPhoto } from "./listing-photo";

/**
 * Small animated illustrations for the feature cards. They explain an idea,
 * not the real product screens. Decorative: each is aria-hidden and the card
 * text carries the meaning. Names, places and prices are illustrative.
 */

function Frame({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div aria-hidden="true" className={`mk-ill h-[220px] ${className}`}>
      {children}
    </div>
  );
}

function BuildingThumb({ hue }: { hue: string }) {
  return (
    <span className="relative grid h-9 w-9 shrink-0 place-items-end overflow-hidden rounded-lg" style={{ background: hue }}>
      <span className="mb-1 grid grid-cols-3 gap-[2px] px-1.5">
        {Array.from({ length: 9 }).map((_, i) => (
          <span key={i} className="h-[3px] w-[4px] rounded-[1px] bg-white/80" />
        ))}
      </span>
    </span>
  );
}

/** 01 Inventory: listings with a status that changes. */
export function InventoryVignette() {
  const rows = [
    { t: "Sea-facing 4BHK", p: "Worli · ₹18.5 Cr", hue: "#c7d6fb" },
    { t: "Garden villa", p: "Juhu · ₹24 Cr", hue: "#f9dcc0" },
    { t: "Office, 1,800 sq ft", p: "Lower Parel · ₹4.5 L/mo", hue: "#d4ecdc" },
  ];
  return (
    <Frame className="flex flex-col justify-center gap-2 px-5">
      {rows.map((r, i) => (
        <div key={r.t} className="mk-mini flex items-center gap-3 px-2.5 py-2" style={{ marginLeft: i === 1 ? 18 : 0 }}>
          <BuildingThumb hue={r.hue} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{r.t}</p>
            <p className="truncate text-[10.5px] text-[var(--mk-soft)]">{r.p}</p>
          </div>
          {i === 1 ? (
            <span className="relative inline-grid justify-items-end">
              <span className="mk-tag mk-swap-a col-start-1 row-start-1 bg-[var(--mk-green-soft)] text-[var(--mk-green)]">Available</span>
              <span className="mk-tag mk-swap-b col-start-1 row-start-1 bg-[var(--mk-amber-soft)] text-[var(--mk-amber)] opacity-0">Token received</span>
            </span>
          ) : (
            <span className="mk-tag bg-[var(--mk-green-soft)] text-[var(--mk-green)]">Available</span>
          )}
        </div>
      ))}
    </Frame>
  );
}

const ENQUIRIES = [
  { n: "Aman Verma", r: "3BHK · Bandra", s: "99acres", c: "#1e6fd9" },
  { n: "Sneha Joshi", r: "2BHK rent · Powai", s: "WhatsApp", c: "#1fa855" },
  { n: "Vikram Singh", r: "Plot · Lonavala", s: "Microsite", c: "#0b0d12" },
  { n: "Rahul Kumar", r: "Office · BKC", s: "Meta form", c: "#1877f2" },
  { n: "Neha Gupta", r: "Villa · Alibaug", s: "QR board", c: "#d97706" },
];

/** 02 Enquiries arrive in one list, each with its source. */
export function EnquiriesVignette() {
  const list = [...ENQUIRIES, ...ENQUIRIES];
  return (
    <Frame className="px-5">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 h-8 bg-gradient-to-b from-[#f8f9fc] to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-8 bg-gradient-to-t from-[#f6f8fc] to-transparent" />
      <div className="mk-ticker mx-auto flex max-w-[440px] flex-col gap-2 pt-3">
        {list.map((e, i) => (
          <div key={i} className="mk-mini flex items-center gap-2.5 px-2.5 py-2">
            <span className="mk-avatar" style={{ background: e.c }}>
              {e.n
                .split(" ")
                .map((w) => w[0])
                .join("")}
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{e.n}</p>
              <p className="truncate text-[10.5px] text-[var(--mk-soft)]">{e.r}</p>
            </div>
            <span className="mk-tag border border-[#e9ecf1] bg-white text-[var(--mk-soft)]">{e.s}</span>
          </div>
        ))}
      </div>
    </Frame>
  );
}

/** 03 Who to call first. */
export function NextCallVignette() {
  const rows = [
    { n: "Priya Nair", d: "Callback due 11:30" },
    { n: "Aman Verma", d: "New · not called yet" },
    { n: "Rahul Kumar", d: "Visit done · send quote" },
  ];
  return (
    <Frame className="flex items-center px-5">
      <div className="mx-auto w-full max-w-[460px]">
        <p className="mb-2 text-[11px] font-semibold text-[var(--mk-soft)]">Today</p>
        <div className="relative">
          <div className="mk-scan absolute inset-x-0 top-0 h-1/3 rounded-[10px] border-2 border-[var(--mk-blue)] bg-[var(--mk-blue-soft)]" />
          {rows.map((r, i) => (
            <div key={r.n} className="relative flex h-[46px] items-center gap-2.5 px-3">
              <span className="w-4 text-[11px] font-semibold text-[var(--mk-faint)]">{i + 1}</span>
              <div className="min-w-0 flex-1 text-[11.5px] leading-tight">
                <p className="font-semibold">{r.n}</p>
                <p className="text-[10.5px] text-[var(--mk-soft)]">{r.d}</p>
              </div>
              <span className="grid h-7 w-7 place-items-center rounded-full bg-white shadow-[0_2px_6px_-2px_rgba(16,24,40,0.3)]">
                <svg viewBox="0 0 16 16" width="13" height="13" className={i === 0 ? "mk-ring" : ""} fill="none" stroke="#1f4fd1" strokeWidth="1.6">
                  <path d="M3.5 2.5h2l1 3-1.5 1a7 7 0 0 0 4.5 4.5l1-1.5 3 1v2a1.5 1.5 0 0 1-1.5 1.5A10.5 10.5 0 0 1 2 4a1.5 1.5 0 0 1 1.5-1.5z" />
                </svg>
              </span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}

/** 04 A site visit gets booked. */
export function VisitsVignette() {
  const days = ["Thu", "Fri", "Sat", "Sun"];
  const slots = ["10:00", "11:00", "4:00"];
  return (
    <Frame className="flex flex-col justify-center px-5">
      <div className="grid grid-cols-4 gap-1.5 text-center">
        {days.map((d) => (
          <p key={d} className="text-[10.5px] font-semibold text-[var(--mk-soft)]">
            {d}
          </p>
        ))}
        {slots.map((s, si) =>
          days.map((d, di) => {
            const target = di === 2 && si === 1;
            const taken = (di === 0 && si === 2) || (di === 3 && si === 0);
            return (
              <span
                key={d + s}
                className={`rounded-md border py-1.5 text-[10.5px] font-medium ${
                  target
                    ? "mk-book border-[#e9ecf1] bg-white text-[var(--mk-faint)]"
                    : taken
                      ? "border-transparent bg-[#eceff4] text-[var(--mk-faint)] line-through"
                      : "border-[#e9ecf1] bg-white text-[var(--mk-faint)]"
                }`}
              >
                {s}
              </span>
            );
          }),
        )}
      </div>
      <div className="mk-pop mk-mini mt-3 flex items-center gap-2 px-2.5 py-2">
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--mk-green-soft)] text-[var(--mk-green)]">
          <svg viewBox="0 0 12 12" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M2.5 6.5l2.2 2L9.5 3.5" />
          </svg>
        </span>
        <p className="text-[11px]">
          <span className="font-semibold">Sana · Garden villa, Juhu</span>
          <span className="text-[var(--mk-soft)]"> · Sat 11:00</span>
        </p>
      </div>
    </Frame>
  );
}

const SAMPLE = "/marketing/sample";
const photo = (name: string) => ({
  src: `${SAMPLE}/${name}-480.webp`,
  srcSet: `${SAMPLE}/${name}-480.webp 480w, ${SAMPLE}/${name}.webp 960w`,
});

/**
 * 05 Share: a listing page from the dealer's microsite, as a buyer would get it,
 * with the material that goes out alongside. Photos are generated sample images
 * and the listing is labelled as a sample; it is not a real property or customer.
 */
export function ShareVignette() {
  const chips = [
    { t: "Brochure", d: "0s" },
    { t: "Quotation", d: "0.5s" },
    { t: "QR poster", d: "1s" },
  ];
  return (
    <div
      role="img"
      aria-label="Example: a sample listing page from a dealer's microsite, with photos of the building, living room and balcony, Enquire and Book visit buttons, and a brochure, quotation and QR poster ready to share."
      className="mk-ill flex h-[220px] items-center justify-center gap-3 px-4 sm:gap-4"
    >
      <div className="mk-listing w-[min(204px,58%)] shrink-0 overflow-hidden rounded-[14px] border border-[#e6e9ef] bg-white shadow-[0_18px_36px_-22px_rgba(16,24,40,0.55)]">
        <div className="flex items-center gap-1 border-b border-[#eef0f4] px-2 py-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#e2e5ea]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#e2e5ea]" />
          <span className="ml-1 truncate rounded-full bg-[#f3f5f8] px-1.5 text-[7.5px] leading-[13px] text-[var(--mk-faint)]">/site/your-agency</span>
        </div>
        <div className="relative">
          <ListingPhoto {...photo("exterior")} sizes="(min-width: 768px) 204px, 58vw" alt="Sample photo: a modern apartment building with balconies and palm trees" className="h-[88px] w-full" position="50% 40%" />
          <span className="absolute left-1.5 top-1.5 rounded-full bg-white/95 px-1.5 py-[1px] text-[7.5px] font-semibold uppercase tracking-[0.04em] text-[var(--mk-ink)] shadow-sm">
            Sample listing
          </span>
          <span className="absolute bottom-1.5 right-1.5 flex gap-1">
            <ListingPhoto {...photo("living")} sizes="48px" alt="Sample photo: living room" className="h-6 w-8 rounded-[4px] ring-1 ring-white" />
            <ListingPhoto {...photo("balcony")} sizes="48px" alt="Sample photo: balcony at sunset" className="h-6 w-8 rounded-[4px] ring-1 ring-white" />
          </span>
        </div>
        <div className="px-2.5 pb-2.5 pt-2">
          <div className="flex items-baseline justify-between gap-2">
            <p className="truncate text-[11px] font-semibold leading-tight text-[var(--mk-ink)]">3 BHK apartment</p>
            <p className="shrink-0 text-[10.5px] font-semibold text-[var(--mk-blue)]">₹1.45 Cr</p>
          </div>
          <p className="mt-0.5 text-[9px] leading-tight text-[var(--mk-soft)]">Baner, Pune · 1,450 sq ft</p>
          <div className="mt-1.5 flex gap-1 text-[8px] text-[var(--mk-soft)]">
            <span className="rounded bg-[#f3f5f8] px-1 py-[1px]">3 bed</span>
            <span className="rounded bg-[#f3f5f8] px-1 py-[1px]">2 bath</span>
            <span className="rounded bg-[#f3f5f8] px-1 py-[1px]">Balcony</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-1">
            <span className="flex items-center justify-center gap-1 rounded-md bg-[#25D366] py-1 text-[8.5px] font-semibold text-white">
              <svg viewBox="0 0 24 24" width="8" height="8" aria-hidden="true">
                <path d={BRAND_GLYPHS.whatsapp.path} fill="currentColor" />
              </svg>
              Enquire
            </span>
            <span className="rounded-md border border-[#dfe3ea] py-1 text-center text-[8.5px] font-semibold text-[var(--mk-ink)]">Book visit</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {chips.map((c) => (
          <span key={c.t} className="mk-fly mk-mini inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium" style={{ animationDelay: c.d }}>
            {c.t === "QR poster" ? (
              <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
                <path d="M1 1h4v4H1zM7 1h4v4H7zM1 7h4v4H1zM8 8h1v1H8zM10 10h1v1h-1zM10 7h1v1h-1z" fill="#0b0d12" />
              </svg>
            ) : (
              <span className="h-2 w-2 rounded-full bg-[var(--mk-blue)]" />
            )}
            {c.t}
          </span>
        ))}
      </div>
    </div>
  );
}
