"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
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
  const sections = (initial.sections || {}) as Record<string, boolean>;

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
              template_id: fd.get("template_id") as TemplateId,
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
      <div>
        <Label htmlFor="template_id">Template</Label>
        <select
          id="template_id"
          name="template_id"
          defaultValue={initial.template_id}
          className="mt-1 flex h-10 w-full rounded-md border border-[var(--line)] px-3 text-sm"
        >
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <p className="mt-1 text-xs text-[var(--muted)]">
          Switching template only updates presentation — inventory stays intact.
        </p>
      </div>
      <div className="flex items-end">
        <a
          href={previewPath}
          target="_blank"
          rel="noreferrer"
          className="text-sm text-[var(--brand)] underline"
        >
          Open preview →
        </a>
      </div>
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
          className="mt-1 w-full rounded-md border border-[var(--line)] px-3 py-2 text-sm"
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
        {msg ? <p className="text-sm text-[var(--brand)]">{msg}</p> : null}
      </div>
    </form>
  );
}
