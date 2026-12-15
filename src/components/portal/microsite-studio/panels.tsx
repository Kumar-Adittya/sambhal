"use client";

import Link from "next/link";
import { useState } from "react";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  GripVertical,
  ImageOff,
  Lock,
  Pencil,
  Trash2,
  UserPlus,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  CARD_SHAPES,
  HEADING_FONTS,
  SECTION_META,
  THEMES,
  contrastRatio,
  coverOf,
  hasPrice,
  isHexColor,
  resolvedCardShape,
  resolvedFont,
  sectionOrder,
  type InventorySummary,
  type SectionGroup,
  type SectionKey,
  type SiteConfig,
  type ThemeId,
} from "@/components/microsite/site-model";
import { Field, Group, Input, ListEditor, Segmented, Switch, UploadButton, textareaClass, type useUploader } from "./fields";
import type { StudioData, StudioForm } from "./state";
import { ThemeWireframe } from "./theme-wireframe";

export type PanelProps = {
  form: StudioForm;
  set: <K extends keyof StudioForm>(key: K, value: StudioForm[K]) => void;
  setConfig: (patch: Partial<SiteConfig>) => void;
  onTheme: (id: ThemeId) => void;
  data: StudioData;
  inv: InventorySummary;
  uploader: ReturnType<typeof useUploader>;
  goTo: (g: SectionGroup) => void;
  showInPreview: (id: string) => void;
  blockers: Record<SectionKey, string | null>;
};

/* ───────────────────────── Theme ───────────────────────── */

export function ThemePanel({ form, onTheme, setConfig }: PanelProps) {
  const theme = form.template_id;
  return (
    <>
      <Group title="Choose a theme" description="Each theme arranges your page differently. Your content and listings carry over.">
        <div className="space-y-3">
          {THEMES.map((t) => {
            const on = t.id === theme;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => onTheme(t.id)}
                aria-pressed={on}
                className={cn(
                  "grid w-full grid-cols-[148px_1fr] gap-4 rounded-lg border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-brand-soft ring-1 ring-primary" : "border-border bg-card hover:bg-accent",
                )}
              >
                <ThemeWireframe id={t.id} primary={form.primary_color} />
                <span className="min-w-0">
                  <span className="flex items-center gap-2">
                    <span className="text-sm font-semibold">{t.name}</span>
                    {on ? (
                      <Badge tone="brand">
                        <Check className="h-3 w-3" aria-hidden />
                        Selected
                      </Badge>
                    ) : null}
                  </span>
                  <span className="mt-0.5 block text-[13px] text-muted-foreground">{t.tagline}</span>
                  <span className="mt-2 block text-xs font-medium text-foreground">Best for</span>
                  <span className="block text-[13px] text-muted-foreground">{t.bestFor}</span>
                  <ul className="mt-2 space-y-0.5">
                    {t.traits.map((tr) => (
                      <li key={tr} className="flex items-start gap-1.5 text-xs text-muted-foreground">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-muted-foreground" aria-hidden />
                        {tr}
                      </li>
                    ))}
                  </ul>
                </span>
              </button>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground">Click a theme to see it in the preview. Nothing changes on your live site until you publish.</p>
      </Group>
      <Group title="Heading style" description="Approved type pairings from the Sambhaal design system.">
        <div className="grid grid-cols-2 gap-2">
          {HEADING_FONTS.map((f) => {
            const on = resolvedFont(form.config, theme) === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setConfig({ font: f.id })}
                className={cn("rounded-lg border p-3 text-left", on ? "border-primary ring-1 ring-primary" : "border-border hover:bg-accent")}
              >
                <span className={cn("block text-xl leading-tight", f.id === "serif" ? "font-[family-name:var(--font-fraunces)]" : "font-semibold tracking-tight")}>
                  Aa Homes
                </span>
                <span className="mt-1 block text-sm font-medium">{f.label}</span>
                <span className="block text-xs text-muted-foreground">{f.hint}</span>
              </button>
            );
          })}
        </div>
      </Group>
    </>
  );
}

/* ───────────────────────── Brand ───────────────────────── */

const PRESETS = [
  { name: "Ink blue", primary: "#1F3A5F", accent: "#B8893E" },
  { name: "Forest", primary: "#1E4D3A", accent: "#C08A3E" },
  { name: "Terracotta", primary: "#9A3F26", accent: "#2F5D62" },
  { name: "Charcoal", primary: "#26282B", accent: "#A88B5B" },
  { name: "Royal", primary: "#2B3A8C", accent: "#D08C2F" },
  { name: "Plum", primary: "#5A2D4F", accent: "#B98A50" },
];

function ColorInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const valid = isHexColor(value);
  return (
    <Field label={label}>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={valid ? (value.length === 4 ? value : value.slice(0, 7)) : "#000000"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-input bg-card p-1"
          aria-label={`${label} picker`}
        />
        <Input value={value} onChange={(e) => onChange(e.target.value)} className="font-mono" aria-invalid={!valid} />
      </div>
      {!valid ? <p className="text-xs text-destructive">Use a hex colour like #1F3A5F.</p> : null}
    </Field>
  );
}

export function BrandPanel({ form, set, uploader }: PanelProps) {
  const primaryOnWhite = contrastRatio(form.primary_color, "#ffffff");
  const accentOnWhite = contrastRatio(form.accent_color, "#ffffff");
  return (
    <>
      <Group title="Logo and favicon" description="Your logo sits in the header. The favicon is the small icon in the browser tab.">
        <div className="grid grid-cols-[88px_1fr] items-center gap-4">
          <div className="flex h-[88px] w-[88px] items-center justify-center rounded-md border border-border bg-muted p-2">
            {form.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.logo_url} alt="Logo" className="max-h-full max-w-full object-contain" />
            ) : (
              <span className="text-center text-xs text-muted-foreground">No logo. Your name is shown.</span>
            )}
          </div>
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <UploadButton
                label={form.logo_url ? "Replace logo" : "Upload logo"}
                accept="logo"
                busy={uploader.busy.logo}
                onFile={async (f) => {
                  const url = await uploader.upload(f, "logo", "logo");
                  if (url) set("logo_url", url);
                }}
              />
              {form.logo_url ? (
                <Button type="button" size="sm" variant="ghost" onClick={() => set("logo_url", "")}>
                  Remove
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">PNG or JPG. A wide logo on a transparent background works best.</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-md border border-border bg-muted">
            {form.favicon_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={form.favicon_url} alt="Favicon" className="h-6 w-6 object-contain" />
            ) : null}
          </div>
          <UploadButton
            label={form.favicon_url ? "Replace favicon" : "Upload favicon"}
            accept="icon"
            busy={uploader.busy.favicon}
            onFile={async (f) => {
              const url = await uploader.upload(f, "favicon", "favicon");
              if (url) set("favicon_url", url);
            }}
          />
          {form.favicon_url ? (
            <Button type="button" size="sm" variant="ghost" onClick={() => set("favicon_url", "")}>
              Remove
            </Button>
          ) : null}
        </div>
      </Group>
      <Group title="Brand colours" description="Primary is used for buttons and key actions. Accent is used for small details.">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const on = p.primary.toLowerCase() === form.primary_color.toLowerCase() && p.accent.toLowerCase() === form.accent_color.toLowerCase();
            return (
              <button
                key={p.name}
                type="button"
                title={p.name}
                aria-label={`Use ${p.name} colours`}
                aria-pressed={on}
                onClick={() => {
                  set("primary_color", p.primary);
                  set("accent_color", p.accent);
                }}
                className={cn("flex h-9 items-center gap-1 rounded-full border px-1.5", on ? "border-primary ring-1 ring-primary" : "border-border hover:bg-accent")}
              >
                <span className="h-6 w-6 rounded-full" style={{ background: p.primary }} />
                <span className="h-4 w-4 rounded-full" style={{ background: p.accent }} />
              </button>
            );
          })}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <ColorInput label="Primary" value={form.primary_color} onChange={(v) => set("primary_color", v)} />
          <ColorInput label="Accent" value={form.accent_color} onChange={(v) => set("accent_color", v)} />
        </div>
        {isHexColor(form.primary_color) && primaryOnWhite < 4.5 ? (
          <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-[13px] text-warning">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            This primary colour is light. Buttons will use dark text, and links will use a deeper shade so they stay readable.
          </p>
        ) : null}
        {isHexColor(form.accent_color) && accentOnWhite < 3 ? (
          <p className="flex items-start gap-2 rounded-md bg-warning-soft px-3 py-2 text-[13px] text-warning">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            The accent is light, so small labels will use a deeper shade of it.
          </p>
        ) : null}
      </Group>
    </>
  );
}

/* ───────────────────────── Images ───────────────────────── */

