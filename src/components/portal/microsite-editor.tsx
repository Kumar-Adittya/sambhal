"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MICROSITE_TEMPLATE_THEMES,
  MicrositeTemplateMiniPreview,
  MicrositeTemplatePreviewButton,
  MicrositeTemplatePreviewModal,
} from "@/components/portal/microsite-template-preview";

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

type Testimonial = { name: string; text: string; city?: string };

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
          className="h-10 w-14 cursor-pointer rounded-md border border-[var(--border)] bg-white p-1"
          aria-label={`${label} picker`}
        />
        <Input
          value={hex}
          onChange={(e) => onChange(e.target.value)}
          placeholder="#0F3D2E"
          className="font-mono"
        />
        <div
          className="h-10 w-10 rounded-md border border-[var(--border)]"
          style={{ background: hex }}
          title={hex}
        />
      </div>
    </div>
  );
}

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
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
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);

  const initialTestimonials = Array.isArray(initial.testimonials)
    ? (initial.testimonials as Testimonial[])
    : [];
  const initialBanners = Array.isArray(initial.banner_images)
    ? (initial.banner_images as string[])
    : [];
  const initialWhy = Array.isArray(initial.why_choose_us)
    ? (initial.why_choose_us as string[])
    : [];

  const [form, setForm] = useState({
    template_id: String(initial.template_id || "luxury"),
    primary_color: String(initial.primary_color || "#0F3D2E"),
    accent_color: String(initial.accent_color || "#C45C26"),
    logo_url: String(initial.logo_url || ""),
    banner_images: initialBanners.length ? initialBanners : [""],
    hero_title: String(initial.hero_title || ""),
    hero_subtitle: String(initial.hero_subtitle || ""),
    about_text: String(initial.about_text || ""),
    why_choose_us: initialWhy.length ? initialWhy : [""],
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

  async function onPickImage(
    file: File | null,
    apply: (dataUrl: string) => void,
  ) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please choose an image file.");
      return;
    }
    if (file.size > 2_500_000) {
      setError("Image must be under 2.5MB for local upload.");
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    apply(dataUrl);
    setError(null);
  }

  function save() {
    setMsg(null);
    setError(null);
    start(async () => {
      const payload = {
        ...form,
        logo_url: form.logo_url.trim(),
        clear_logo: !form.logo_url.trim(),
        banner_images: form.banner_images.map((u) => u.trim()).filter(Boolean),
        why_choose_us: form.why_choose_us.map((u) => u.trim()).filter(Boolean),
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

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-foreground">1. Template</h2>
          <p className="text-sm text-[var(--muted-foreground)]">
            Choose a theme, then customize colors, images, and copy below.
          </p>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {MICROSITE_TEMPLATE_THEMES.map((t) => (
            <div
              key={t.id}
              className={`relative rounded-xl border p-3 text-left ${
                form.template_id === t.id
                  ? "border-[var(--primary)] bg-[var(--brand-soft)]"
                  : "border-[var(--border)] bg-white"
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
                <p className="mt-3 font-semibold">{t.name}</p>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">{t.blurb}</p>
              </button>
            </div>
          ))}
        </div>
      </section>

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

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">2. Brand colors</h2>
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
        <div
          className="rounded-xl border border-[var(--border)] p-4 text-sm"
          style={{
            background: `linear-gradient(135deg, ${form.primary_color}, ${form.accent_color})`,
            color: "#fff",
          }}
        >
          Live color preview — primary & accent blend
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">3. Logo & banner images</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <Label>Logo URL</Label>
            <Input
              value={form.logo_url}
              onChange={(e) => set("logo_url", e.target.value)}
              placeholder="https://…/logo.png"
            />
            <Input
              type="file"
              accept="image/*"
              onChange={(e) =>
                void onPickImage(e.target.files?.[0] || null, (dataUrl) =>
                  set("logo_url", dataUrl),
                )
              }
            />
            {form.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={form.logo_url}
                alt="Logo preview"
                className="mt-2 h-16 w-auto rounded border border-[var(--border)] bg-white object-contain p-1"
              />
            ) : null}
          </div>
          <div className="space-y-2 md:col-span-2">
            <Label>Banner / hero images</Label>
            <p className="text-xs text-[var(--muted-foreground)]">
              First image is the main hero. Add URLs or upload images.
            </p>
            <div className="space-y-3">
              {form.banner_images.map((url, idx) => (
                <div
                  key={`banner-${idx}`}
                  className="rounded-lg border border-[var(--border)] p-3"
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
                      accept="image/*"
                      className="max-w-[220px]"
                      onChange={(e) =>
                        void onPickImage(e.target.files?.[0] || null, (dataUrl) => {
                          const next = [...form.banner_images];
                          next[idx] = dataUrl;
                          set("banner_images", next);
                        })
                      }
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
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
              onClick={() => set("banner_images", [...form.banner_images, ""])}
            >
              Add banner image
            </Button>
          </div>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">4. Content</h2>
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
              className="min-h-28 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
              value={form.about_text}
              onChange={(e) => set("about_text", e.target.value)}
            />
          </div>
        </div>

        <div className="space-y-2">
          <Label>Why choose us</Label>
          {form.why_choose_us.map((item, idx) => (
            <div key={`why-${idx}`} className="flex gap-2">
              <Input
                value={item}
                onChange={(e) => {
                  const next = [...form.why_choose_us];
                  next[idx] = e.target.value;
                  set("why_choose_us", next);
                }}
                placeholder={`Point ${idx + 1}`}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  set(
                    "why_choose_us",
                    form.why_choose_us.filter((_, i) => i !== idx),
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
            onClick={() => set("why_choose_us", [...form.why_choose_us, ""])}
          >
            Add point
          </Button>
        </div>

        <div className="space-y-2">
          <Label>Testimonials</Label>
          {form.testimonials.map((t, idx) => (
            <div
              key={`t-${idx}`}
              className="grid gap-2 rounded-lg border border-[var(--border)] p-3 md:grid-cols-3"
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
                className="min-h-20 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm md:col-span-3"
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
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">5. Contact & SEO</h2>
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
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold tracking-tight text-foreground">6. Sections & publish</h2>
        <div className="flex flex-wrap gap-2">
          {SECTION_KEYS.map((key) => (
            <label
              key={key}
              className="flex items-center gap-2 rounded-md border border-[var(--border)] px-3 py-1.5 text-sm"
            >
              <input
                type="checkbox"
                checked={Boolean(form.sections[key])}
                onChange={(e) =>
                  set("sections", { ...form.sections, [key]: e.target.checked })
                }
              />
              {key}
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={form.published}
            onChange={(e) => set("published", e.target.checked)}
          />
          Published on /site/{slug}
        </label>
      </section>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {msg && <p className="text-sm text-[var(--primary)]">{msg}</p>}

      <div className="flex flex-wrap gap-2">
        <Button disabled={pending} onClick={save}>
          {pending ? "Saving…" : "Save microsite"}
        </Button>
        <Button asChild variant="outline">
          <a href={`/site/${slug}`} target="_blank" rel="noreferrer">
            Open live preview
          </a>
        </Button>
      </div>
    </div>
  );
}
