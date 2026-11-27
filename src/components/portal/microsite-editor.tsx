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
  "hero","search","featured","latest","localities","categories","about","why","testimonials","contact","maps",
];

export function MicrositeEditor({
  initial,
  slug,
}: {
  initial: Record<string, unknown> | null;
  slug: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const [form, setForm] = useState({
    template_id: String(initial?.template_id || "luxury"),
    primary_color: String(initial?.primary_color || "#0F3D2E"),
    accent_color: String(initial?.accent_color || "#C45C26"),
    hero_title: String(initial?.hero_title || ""),
    hero_subtitle: String(initial?.hero_subtitle || ""),
    about_text: String(initial?.about_text || ""),
    seo_title: String(initial?.seo_title || ""),
    seo_description: String(initial?.seo_description || ""),
    published: Boolean(initial?.published),
    sections: (initial?.sections as Record<string, boolean>) || Object.fromEntries(SECTION_KEYS.map((k) => [k, true])),
  });

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function save() {
    start(async () => {
      await fetch("/api/microsite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="mb-2 text-sm text-[var(--muted)]">
          Tap a card to select, or use the eye icon to preview style and theme.
        </p>
        <div className="grid gap-3 md:grid-cols-3">
          {MICROSITE_TEMPLATE_THEMES.map((t) => (
            <div
              key={t.id}
              className={`relative rounded-xl border p-3 text-left ${
                form.template_id === t.id
                  ? "border-[var(--brand)] bg-[var(--brand-soft)]"
                  : "border-[var(--line)] bg-white"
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
                <p className="mt-1 text-sm text-[var(--muted)]">{t.blurb}</p>
              </button>
            </div>
          ))}
        </div>
      </div>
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
      <div className="grid gap-4 md:grid-cols-2">
        <label className="space-y-1 text-sm">
          <Label>Primary color</Label>
          <Input type="color" value={form.primary_color} onChange={(e) => set("primary_color", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm">
          <Label>Accent color</Label>
          <Input type="color" value={form.accent_color} onChange={(e) => set("accent_color", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm md:col-span-2">
          <Label>Hero title</Label>
          <Input value={form.hero_title} onChange={(e) => set("hero_title", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm md:col-span-2">
          <Label>Hero subtitle</Label>
          <Input value={form.hero_subtitle} onChange={(e) => set("hero_subtitle", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm md:col-span-2">
          <Label>About text</Label>
          <textarea
            className="min-h-24 w-full rounded-md border border-[var(--line)] px-3 py-2 text-sm"
            value={form.about_text}
            onChange={(e) => set("about_text", e.target.value)}
          />
        </label>
        <label className="space-y-1 text-sm">
          <Label>SEO title</Label>
          <Input value={form.seo_title} onChange={(e) => set("seo_title", e.target.value)} />
        </label>
        <label className="space-y-1 text-sm">
          <Label>SEO description</Label>
          <Input value={form.seo_description} onChange={(e) => set("seo_description", e.target.value)} />
        </label>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium">Sections</p>
        <div className="flex flex-wrap gap-2">
          {SECTION_KEYS.map((key) => (
            <label key={key} className="flex items-center gap-2 rounded-md border border-[var(--line)] px-3 py-1.5 text-sm">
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
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={form.published} onChange={(e) => set("published", e.target.checked)} />
        Published on /site/{slug}
      </label>
      <Button disabled={pending} onClick={save}>
        {pending ? "Saving…" : "Save microsite"}
      </Button>
    </div>
  );
}