function FocalPicker({ src, focus, onChange }: { src: string; focus: { x: number; y: number }; onChange: (f: { x: number; y: number }) => void }) {
  const pos = `${focus.x}% ${focus.y}%`;
  return (
    <div className="space-y-2">
      <div
        className="relative cursor-crosshair overflow-hidden rounded-md border border-border"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onChange({ x: Math.round(((e.clientX - r.left) / r.width) * 100), y: Math.round(((e.clientY - r.top) / r.height) * 100) });
        }}
        role="button"
        tabIndex={0}
        aria-label="Set the focal point. Use arrow keys to move it."
        onKeyDown={(e) => {
          const step = 5;
          const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
          if (!d) return;
          e.preventDefault();
          onChange({ x: Math.min(100, Math.max(0, focus.x + d[0])), y: Math.min(100, Math.max(0, focus.y + d[1])) });
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt="" className="block w-full" />
        <span
          className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card bg-primary shadow-overlay"
          style={{ left: `${focus.x}%`, top: `${focus.y}%` }}
          aria-hidden
        />
      </div>
      <div className="grid grid-cols-[1fr_0.42fr] gap-2" aria-hidden>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="aspect-[16/7] w-full rounded object-cover" style={{ objectPosition: pos }} />
          <p className="mt-1 text-center text-[11px] text-muted-foreground">Desktop crop</p>
        </div>
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt="" className="aspect-[9/14] w-full rounded object-cover" style={{ objectPosition: pos }} />
          <p className="mt-1 text-center text-[11px] text-muted-foreground">Phone crop</p>
        </div>
      </div>
    </div>
  );
}

