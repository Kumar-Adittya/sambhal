"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, ExternalLink, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MEDIA_ACCEPT, MEDIA_MAX_BYTES, MEDIA_TYPES, formatBytes, mimeFromFileName } from "@/lib/media-rules";
import { uploadMedia } from "@/lib/media-upload-client";
import {
  MICROSITE_TEMPLATE_THEMES,
  MicrositeTemplateMiniPreview,
  MicrositeTemplatePreviewButton,
  MicrositeTemplatePreviewModal,
} from "@/components/portal/microsite-template-preview";
import {
  DEFAULT_WHY_HEADING,
  parseWhyChooseUs,
  serializeWhyChooseUs,
  type WhyBenefit,
} from "@/lib/microsite/why-choose-us";

const SECTION_KEYS = [
  "hero",
  "search",
  "featured",
  "latest",
  "localities",
  "categories",
  "about",
  "why",
  "testimonials",
  "contact",
  "maps",
] as const;

const SECTION_LABEL: Record<(typeof SECTION_KEYS)[number], string> = {
  hero: "Hero",
  search: "Search bar",
  featured: "Featured listings",
  latest: "Latest listings",
  localities: "Localities",
  categories: "Categories",
  about: "About",
  why: "Why choose us",
  testimonials: "Testimonials",
  contact: "Contact form",
  maps: "Map",
};

type Testimonial = { name: string; text: string; city?: string };

function EditorSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      className="scroll-mt-20 rounded-lg border border-border bg-card shadow-xs"
    >
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold leading-6 tracking-[-0.01em]">
          {title}
        </h2>
        {description ? (
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {description}
          </p>
        ) : null}
      </header>
      <div className="space-y-4 p-5">{children}</div>
    </section>
  );
}

const textareaClass =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const hex = value?.startsWith("#") ? value : `#${value || "000000"}`;
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-2">
        <input
          type="color"
          value={hex.slice(0, 7)}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-input bg-card p-1"
          aria-label={`${label} picker`}
        />
        <Input
          value={hex}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#0F3D2E"
          className="font-mono"
        />
      </div>
    </div>
  );
}

