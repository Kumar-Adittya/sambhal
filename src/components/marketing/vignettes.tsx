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

/** 05 Share: a microsite on a phone, with buyer-ready material flying out. */
export function ShareVignette() {
  const chips = [
    { t: "Brochure", d: "0s" },
    { t: "Quotation", d: "0.5s" },
    { t: "Comparison", d: "1s" },
  ];
  return (
    <Frame className="flex items-center justify-center gap-5 px-5">
      <div className="relative h-[176px] w-[96px] shrink-0 rounded-[18px] border-[3px] border-[#0b0d12] bg-white p-1.5 shadow-[0_14px_28px_-16px_rgba(16,24,40,0.6)]">
        <div className="h-full overflow-hidden rounded-[12px] bg-[#f4f5f8]">
          <div className="h-12 bg-gradient-to-br from-[#1f2a44] to-[#3b4f7d] px-1.5 pt-1.5">
            <p className="text-[7px] font-semibold text-white">Mehta Realty</p>
            <p className="text-[5.5px] text-white/70">Homes in Pune</p>
          </div>
          <div className="space-y-1 p-1.5">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex gap-1 rounded bg-white p-1">
                <span className="h-5 w-6 rounded-sm bg-[#dfe6f5]" />
                <span className="flex-1 space-y-0.5 pt-0.5">
                  <span className="mk-bar h-[3px] w-full" />
                  <span className="mk-bar h-[3px] w-2/3" />
                </span>
              </div>
            ))}
            <span className="block rounded bg-[#1fa855] py-0.5 text-center text-[5.5px] font-semibold text-white">Enquire</span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {chips.map((c) => (
          <span key={c.t} className="mk-fly mk-mini inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium" style={{ animationDelay: c.d }}>
            <span className="h-2 w-2 rounded-full bg-[var(--mk-blue)]" />
            {c.t}
          </span>
        ))}
        <span className="mk-fly mk-mini inline-flex items-center gap-1.5 px-2.5 py-1.5 font-medium" style={{ animationDelay: "1.5s" }}>
          <svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
            <path d="M1 1h4v4H1zM7 1h4v4H7zM1 7h4v4H1zM8 8h1v1H8zM10 10h1v1h-1zM10 7h1v1h-1z" fill="#0b0d12" />
          </svg>
          QR poster
        </span>
      </div>
    </Frame>
  );
}

/** 06 Team: a lead is handed to the right agent. */
export function TeamVignette() {
  const agents = [
    { i: "MK", c: "#1f4fd1", n: "Meera" },
    { i: "RS", c: "#15803d", n: "Rakesh" },
    { i: "AP", c: "#d97706", n: "Arjun" },
  ];
  return (
    <Frame>
      <div className="absolute inset-y-0 left-1/2 w-[320px] -translate-x-1/2">
        <div className="absolute left-4 top-6 text-[10.5px] font-semibold text-[var(--mk-soft)]">New enquiry</div>
        <div
          className="mk-handoff mk-mini absolute left-4 top-11 flex w-[150px] items-center gap-2 px-2.5 py-2"
          style={{ ["--mk-hx" as string]: "69px", ["--mk-hy" as string]: "50px" }}
        >
          <span className="mk-avatar bg-[#6c3fd1]">VS</span>
          <div className="min-w-0 leading-tight">
            <p className="truncate font-semibold">Vikram Singh</p>
            <p className="truncate text-[10px] text-[var(--mk-soft)]">Plot · Lonavala</p>
          </div>
        </div>
        <div className="absolute bottom-5 left-4 right-4 flex justify-between px-4">
          {agents.map((a, idx) => (
            <div key={a.i} className="flex flex-col items-center gap-1">
              <span
                className={`mk-avatar h-10 w-10 text-[12px] ${idx === 1 ? "ring-2 ring-[var(--mk-blue)] ring-offset-2" : ""}`}
                style={{ background: a.c }}
              >
                {a.i}
              </span>
              <span className="text-[10.5px] text-[var(--mk-soft)]">{a.n}</span>
            </div>
          ))}
        </div>
      </div>
    </Frame>
  );
}