export function ImagesPanel({ form, set, setConfig, uploader, data, inv }: PanelProps) {
  const banners = form.banner_images;
  const move = (i: number, d: number) => {
    const next = [...banners];
    const [it] = next.splice(i, 1);
    next.splice(i + d, 0, it);
    set("banner_images", next);
  };
  const noPhoto = data.listings.filter((l) => !coverOf(l));
  const shape = resolvedCardShape(form.config, form.template_id);
  return (
    <>
      <Group title="Hero images" description="The first image is your main hero photo. Others are used in the about section.">
        {banners.length === 0 ? (
          <p className="rounded-md border border-dashed border-border px-3 py-3 text-[13px] text-muted-foreground">
            {inv.total ? "No hero image yet. Your first property photo is used until you add one." : "Add a wide photo of a home, a view or your office."}
          </p>
        ) : null}
        <ul className="space-y-2">
          {banners.map((url, i) => (
            <li key={`${url}-${i}`} className="flex items-center gap-3 rounded-md border border-border bg-card p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-12 w-20 shrink-0 rounded object-cover" style={i === 0 ? { objectPosition: `${form.config.hero_focus.x}% ${form.config.hero_focus.y}%` } : undefined} />
              <span className="min-w-0 flex-1 text-[13px]">
                <span className="block font-medium">{i === 0 ? "Main hero" : `Image ${i + 1}`}</span>
                <span className="block truncate text-muted-foreground">{url.split("/").pop()}</span>
              </span>
              <span className="flex shrink-0">
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                  <ArrowUp />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" disabled={i === banners.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                  <ArrowDown />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" onClick={() => set("banner_images", banners.filter((_, j) => j !== i))} aria-label="Remove image">
                  <Trash2 />
                </Button>
              </span>
            </li>
          ))}
        </ul>
        {banners.length < 6 ? (
          <UploadButton
            label="Add image"
            accept="image"
            busy={uploader.busy.banner}
            onFile={async (f) => {
              const url = await uploader.upload(f, "banner", "banner");
              if (url) set("banner_images", [...banners, url]);
            }}
          />
        ) : null}
        <p className="text-xs text-muted-foreground">JPG, PNG or WebP, at least 1600 px wide. Landscape photos crop best.</p>
      </Group>
      {banners[0] ? (
        <Group title="Hero focal point" description="Click the part of the photo that must always stay in view.">
          <FocalPicker src={banners[0]} focus={form.config.hero_focus} onChange={(f) => setConfig({ hero_focus: f })} />
        </Group>
      ) : null}
      <Group title="Property photos" description="Listing photos come from each property. The first photo is the cover.">
        <Field label="Card photo shape">
          <Segmented label="Card photo shape" value={shape} options={CARD_SHAPES.map((s) => ({ value: s.id, label: s.label }))} onChange={(v) => setConfig({ card_shape: v })} />
        </Field>
        {noPhoto.length ? (
          <div className="rounded-md border border-border bg-muted p-3">
            <p className="flex items-center gap-2 text-[13px] font-medium">
              <ImageOff className="h-4 w-4 text-muted-foreground" aria-hidden />
              {noPhoto.length} published {noPhoto.length === 1 ? "property has" : "properties have"} no photo
            </p>
            <p className="mt-1 text-xs text-muted-foreground">They show a plain “Photos on request” panel. Add photos to make them stand out.</p>
            <ul className="mt-2 space-y-1">
              {noPhoto.slice(0, 4).map((l) => (
                <li key={l.id}>
                  <Link href={`/portal/properties/${l.id}/edit`} className="text-[13px] text-primary underline-offset-2 hover:underline">
                    {l.title}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <CheckCircle2 className="h-4 w-4 text-success" aria-hidden />
            Every published property has a cover photo.
          </p>
        )}
      </Group>
    </>
  );
}

/* ───────────────────────── Content ───────────────────────── */

export function ContentPanel({ form, set, setConfig, data, inv, uploader }: PanelProps) {
  const c = form.config;
  const [imported, setImported] = useState(false);
  return (
    <>
      <Group title="Hero" description="The first thing visitors read.">
        <Field label="Small line above the headline" hint="Optional, for example “Homes and offices in Gurugram”." count={c.hero_eyebrow.length} max={48}>
          <Input value={c.hero_eyebrow} onChange={(e) => setConfig({ hero_eyebrow: e.target.value })} placeholder={data.profile.city ? `Residences in ${data.profile.city}` : ""} />
        </Field>
        <Field label="Headline" count={form.hero_title.length} max={70} hint="Say what you offer and where, in one line.">
          <Input value={form.hero_title} onChange={(e) => set("hero_title", e.target.value)} placeholder={`${data.profile.business_name}`} />
        </Field>
        <Field label="Supporting line" count={form.hero_subtitle.length} max={160}>
          <textarea className={cn(textareaClass, "min-h-16")} value={form.hero_subtitle} onChange={(e) => set("hero_subtitle", e.target.value)} />
        </Field>
      </Group>
      <Group title="About" description="Your story in a few sentences. The first sentence is shown larger.">
        <Field label="About text">
          <textarea className={cn(textareaClass, "min-h-28")} value={form.about_text} onChange={(e) => set("about_text", e.target.value)} />
        </Field>
        <Field label="Year established" hint="Shown only if you enter it.">
          <Input value={c.established} onChange={(e) => setConfig({ established: e.target.value.replace(/[^0-9]/g, "").slice(0, 4) })} inputMode="numeric" placeholder="e.g. 2014" className="w-32" />
        </Field>
        {!data.profile.profile_photo_url ? (
          <p className="text-xs text-muted-foreground">
            Add your profile photo in{" "}
            <Link href="/portal/settings?section=workspace#business-profile" className="text-primary underline-offset-2 hover:underline">
              Settings
            </Link>{" "}
            to show it beside your story.
          </p>
        ) : null}
      </Group>
      <Group title="Services" description="What you help clients with." defaultOpen={false} badge={<CountBadge n={c.services.length} />}>
        <ListEditor
          items={c.services}
          onChange={(services) => setConfig({ services })}
          blank={{ title: "", body: "" }}
          addLabel="Add service"
          empty="For example: Resale and new homes, Rentals and company leases, Office and retail leasing, Home loans and paperwork."
          render={(s, up) => (
            <div className="space-y-2">
              <Input value={s.title} onChange={(e) => up({ title: e.target.value })} placeholder="Service" aria-label="Service" />
              <Input value={s.body} onChange={(e) => up({ body: e.target.value })} placeholder="One line on how you help" aria-label="Description" />
            </div>
          )}
        />
      </Group>
      <Group title="Why choose us" description="Reasons to work with you." defaultOpen={false} badge={<CountBadge n={form.why_items.filter((i) => i.title.trim()).length} />}>
        <Field label="Section heading">
          <Input value={form.why_heading} onChange={(e) => set("why_heading", e.target.value)} />
        </Field>
        <Field label="Short intro">
          <textarea className={cn(textareaClass, "min-h-16")} value={form.why_intro} onChange={(e) => set("why_intro", e.target.value)} />
        </Field>
        <ListEditor
          items={form.why_items}
          onChange={(why_items) => set("why_items", why_items)}
          blank={{ title: "", body: "" }}
          addLabel="Add reason"
          render={(s, up) => (
            <div className="space-y-2">
              <Input value={s.title} onChange={(e) => up({ title: e.target.value })} placeholder="Reason" aria-label="Reason" />
              <Input value={s.body} onChange={(e) => up({ body: e.target.value })} placeholder="Supporting line (optional)" aria-label="Supporting line" />
            </div>
          )}
        />
      </Group>
      <Group title="Team" description="People visitors will speak to. Only what you enter here is shown." defaultOpen={false} badge={<CountBadge n={c.team.length} />}>
        {data.teamNames.length && !imported ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              const have = new Set(c.team.map((m) => m.name.trim().toLowerCase()));
              const add = data.teamNames.filter((t) => !have.has(t.name.toLowerCase())).map((t) => ({ name: t.name, role: t.role, phone: "", photo: "" }));
              setConfig({ team: [...c.team, ...add] });
              setImported(true);
            }}
          >
            <UserPlus /> Add from my team ({data.teamNames.length})
          </Button>
        ) : null}
        <ListEditor
          items={c.team}
          onChange={(team) => setConfig({ team })}
          blank={{ name: "", role: "", phone: "", photo: "" }}
          addLabel="Add person"
          render={(m, up, i) => (
            <div className="grid grid-cols-[48px_1fr] gap-3">
              <div className="space-y-1">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-muted text-xs text-muted-foreground">
                  {m.photo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.photo} alt="" className="h-full w-full object-cover" />
                  ) : (
                    "Photo"
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <Input value={m.name} onChange={(e) => up({ name: e.target.value })} placeholder="Name" aria-label="Name" />
                <Input value={m.role} onChange={(e) => up({ role: e.target.value })} placeholder="Role, e.g. Rentals, Sohna Road" aria-label="Role" />
                <Input value={m.phone} onChange={(e) => up({ phone: e.target.value })} placeholder="Phone (optional, shown publicly)" aria-label="Phone" />
                <UploadButton
                  label={m.photo ? "Replace photo" : "Add photo"}
                  accept="image"
                  busy={uploader.busy[`team-${i}`]}
                  onFile={async (f) => {
                    const url = await uploader.upload(f, `team-${i}`, "about");
                    if (url) up({ photo: url });
                  }}
                />
              </div>
            </div>
          )}
        />
      </Group>
      <Group title="Testimonials" description="Only add words from real clients, with their permission." defaultOpen={false} badge={<CountBadge n={form.testimonials.filter((t) => t.name && t.text).length} />}>
        <ListEditor
          items={form.testimonials}
          onChange={(t) => set("testimonials", t)}
          blank={{ name: "", text: "", city: "" }}
          addLabel="Add testimonial"
          render={(t, up) => (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <Input value={t.name} onChange={(e) => up({ name: e.target.value })} placeholder="Client name" aria-label="Client name" />
                <Input value={t.city || ""} onChange={(e) => up({ city: e.target.value })} placeholder="Area or city" aria-label="Area or city" />
              </div>
              <textarea className={cn(textareaClass, "min-h-16")} value={t.text} onChange={(e) => up({ text: e.target.value })} placeholder="What they said" aria-label="Testimonial" />
            </div>
          )}
        />
      </Group>
      <Group title="FAQs" description="Answer the questions buyers and tenants ask you most." defaultOpen={false} badge={<CountBadge n={c.faqs.length} />}>
        <ListEditor
          items={c.faqs}
          onChange={(faqs) => setConfig({ faqs })}
          blank={{ q: "", a: "" }}
          addLabel="Add question"
          render={(f, up) => (
            <div className="space-y-2">
              <Input value={f.q} onChange={(e) => up({ q: e.target.value })} placeholder="Question" aria-label="Question" />
              <textarea className={cn(textareaClass, "min-h-16")} value={f.a} onChange={(e) => up({ a: e.target.value })} placeholder="Answer" aria-label="Answer" />
            </div>
          )}
        />
      </Group>
      <Group title="Guides and notes" description="Short articles in your own words, such as a guide to renting in your area." defaultOpen={false} badge={<CountBadge n={c.insights.length} />}>
        <ListEditor
          items={c.insights}
          onChange={(insights) => setConfig({ insights })}
          blank={{ title: "", body: "" }}
          addLabel="Add note"
          max={6}
          render={(s, up) => (
            <div className="space-y-2">
              <Input value={s.title} onChange={(e) => up({ title: e.target.value })} placeholder="Title" aria-label="Title" />
              <textarea className={cn(textareaClass, "min-h-20")} value={s.body} onChange={(e) => up({ body: e.target.value })} placeholder="Write a few short paragraphs" aria-label="Text" />
            </div>
          )}
        />
        <p className="text-xs text-muted-foreground">Write from your own experience. Avoid prices, returns or statistics you can&apos;t back up.</p>
      </Group>
      <Group title="Locality notes" description="A line about each area you have listings in. Shown on the localities section." defaultOpen={false}>
        {inv.localities.length ? (
          inv.localities.slice(0, 12).map((l) => (
            <Field key={l.name} label={`${l.name} (${l.count})`}>
              <Input
                value={c.locality_notes[l.name] || ""}
                onChange={(e) => setConfig({ locality_notes: { ...c.locality_notes, [l.name]: e.target.value } })}
                placeholder="e.g. Quiet sectors close to schools and the metro"
              />
            </Field>
          ))
        ) : (
          <p className="text-[13px] text-muted-foreground">Localities appear here once you publish properties.</p>
        )}
      </Group>
    </>
  );
}