export function MicrositeEditor({
  initial,
  slug,
}: {
  initial: Record<string, unknown>;
  slug: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(
    null,
  );

  const initialTestimonials = Array.isArray(initial.testimonials)
    ? (initial.testimonials as Testimonial[])
    : [];
  const initialBanners = Array.isArray(initial.banner_images)
    ? (initial.banner_images as string[])
    : [];
  const initialWhy = parseWhyChooseUs(
    Array.isArray(initial.why_choose_us) ? (initial.why_choose_us as string[]) : [],
  );

  const [form, setForm] = useState({
    template_id: String(initial.template_id || "luxury"),
    primary_color: String(initial.primary_color || "#0F3D2E"),
    accent_color: String(initial.accent_color || "#C45C26"),
    logo_url: String(initial.logo_url || ""),
    favicon_url: String(initial.favicon_url || ""),
    banner_images: initialBanners.length ? initialBanners : [""],
    hero_title: String(initial.hero_title || ""),
    hero_subtitle: String(initial.hero_subtitle || ""),
    about_text: String(initial.about_text || ""),
    why_heading: initialWhy.heading || DEFAULT_WHY_HEADING,
    why_intro: initialWhy.intro,
    why_items: (initialWhy.items.length
      ? initialWhy.items
      : [{ title: "", body: "" }]) as WhyBenefit[],
    testimonials: initialTestimonials.length
      ? initialTestimonials
      : [{ name: "", text: "", city: "" }],
    contact_phone: String(initial.contact_phone || ""),
    contact_whatsapp: String(initial.contact_whatsapp || ""),
    contact_email: String(initial.contact_email || ""),
    seo_title: String(initial.seo_title || ""),
    seo_description: String(initial.seo_description || ""),
    published: Boolean(initial.published),
    sections:
      (initial.sections as Record<string, boolean>) ||
      Object.fromEntries(SECTION_KEYS.map((k) => [k, true])),
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  // Which image slot is uploading ("logo", "favicon", "banner-0"…) and how far along.
  const [uploading, setUploading] = useState<Record<string, number>>({});

  /** Upload to the central media store (tenant's microsite folder) and use the returned URL. */
  async function onPickImage(
    file: File | null,
    slot: string,
    role: "logo" | "favicon" | "banner",
    apply: (url: string) => void,
  ) {
    if (!file) return;
    const kind = role === "favicon" ? "icon" : role === "logo" ? "logo" : "image";
    const type = file.type || mimeFromFileName(file.name) || "";
    if (!(type in MEDIA_TYPES[kind])) {
      setError(
        role === "favicon"
          ? "Use a PNG or ICO file for the favicon."
          : role === "logo"
            ? "Use a PNG or JPEG/JPG image for the logo."
            : "Use a JPG, PNG or WebP image.",
      );
      return;
    }
    if (file.size > MEDIA_MAX_BYTES[kind]) {
      setError(`Image must be under ${formatBytes(MEDIA_MAX_BYTES[kind])}.`);
      return;
    }
    setError(null);
    setUploading((u) => ({ ...u, [slot]: 0 }));
    const res = await uploadMedia(file, { module: "microsites", role, entityId: "main" }, (pct) =>
      setUploading((u) => ({ ...u, [slot]: pct })),
    );
    setUploading((u) => {
      const next = { ...u };
      delete next[slot];
      return next;
    });
    if (res.ok) apply(res.asset.url);
    else setError(res.error);
  }
  const isUploading = Object.keys(uploading).length > 0;

  function save() {
    setMsg(null);
    setError(null);
    start(async () => {
      const payload = {
        ...form,
        logo_url: form.logo_url.trim(),
        clear_logo: !form.logo_url.trim(),
        favicon_url: form.favicon_url.trim(),
        banner_images: form.banner_images.map((u) => u.trim()).filter(Boolean),
        why_choose_us: serializeWhyChooseUs({
          heading: form.why_heading,
          intro: form.why_intro,
          items: form.why_items,
        }),
        testimonials: form.testimonials
          .map((t) => ({
            name: t.name.trim(),
            text: t.text.trim(),
            city: (t.city || "").trim() || undefined,
          }))
          .filter((t) => t.name && t.text),
      };
      const res = await fetch("/api/microsite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Save failed");
        return;
      }
      setMsg("Microsite saved. Preview updates immediately.");
      router.refresh();
    });
  }

  const banner = form.banner_images.find((u) => u.trim()) || "";
  const navItems = [
    ["template", "Template"],
    ["brand", "Brand"],
    ["images", "Images"],
    ["content", "Content"],
    ["contact", "Contact and SEO"],
    ["sections", "Sections"],
  ] as const;

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-4">
        <nav
          aria-label="Editor sections"
          className="flex gap-1 overflow-x-auto"
        >
          {navItems.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              className="inline-flex h-8 shrink-0 items-center rounded-md px-3 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              {label}
            </a>
          ))}
        </nav>
        <EditorSection
          id="template"
          title="Template"
          description="Switching template only changes presentation. Listings stay as they are."
        >
          <div className="grid gap-3 md:grid-cols-3">
            {MICROSITE_TEMPLATE_THEMES.map((t) => (
              <div
                key={t.id}
                className={`relative rounded-lg border p-3 text-left transition-colors ${
                  form.template_id === t.id
                    ? "border-primary bg-brand-soft ring-1 ring-primary"
                    : "border-border bg-card hover:bg-accent"
                }`}
              >
                <div className="absolute right-2 top-2 z-10">
                  <MicrositeTemplatePreviewButton
                    templateId={t.id}
                    onPreview={setPreviewTemplateId}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => set("template_id", t.id)}
                  className="w-full pr-10 text-left"
                >
                  <MicrositeTemplateMiniPreview templateId={t.id} />
                  <p className="mt-3 text-sm font-semibold">{t.name}</p>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">
                    {t.blurb}
                  </p>
                </button>
              </div>
            ))}
          </div>
        </EditorSection>

        {previewTemplateId && (
          <MicrositeTemplatePreviewModal
            templateId={previewTemplateId}
            onClose={() => setPreviewTemplateId(null)}
            onUse={() => {
              set("template_id", previewTemplateId);
              setPreviewTemplateId(null);
            }}
          />
        )}

        <EditorSection
          id="brand"
          title="Brand colours"
          description="Used for buttons, links and highlights on your microsite."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <ColorField
              label="Primary color"
              value={form.primary_color}
              onChange={(v) => set("primary_color", v)}
            />
            <ColorField
              label="Accent color"
              value={form.accent_color}
              onChange={(v) => set("accent_color", v)}
            />
          </div>
        </EditorSection>

        <EditorSection
          id="images"
          title="Logo and banners"
          description="Upload an image or paste an image link. The first banner is the hero image."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Site logo</Label>
              <p className="text-xs text-muted-foreground">
                Shows on the top-left of your microsite header. PNG, JPEG or JPG only.
              </p>
              <Input
                value={form.logo_url}
                onChange={(e) => set("logo_url", e.target.value)}
                placeholder="https://…/logo.png"
              />
              <Input
                type="file"
                accept={MEDIA_ACCEPT.logo}
                disabled={"logo" in uploading}
                onChange={(e) => {
                  void onPickImage(e.target.files?.[0] || null, "logo", "logo", (url) =>
                    set("logo_url", url),
                  );
                  e.target.value = "";
                }}
              />
              <UploadNote pct={uploading.logo} />
              {form.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={form.logo_url}
                  alt="Logo preview"
                  className="mt-2 h-16 w-auto rounded border border-[var(--border)] bg-card object-contain p-1"
                />
              ) : null}
            </div>
            <div className="space-y-2">
              <Label>Favicon</Label>
              <p className="text-xs text-muted-foreground">
                The small icon in the browser tab. Square PNG or ICO, up to 1 MB.
              </p>
              <Input
                type="file"
                accept={MEDIA_ACCEPT.icon}
                disabled={"favicon" in uploading}
                onChange={(e) => {
                  void onPickImage(e.target.files?.[0] || null, "favicon", "favicon", (url) =>
                    set("favicon_url", url),
                  );
                  e.target.value = "";
                }}
              />
              <UploadNote pct={uploading.favicon} />
              {form.favicon_url ? (
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={form.favicon_url}
                    alt="Favicon preview"
                    className="h-8 w-8 rounded border border-[var(--border)] bg-card object-contain p-0.5"
                  />
                  <Button type="button" size="sm" variant="ghost" onClick={() => set("favicon_url", "")}>
                    Remove
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label>Banner / hero images</Label>
              <div className="space-y-3">
                {form.banner_images.map((url, idx) => (
                  <div
                    key={`banner-${idx}`}
                    className="rounded-md border border-border p-3"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        value={url.startsWith("data:") ? "" : url}
                        onChange={(e) => {
                          const next = [...form.banner_images];
                          next[idx] = e.target.value;
                          set("banner_images", next);
                        }}
                        placeholder={`Banner ${idx + 1} image URL`}
                        className="min-w-[220px] flex-1"
                      />
                      <Input
                        type="file"
                        accept={MEDIA_ACCEPT.image}
                        className="max-w-[220px]"
                        disabled={`banner-${idx}` in uploading}
                        onChange={(e) => {
                          void onPickImage(
                            e.target.files?.[0] || null,
                            `banner-${idx}`,
                            "banner",
                            (url) =>
                              setForm((f) => {
                                const next = [...f.banner_images];
                                next[idx] = url;
                                return { ...f, banner_images: next };
                              }),
                          );
                          e.target.value = "";
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          set(
                            "banner_images",
                            form.banner_images.filter((_, i) => i !== idx),
                          )
                        }
                      >
                        Remove
                      </Button>
                    </div>
                    <UploadNote pct={uploading[`banner-${idx}`]} />
                    {url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={url}
                        alt={`Banner ${idx + 1}`}
                        className="mt-2 h-28 w-full rounded-md object-cover"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  set("banner_images", [...form.banner_images, ""])
                }
              >
                Add banner image
              </Button>
            </div>
          </div>
        </EditorSection>

        <EditorSection
          id="content"
          title="Content"
          description="What visitors read first: hero, about, reasons to choose you and testimonials."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5 md:col-span-2">
              <Label>Hero title</Label>
              <Input
                value={form.hero_title}
                onChange={(e) => set("hero_title", e.target.value)}
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>Hero subtitle</Label>
              <Input
                value={form.hero_subtitle}
                onChange={(e) => set("hero_subtitle", e.target.value)}
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>About text</Label>
              <textarea
                className={`min-h-28 ${textareaClass}`}
                value={form.about_text}
                onChange={(e) => set("about_text", e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <Label>Why choose us</Label>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Heading, short intro, and benefit title/body pairs shown on the published microsite.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="why_heading">Section heading</Label>
              <Input
                id="why_heading"
                value={form.why_heading}
                onChange={(e) => set("why_heading", e.target.value)}
                placeholder={DEFAULT_WHY_HEADING}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="why_intro">Short description</Label>
              <textarea
                id="why_intro"
                className={`min-h-20 ${textareaClass}`}
                value={form.why_intro}
                onChange={(e) => set("why_intro", e.target.value)}
                placeholder="One or two sentences on what sets you apart"
              />
            </div>
            <div className="space-y-2">
              <Label>Benefits</Label>
              {form.why_items.map((item, idx) => (
                <div
                  key={`why-${idx}`}
                  className="grid gap-2 rounded-md border border-border p-3 md:grid-cols-[1fr_1.4fr_auto]"
                >
                  <Input
                    value={item.title}
                    onChange={(e) => {
                      const next = [...form.why_items];
                      next[idx] = { ...next[idx], title: e.target.value };
                      set("why_items", next);
                    }}
                    placeholder="Benefit title"
                  />
                  <Input
                    value={item.body}
                    onChange={(e) => {
                      const next = [...form.why_items];
                      next[idx] = { ...next[idx], body: e.target.value };
                      set("why_items", next);
                    }}
                    placeholder="Short supporting line"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      set(
                        "why_items",
                        form.why_items.filter((_, i) => i !== idx),
                      )
                    }
                  >
                    Remove
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => set("why_items", [...form.why_items, { title: "", body: "" }])}
              >
                Add benefit
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Testimonials</Label>
            {form.testimonials.map((t, idx) => (
              <div
                key={`t-${idx}`}
                className="grid gap-2 rounded-md border border-border p-3 md:grid-cols-3"
              >
                <Input
                  value={t.name}
                  onChange={(e) => {
                    const next = [...form.testimonials];
                    next[idx] = { ...next[idx], name: e.target.value };
                    set("testimonials", next);
                  }}
                  placeholder="Name"
                />
                <Input
                  value={t.city || ""}
                  onChange={(e) => {
                    const next = [...form.testimonials];
                    next[idx] = { ...next[idx], city: e.target.value };
                    set("testimonials", next);
                  }}
                  placeholder="City"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    set(
                      "testimonials",
                      form.testimonials.filter((_, i) => i !== idx),
                    )
                  }
                >
                  Remove
                </Button>
                <textarea
                  className={`min-h-20 md:col-span-3 ${textareaClass}`}
                  value={t.text}
                  onChange={(e) => {
                    const next = [...form.testimonials];
                    next[idx] = { ...next[idx], text: e.target.value };
                    set("testimonials", next);
                  }}
                  placeholder="Testimonial text"
                />
              </div>
            ))}
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() =>
                set("testimonials", [
                  ...form.testimonials,
                  { name: "", text: "", city: "" },
                ])
              }
            >
              Add testimonial
            </Button>
          </div>
        </EditorSection>

        <EditorSection
          id="contact"
          title="Contact and SEO"
          description="Shown on the contact section and in search results."
        >
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Contact phone</Label>
              <Input
                value={form.contact_phone}
                onChange={(e) => set("contact_phone", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>WhatsApp</Label>
              <Input
                value={form.contact_whatsapp}
                onChange={(e) => set("contact_whatsapp", e.target.value)}
              />
            </div>
            <div className="space-y-1.5 md:col-span-2">
              <Label>Email</Label>
              <Input
                value={form.contact_email}
                onChange={(e) => set("contact_email", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>SEO title</Label>
              <Input
                value={form.seo_title}
                onChange={(e) => set("seo_title", e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>SEO description</Label>
              <Input
                value={form.seo_description}
                onChange={(e) => set("seo_description", e.target.value)}
              />
            </div>
          </div>
        </EditorSection>

        <EditorSection
          id="sections"
          title="Sections"
          description="Turn parts of the page on or off."
        >
          <div className="grid gap-x-6 sm:grid-cols-2">
            {SECTION_KEYS.map((key) => (
              <Toggle
                key={key}
                label={SECTION_LABEL[key]}
                checked={Boolean(form.sections[key])}
                onChange={(v) =>
                  set("sections", { ...form.sections, [key]: v })
                }
              />
            ))}
          </div>
        </EditorSection>

        <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/95 px-4 py-3 shadow-overlay backdrop-blur">
          <p className="text-[13px]" role="status" aria-live="polite">
            {error ? (
              <span className="text-destructive">{error}</span>
            ) : msg ? (
              <span className="text-success">{msg}</span>
            ) : (
              <span className="text-muted-foreground">
                Changes go live when you save.
              </span>
            )}
          </p>
          <Button disabled={pending || isUploading} onClick={save}>
            {pending ? "Saving…" : isUploading ? "Uploading…" : "Save changes"}
          </Button>
        </div>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <div className="rounded-lg border border-border bg-card shadow-xs">
          <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
            <div>
              <p className="text-base font-semibold leading-6">Live preview</p>
              <p className="text-[13px] text-muted-foreground">
                Updates as you type
              </p>
            </div>
            <Button asChild size="sm" variant="outline">
              <a href={`/site/${slug}`} target="_blank" rel="noreferrer">
                <ExternalLink strokeWidth={1.75} />
                Open
              </a>
            </Button>
          </div>
          <div className="p-4">
            <MicrositeLivePreview
              logo={form.logo_url}
              banner={banner}
              primary={form.primary_color}
              accent={form.accent_color}
              title={form.hero_title}
              subtitle={form.hero_subtitle}
              serif={form.template_id === "luxury"}
            />
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-5 shadow-xs">
          <Toggle
            label="Published"
            description={
              form.published
                ? "Anyone with the link can see your microsite."
                : "Only you can see it while it is a draft."
            }
            checked={form.published}
            onChange={(v) => set("published", v)}
          />
          <div className="mt-3 flex items-center gap-2 rounded-md border border-border bg-muted px-3 py-2">
            <Globe
              className="h-4 w-4 shrink-0 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden
            />
            <code className="min-w-0 flex-1 truncate font-mono text-xs">
              /site/{slug}
            </code>
            <CopyLinkButton path={`/site/${slug}`} />
          </div>
        </div>
      </aside>
    </div>
  );
}

function Toggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium">{label}</span>
        {description ? (
          <span className="block text-[13px] text-muted-foreground">
            {description}
          </span>
        ) : null}
      </span>
      <span className="relative inline-flex shrink-0">
        <input
          type="checkbox"
          className="peer sr-only"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="h-5 w-9 rounded-full bg-input transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-background" />
        <span className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-4" />
      </span>
    </label>
  );
}

function CopyLinkButton({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(
            `${window.location.origin}${path}`,
          );
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        } catch {}
      }}
    >
      {copied ? (
        <Check className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <Copy className="h-3.5 w-3.5" aria-hidden />
      )}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

function MicrositeLivePreview({
  logo,
  banner,
  primary,
  accent,
  title,
  subtitle,
  serif,
}: {
  logo: string;
  banner: string;
  primary: string;
  accent: string;
  title: string;
  subtitle: string;
  serif: boolean;
}) {
  return (
    <div
      className="microsite overflow-hidden rounded-md border border-border bg-white text-[#17211c]"
      aria-label="Microsite preview"
    >
      <div className="flex items-center justify-between gap-2 border-b border-black/5 px-3 py-2">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            className="h-5 w-auto max-w-[96px] object-contain"
          />
        ) : (
          <span
            className="h-5 w-16 rounded-sm"
            style={{ background: primary }}
          />
        )}
        <span className="flex gap-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-1.5 w-6 rounded-full bg-black/10" />
          ))}
        </span>
      </div>
      <div className="relative h-36 bg-neutral-200">
        {banner ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={banner}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 bg-black/35" />
        <div className="absolute inset-x-3 bottom-3 text-white">
          <p
            className={`line-clamp-2 text-lg leading-tight ${serif ? "font-display" : "font-semibold"}`}
          >
            {title || "Your hero title"}
          </p>
          <p className="mt-1 line-clamp-2 text-[11px] text-white/80">
            {subtitle || "A short line about what you sell and where."}
          </p>
        </div>
      </div>
      <div className="flex gap-2 p-3">
        <span
          className="inline-flex h-7 items-center rounded-md px-3 text-[11px] font-medium text-white"
          style={{ background: primary }}
        >
          Schedule a visit
        </span>
        <span
          className="inline-flex h-7 items-center rounded-md border px-3 text-[11px] font-medium"
          style={{ borderColor: accent, color: accent }}
        >
          Call now
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 px-3 pb-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-1">
            <div className="h-12 rounded-sm bg-neutral-100" />
            <div className="h-1.5 w-3/4 rounded-full bg-black/10" />
            <div
              className="h-1.5 w-1/2 rounded-full"
              style={{ background: accent, opacity: 0.6 }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function UploadNote({ pct }: { pct?: number }) {
  if (pct === undefined) return null;
  return (
    <div className="space-y-1" aria-live="polite">
      <p className="text-xs text-muted-foreground">Uploading {pct}%</p>
      <div
        className="h-1 overflow-hidden rounded-full bg-muted"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Image upload"
      >
        <div className="h-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
