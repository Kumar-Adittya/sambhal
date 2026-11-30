"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  MICROSITE_TEMPLATE_THEMES,
  MicrositeTemplateMiniPreview,
  MicrositeTemplatePreviewButton,
  MicrositeTemplatePreviewModal,
} from "@/components/portal/microsite-template-preview";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { MicrositeSettings, TemplateId } from "@/lib/types";

const SECTION_KEYS = [
  "hero",
  "listings",
  "about",
  "why_us",
  "testimonials",
  "contact",
  "cta",
] as const;

export function MicrositeBuilder({
  initial,
  templates,
  previewPath,
}: {
  initial: MicrositeSettings;
  templates: { id: string; name: string; description: string }[];
  previewPath: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [templateId, setTemplateId] = useState<TemplateId>(initial.template_id);
  const [previewTemplateId, setPreviewTemplateId] = useState<string | null>(null);
  const sections = (initial.sections || {}) as Record<string, boolean>;
  const catalog =
    templates.length > 0
      ? templates
      : MICROSITE_TEMPLATE_THEMES.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.blurb,
        }));

  return (
    <form
      className="grid gap-4 md:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        setMsg(null);
        const fd = new FormData(e.currentTarget);
        const nextSections: Record<string, boolean> = {};
        for (const key of SECTION_KEYS) {
          nextSections[key] = fd.get(`section_${key}`) === "on";
        }
        start(async () => {
          const res = await fetch("/api/microsite", {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              template_id: templateId,
              primary_color: fd.get("primary_color"),
              accent_color: fd.get("accent_color"),
              hero_title: fd.get("hero_title"),
              hero_subtitle: fd.get("hero_subtitle"),
              about_text: fd.get("about_text"),
              contact_phone: fd.get("contact_phone"),
              contact_whatsapp: fd.get("contact_whatsapp"),
              contact_email: fd.get("contact_email"),
              seo_title: fd.get("seo_title"),
              seo_description: fd.get("seo_description"),
              published: fd.get("published") === "on",
              sections: nextSections,
            }),
          });
          if (!res.ok) {
            setMsg("Save failed");
            return;
          }
          setMsg("Microsite saved. Template switch never deletes listings.");
          router.refresh();
        });
      }}
    >
      <div className="md:col-span-2">
        <Label>Template</Label>
        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
          Use the eye icon to preview style and theme. Switching template only updates
          presentation — inventory stays intact.
        </p>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {catalog.map((t) => (
            <div
              key={t.id}
              className={`relative rounded-xl border p-3 text-left ${
                templateId === t.id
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
                onClick={() => setTemplateId(t.id as TemplateId)}
                className="w-full pr-10 text-left"
              >
                <MicrositeTemplateMiniPreview templateId={t.id} />
                <p className="mt-3 font-semibold">{t.name}</p>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">{t.description}</p>
              </button>
            </div>
          ))}
        </div>
        <input type="hidden" name="template_id" value={templateId} />
        <a
          href={previewPath}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-block text-sm text-[var(--primary)] underline"
        >
          Open live microsite preview →
        </a>
      </div>
      {previewTemplateId && (
        <MicrositeTemplatePreviewModal
          templateId={previewTemplateId}
          onClose={() => setPreviewTemplateId(null)}
          onUse={() => {
            setTemplateId(previewTemplateId as TemplateId);
            setPreviewTemplateId(null);
          }}
        />
      )}
      <div>
        <Label htmlFor="primary_color">Primary color</Label>
        <Input id="primary_color" name="primary_color" defaultValue={initial.primary_color || "#0F3D2E"} />
      </div>
      <div>
        <Label htmlFor="accent_color">Accent color</Label>
        <Input id="accent_color" name="accent_color" defaultValue={initial.accent_color || "#C45C26"} />
      </div>
      <div className="md:col-span-2">
        <Label htmlFor="hero_title">Hero title</Label>
        <Input id="hero_title" name="hero_title" defaultValue={initial.hero_title || ""} />
      </div>
      <div className="md:col-span-2">
        <Label htmlFor="hero_subtitle">Hero subtitle</Label>
        <Input id="hero_subtitle" name="hero_subtitle" defaultValue={initial.hero_subtitle || ""} />
      </div>
      <div className="md:col-span-2">
        <Label htmlFor="about_text">About</Label>
        <textarea
          id="about_text"
          name="about_text"
          rows={3}
          defaultValue={initial.about_text || ""}
          className="mt-1 w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm"
        />
      </div>
      <div>
        <Label htmlFor="contact_phone">Phone</Label>
        <Input id="contact_phone" name="contact_phone" defaultValue={initial.contact_phone || ""} />
      </div>
      <div>
        <Label htmlFor="contact_whatsapp">WhatsApp</Label>
        <Input id="contact_whatsapp" name="contact_whatsapp" defaultValue={initial.contact_whatsapp || ""} />
      </div>
      <div>
        <Label htmlFor="contact_email">Email</Label>
        <Input id="contact_email" name="contact_email" defaultValue={initial.contact_email || ""} />
      </div>
      <div>
        <Label htmlFor="seo_title">SEO title</Label>
        <Input id="seo_title" name="seo_title" defaultValue={initial.seo_title || ""} />
      </div>
      <div className="md:col-span-2">
        <Label htmlFor="seo_description">SEO description</Label>
        <Input id="seo_description" name="seo_description" defaultValue={initial.seo_description || ""} />
      </div>

      <div className="md:col-span-2">
        <p className="mb-2 text-sm font-medium">Sections</p>
        <div className="flex flex-wrap gap-3">
          {SECTION_KEYS.map((key) => (
            <label key={key} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name={`section_${key}`}
                defaultChecked={sections[key] !== false}
              />
              {key.replaceAll("_", " ")}
            </label>
          ))}
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" name="published" defaultChecked={initial.published} />
        Publish microsite
      </label>

      <div className="md:col-span-2 flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save microsite"}
        </Button>
        {msg ? <p className="text-sm text-[var(--primary)]">{msg}</p> : null}
      </div>
    </form>
  );
}