function CountBadge({ n }: { n: number }) {
  return <Badge tone={n ? "default" : "outline"}>{n || "Empty"}</Badge>;
}

/* ───────────────────────── Inventory ───────────────────────── */

export function InventoryPanel({ form, setConfig, data, inv }: PanelProps) {
  const noPrice = data.listings.filter((l) => !hasPrice(l));
  const filterRows = [
    { label: "Buy, rent or lease", n: inv.filters.purposes.length, why: "All listings have the same purpose" },
    { label: "Property type", n: inv.filters.types.length, why: "Only one property type" },
    { label: "Locality", n: inv.filters.localities.length, why: "Only one locality" },
    { label: "Bedrooms", n: inv.filters.bhk.length, why: "No homes with bedrooms set" },
    { label: "Furnishing", n: inv.filters.furnishing.length, why: "Furnishing not set on listings" },
    { label: "Budget", n: inv.filters.budgets.sale.length + inv.filters.budgets.rent.length, why: "Not enough priced listings" },
  ];
  return (
    <>
      <Group title="What your website shows" description="Only active properties that are not sold or rented appear.">
        <dl className="grid grid-cols-3 gap-2">
          {[
            ["Published", inv.total],
            ["For sale", inv.sale],
            ["For rent or lease", inv.rent],
            ["Homes", inv.residential],
            ["Commercial", inv.commercial],
            ["Localities", inv.localities.length],
          ].map(([l, n]) => (
            <div key={String(l)} className="rounded-md border border-border p-2.5">
              <dd className="text-lg font-semibold tabular-nums">{n}</dd>
              <dt className="text-xs text-muted-foreground">{l}</dt>
            </div>
          ))}
        </dl>
        {data.hidden.inactive + data.hidden.closed > 0 ? (
          <p className="text-[13px] text-muted-foreground">
            Not shown: {data.hidden.inactive ? `${data.hidden.inactive} saved as draft or inactive` : ""}
            {data.hidden.inactive && data.hidden.closed ? ", " : ""}
            {data.hidden.closed ? `${data.hidden.closed} sold, rented or unpublished` : ""}.
          </p>
        ) : null}
        <Button asChild size="sm" variant="outline">
          <Link href="/portal/properties">Manage properties</Link>
        </Button>
      </Group>
      <Group title="Featured properties" description="Mark properties as Featured on the Properties page to show them here.">
        {inv.featured.length ? (
          <ul className="space-y-1.5">
            {inv.featured.map((l) => (
              <li key={l.id} className="flex items-center gap-2 text-[13px]">
                <span className="relative h-8 w-12 shrink-0 overflow-hidden rounded bg-muted">
                  {coverOf(l) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={coverOf(l) as string} alt="" className="h-full w-full object-cover" />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 truncate">{l.title}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[13px] text-muted-foreground">No properties are marked Featured, so the Featured section is hidden.</p>
        )}
        <Field label="Properties per section" hint="How many cards the Featured, Latest and All sections show before “View all”.">
          <Segmented label="Properties per section" value={form.config.listing_limit} options={[3, 6, 9, 12].map((n) => ({ value: n, label: String(n) }))} onChange={(v) => setConfig({ listing_limit: v })} />
        </Field>
      </Group>
      <Group title="Search filters visitors will see" description="Filters appear only when your listings have that information.">
        <ul className="space-y-1.5">
          {filterRows.map((r) => (
            <li key={r.label} className="flex items-start justify-between gap-3 text-[13px]">
              <span className="flex items-center gap-2">
                {r.n > 1 ? <CheckCircle2 className="h-4 w-4 text-success" aria-hidden /> : <EyeOff className="h-4 w-4 text-muted-foreground" aria-hidden />}
                {r.label}
              </span>
              <span className="text-right text-muted-foreground">{r.n > 1 ? `${r.n} options` : r.why}</span>
            </li>
          ))}
        </ul>
      </Group>
      {noPrice.length ? (
        <Group title="Missing details" description="These show “Price on request” on your site.">
          <ul className="space-y-1">
            {noPrice.slice(0, 6).map((l) => (
              <li key={l.id}>
                <Link href={`/portal/properties/${l.id}/edit`} className="text-[13px] text-primary underline-offset-2 hover:underline">
                  {l.title}
                </Link>
              </li>
            ))}
          </ul>
        </Group>
      ) : null}
      {inv.projects.length ? (
        <Group title="Projects" description="Projects with at least one published listing." defaultOpen={false}>
          <ul className="space-y-1 text-[13px]">
            {inv.projects.map((p) => (
              <li key={p.id} className="flex justify-between gap-3">
                <span>{p.name}</span>
                <span className="text-muted-foreground">{p.count} listed</span>
              </li>
            ))}
          </ul>
        </Group>
      ) : null}
    </>
  );
}

/* ───────────────────────── Contact and SEO ───────────────────────── */

export function ContactPanel({ form, set, setConfig, data, uploader }: PanelProps) {
  const c = form.config;
  const p = data.profile;
  const title = form.seo_title || `${p.business_name} | Properties${p.city ? ` in ${p.city}` : ""}`;
  const desc = form.seo_description || form.hero_subtitle || p.description || "";
  const share = c.share_image || form.banner_images[0] || "";
  return (
    <>
      <Group title="Contact details" description="Used by the call, WhatsApp and email buttons.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Phone">
            <Input value={form.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} placeholder={p.mobile} />
          </Field>
          <Field label="WhatsApp">
            <Input value={form.contact_whatsapp} onChange={(e) => set("contact_whatsapp", e.target.value)} placeholder={p.whatsapp_number || p.mobile} />
          </Field>
        </div>
        <Field label="Email">
          <Input value={form.contact_email} onChange={(e) => set("contact_email", e.target.value)} placeholder={p.email || ""} />
        </Field>
        <Field label="Office hours" hint="Optional, for example “Mon to Sat, 10 am to 7 pm. Sundays by appointment.”">
          <Input value={c.office_hours} onChange={(e) => setConfig({ office_hours: e.target.value })} />
        </Field>
        <div className="rounded-md border border-border bg-muted p-3 text-[13px]">
          <p className="font-medium">From your business profile</p>
          <p className="mt-1 text-muted-foreground">{p.business_address || "No office address yet, so the map section is hidden."}</p>
          <Link href="/portal/settings?section=workspace#business-profile" className="mt-1 inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline">
            <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit address, map link and photo
          </Link>
        </div>
      </Group>
      <Group title="Social links and legal" defaultOpen={false}>
        {(["instagram", "facebook", "youtube", "linkedin", "x"] as const).map((k) => (
          <Field key={k} label={{ instagram: "Instagram", facebook: "Facebook", youtube: "YouTube", linkedin: "LinkedIn", x: "X" }[k]}>
            <Input
              value={c.social[k]}
              onChange={(e) => setConfig({ social: { ...c.social, [k]: e.target.value } })}
              placeholder="https://"
              aria-invalid={Boolean(c.social[k]) && !/^https?:\/\//i.test(c.social[k])}
            />
          </Field>
        ))}
        <Field label="RERA registration number" hint="Shown in the footer only if you enter it. Check it matches your registration.">
          <Input value={c.rera} onChange={(e) => setConfig({ rera: e.target.value })} />
        </Field>
        <Field label="Privacy policy link" hint="Link to your own privacy policy page, if you have one.">
          <Input value={c.privacy_url} onChange={(e) => setConfig({ privacy_url: e.target.value })} placeholder="https://" />
        </Field>
      </Group>
      <Group title="Search and sharing" description="How your site appears on Google and when shared on WhatsApp.">
        <Field label="Page title" count={form.seo_title.length} max={60}>
          <Input value={form.seo_title} onChange={(e) => set("seo_title", e.target.value)} placeholder={title} />
        </Field>
        <Field label="Description" count={form.seo_description.length} max={160}>
          <textarea className={cn(textareaClass, "min-h-16")} value={form.seo_description} onChange={(e) => set("seo_description", e.target.value)} placeholder={desc} />
        </Field>
        <div className="rounded-md border border-border p-3">
          <p className="text-xs text-muted-foreground">Search result preview</p>
          <p className="mt-1 truncate text-xs text-success">sambhaalhub.com/site/{data.slug}</p>
          <p className="truncate text-[15px] font-medium text-primary">{title}</p>
          <p className="line-clamp-2 text-[13px] text-muted-foreground">{desc || "Add a description so people know what you offer."}</p>
        </div>
        <Field label="Sharing image" hint="Shown in link previews. Uses your main hero image unless you add one.">
          <div className="flex items-center gap-3">
            <div className="h-14 w-24 shrink-0 overflow-hidden rounded border border-border bg-muted">
              {share ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={share} alt="" className="h-full w-full object-cover" />
              ) : null}
            </div>
            <UploadButton
              label={c.share_image ? "Replace" : "Upload"}
              accept="image"
              busy={uploader.busy.share}
              onFile={async (f) => {
                const url = await uploader.upload(f, "share", "section");
                if (url) setConfig({ share_image: url });
              }}
            />
            {c.share_image ? (
              <Button type="button" size="sm" variant="ghost" onClick={() => setConfig({ share_image: "" })}>
                Use hero image
              </Button>
            ) : null}
          </div>
        </Field>
      </Group>
      <Group title="Website visibility">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-sm font-medium">{form.published ? "Live" : "Draft"}</p>
            <p className="text-[13px] text-muted-foreground">
              {form.published ? "Anyone with the link can see your website." : "Your website is hidden. Visitors see a not found page."}
            </p>
          </div>
          <Switch checked={form.published} onChange={(v) => set("published", v)} label="Website is live" />
        </div>
        <p className="text-xs text-muted-foreground">Takes effect when you save.</p>
      </Group>
    </>
  );
}

/* ───────────────────────── Page sections ───────────────────────── */

export function SectionsPanel({ form, set, setConfig, blockers, goTo, showInPreview }: PanelProps) {
  const theme = form.template_id;
  const order: SectionKey[] = sectionOrder(form.config, theme).filter((k) => k !== "hero");
  const [drag, setDrag] = useState<SectionKey | null>(null);
  const setOrder = (next: SectionKey[]) => setConfig({ orders: { ...form.config.orders, [theme]: ["hero", ...next] } });
  const move = (key: SectionKey, d: number) => {
    const i = order.indexOf(key);
    const j = i + d;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  };
  const inHero = theme !== "professional" ? (["search"] as SectionKey[]) : [];

  return (
    <Group title="Page sections" description="Drag to reorder. Switch sections on or off. The order is saved per theme.">
      <ul className="divide-y divide-border rounded-md border border-border">
        <li className="flex items-center gap-3 bg-muted px-3 py-2.5 text-[13px]">
          <Lock className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="flex-1">
            <span className="font-medium">Header and hero</span>
            <span className="block text-muted-foreground">Always first</span>
          </span>
        </li>
        {order.map((key, i) => {
          const on = form.visibility[key];
          const blocker = blockers[key];
          const meta = SECTION_META[key];
          const embedded = inHero.includes(key);
          return (
            <li
              key={key}
              draggable
              onDragStart={() => setDrag(key)}
              onDragEnd={() => setDrag(null)}
              onDragOver={(e) => {
                e.preventDefault();
                if (!drag || drag === key) return;
                const next = order.filter((k) => k !== drag);
                next.splice(next.indexOf(key) + (order.indexOf(drag) < i ? 1 : 0), 0, drag);
                setOrder(next);
              }}
              className={cn("group flex items-start gap-2 bg-card px-2 py-2.5", drag === key && "opacity-50")}
            >
              <GripVertical className="mt-1 h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden />
              <button
                type="button"
                className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => (on && !blocker ? showInPreview(key) : goTo(meta.editIn))}
              >
                <span className={cn("block text-[13px] font-medium", !on && "text-muted-foreground")}>{meta.label}</span>
                {!on ? (
                  <span className="block text-xs text-muted-foreground">Hidden</span>
                ) : blocker ? (
                  <span className="flex items-center gap-1 text-xs text-warning">
                    <AlertCircle className="h-3 w-3 shrink-0" aria-hidden />
                    Not shown: {blocker}
                  </span>
                ) : embedded ? (
                  <span className="block text-xs text-muted-foreground">Shown inside the hero in this theme</span>
                ) : (
                  <span className="flex items-center gap-1 text-xs text-success">
                    <Eye className="h-3 w-3" aria-hidden /> Showing
                  </span>
                )}
              </button>
              <span className="flex shrink-0 items-center gap-0.5">
                {blocker && on ? (
                  <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => goTo(meta.editIn)}>
                    Fix
                  </Button>
                ) : null}
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => move(key, -1)} disabled={i === 0} aria-label={`Move ${meta.label} up`}>
                  <ArrowUp />
                </Button>
                <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => move(key, 1)} disabled={i === order.length - 1} aria-label={`Move ${meta.label} down`}>
                  <ArrowDown />
                </Button>
                <Switch checked={on} onChange={(v) => set("visibility", { ...form.visibility, [key]: v })} label={`Show ${meta.label}`} />
              </span>
            </li>
          );
        })}
        <li className="flex items-center gap-3 bg-muted px-3 py-2.5 text-[13px]">
          <Lock className="h-4 w-4 text-muted-foreground" aria-hidden />
          <span className="font-medium">Footer</span>
        </li>
      </ul>
      <Button type="button" size="sm" variant="ghost" onClick={() => setConfig({ orders: { ...form.config.orders, [theme]: undefined } })}>
        Reset to theme order
      </Button>
    </Group>
  );
}
