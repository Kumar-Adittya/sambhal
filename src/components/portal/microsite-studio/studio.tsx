"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  LayoutGrid,
  LayoutTemplate,
  Monitor,
  Palette,
  Phone,
  Rows3,
  Smartphone,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { fraunces } from "@/components/microsite/fonts";
import { buildSiteCtx } from "@/components/microsite/site/site-context";
import { MicrositeHome } from "@/components/microsite/site/themes";
import {
  SECTION_KEYS,
  brandVars,
  resolvedFont,
  sectionBlocker,
  summarizeInventory,
  type SectionGroup,
  type SectionKey,
  type SiteConfig,
  type ThemeId,
} from "@/components/microsite/site-model";
import { useUploader } from "./fields";
import { BrandPanel, ContactPanel, ContentPanel, ImagesPanel, InventoryPanel, SectionsPanel, ThemePanel, type PanelProps } from "./panels";
import { PreviewFrame, type PreviewHandle } from "./preview-frame";
import { draftDealer, initialForm, toPayload, visibilityFor, type StudioData, type StudioForm } from "./state";

const GROUPS: { id: SectionGroup; label: string; icon: typeof Palette }[] = [
  { id: "theme", label: "Theme", icon: LayoutTemplate },
  { id: "brand", label: "Brand", icon: Palette },
  { id: "images", label: "Images", icon: ImageIcon },
  { id: "content", label: "Content", icon: FileText },
  { id: "inventory", label: "Inventory", icon: LayoutGrid },
  { id: "contact", label: "Contact and SEO", icon: Phone },
  { id: "sections", label: "Page sections", icon: Rows3 },
];

export function MicrositeStudio({ initial, data }: { initial: Record<string, unknown>; data: StudioData }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [saved, setSaved] = useState<StudioForm>(() => initialForm(initial));
  const [form, setForm] = useState<StudioForm>(saved);
  const [group, setGroup] = useState<SectionGroup>("theme");
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [mobileView, setMobileView] = useState<"edit" | "preview">("edit");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const preview = useRef<PreviewHandle>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // Sites saved before this builder only had on/off switches: until the first save, switching theme
  // also adopts that theme's default sections.
  const configured = useRef(Boolean(initial.sections && typeof (initial.sections as Record<string, unknown>).__site === "object"));
  const uploader = useUploader(setError);

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(saved), [form, saved]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const set: PanelProps["set"] = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setConfig = (patch: Partial<SiteConfig>) => setForm((f) => ({ ...f, config: { ...f.config, ...patch } }));
  const onTheme = (id: ThemeId) =>
    setForm((f) => ({
      ...f,
      template_id: id,
      visibility: configured.current ? f.visibility : visibilityFor((initial.sections as Record<string, unknown>) || null, id),
    }));

  const dealer = useMemo(() => draftDealer(form, data), [form, data]);
  const ctx = useMemo(() => buildSiteCtx(dealer, data.listings, data.projects), [dealer, data]);
  const inv = useMemo(() => summarizeInventory(data.listings, data.projects, form.config.locality_notes), [data, form.config.locality_notes]);
  const blockers = useMemo(() => {
    const whyItems = form.why_items.filter((i) => i.title.trim()).length;
    return Object.fromEntries(SECTION_KEYS.map((k) => [k, sectionBlocker(k, dealer, form.config, inv, whyItems)])) as Record<SectionKey, string | null>;
  }, [dealer, form.config, form.why_items, inv]);

  function save(publish?: boolean) {
    setError(null);
    setNotice(null);
    const next = publish === undefined ? form : { ...form, published: publish };
    start(async () => {
      const res = await fetch("/api/microsite", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(toPayload(next, publish)),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof body.error === "string" ? body.error : "Could not save. Please try again.");
        return;
      }
      configured.current = true;
      setForm(next);
      setSaved(next);
      setNotice(next.published ? (saved.published ? "Changes are live." : "Your website is live.") : "Draft saved.");
      router.refresh();
    });
  }

  const goTo = (g: SectionGroup) => {
    setGroup(g);
    panelRef.current?.scrollTo({ top: 0 });
  };

  const liveUrl = `/site/${data.slug}`;
  const statusTone = saved.published ? "success" : "warning";
  const font = resolvedFont(form.config, form.template_id);

  const panelProps: PanelProps = {
    form,
    set,
    setConfig,
    onTheme,
    data,
    inv,
    uploader,
    goTo,
    showInPreview: (id) => {
      setMobileView("preview");
      preview.current?.scrollTo(id);
    },
    blockers,
  };

  return (
    <div className={cn(fraunces.variable, "-mx-4 -my-6 flex h-[calc(100dvh-3.5rem)] flex-col md:-mx-6")}>
      {/* Top bar: what this is, its state, and the actions. */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background px-4 py-3 md:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight">Website</h1>
          <Badge tone={statusTone}>{saved.published ? "Live" : "Draft"}</Badge>
          {dirty ? (
            <span className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground" role="status">
              <span className="h-2 w-2 rounded-full bg-warning" aria-hidden />
              Unsaved changes
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(`${window.location.origin}${liveUrl}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
            className="hidden min-w-0 items-center gap-1.5 rounded-md px-2 py-1 font-mono text-xs text-muted-foreground hover:bg-accent sm:inline-flex"
            title="Copy website link"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="truncate">{liveUrl}</span>
          </button>
        </div>
        <div className="flex items-center gap-2">
          <div role="radiogroup" aria-label="Preview size" className="hidden rounded-md border border-border bg-muted p-0.5 lg:inline-flex">
            {(["desktop", "mobile"] as const).map((d) => (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={device === d}
                onClick={() => setDevice(d)}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-[5px] px-2.5 text-[13px] font-medium",
                  device === d ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {d === "desktop" ? <Monitor className="h-4 w-4" aria-hidden /> : <Smartphone className="h-4 w-4" aria-hidden />}
                {d === "desktop" ? "Desktop" : "Mobile"}
              </button>
            ))}
          </div>
          {saved.published ? (
            <Button asChild size="sm" variant="outline">
              <a href={liveUrl} target="_blank" rel="noreferrer">
                <ExternalLink /> View live
              </a>
            </Button>
          ) : null}
          {saved.published ? (
            <Button size="sm" onClick={() => save()} disabled={pending || uploader.uploading || !dirty}>
              {pending ? "Publishing…" : form.published ? "Publish changes" : "Save and take offline"}
            </Button>
          ) : (
            <>
              <Button size="sm" variant="outline" onClick={() => save(false)} disabled={pending || uploader.uploading || !dirty}>
                Save draft
              </Button>
              <Button size="sm" onClick={() => save(true)} disabled={pending || uploader.uploading}>
                {pending ? "Publishing…" : "Publish website"}
              </Button>
            </>
          )}
        </div>
      </div>
      {error || notice ? (
        <div className={cn("border-b border-border px-4 py-2 text-[13px] md:px-6", error ? "bg-destructive-soft text-destructive" : "bg-success-soft text-success")} role="status" aria-live="polite">
          {error || notice}
        </div>
      ) : null}

      {/* Small screens: switch between editing and the preview. */}
      <div className="flex border-b border-border lg:hidden">
        {(["edit", "preview"] as const).map((v) => (
          <button
            key={v}
            type="button"
            onClick={() => setMobileView(v)}
            className={cn("h-10 flex-1 text-sm font-medium", mobileView === v ? "border-b-2 border-primary text-foreground" : "text-muted-foreground")}
          >
            {v === "edit" ? "Edit" : "Preview"}
          </button>
        ))}
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Group rail */}
        <nav aria-label="Website settings" className={cn("w-[84px] shrink-0 border-r border-border bg-background py-2", mobileView === "preview" && "hidden lg:block")}>
          {GROUPS.map((g) => {
            const on = g.id === group;
            const warn = g.id === "sections" && SECTION_KEYS.some((k) => form.visibility[k] && blockers[k]);
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => goTo(g.id)}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "relative mx-auto flex w-[72px] flex-col items-center gap-1 rounded-md px-1 py-2 text-center text-[11px] font-medium leading-tight focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <g.icon className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden />
                {g.label}
                {warn ? <span className="absolute right-3 top-1.5 h-1.5 w-1.5 rounded-full bg-warning" aria-label="Needs attention" /> : null}
              </button>
            );
          })}
        </nav>

        {/* Controls */}
        <div
          ref={panelRef}
          className={cn("min-w-0 flex-1 overflow-y-auto bg-card lg:w-[400px] lg:flex-none lg:border-r lg:border-border xl:w-[440px]", mobileView === "preview" && "hidden lg:block")}
        >
          <div className="border-b border-border px-5 py-4">
            <h2 className="text-base font-semibold">{GROUPS.find((g) => g.id === group)?.label}</h2>
          </div>
          {group === "theme" ? <ThemePanel {...panelProps} /> : null}
          {group === "brand" ? <BrandPanel {...panelProps} /> : null}
          {group === "images" ? <ImagesPanel {...panelProps} /> : null}
          {group === "content" ? <ContentPanel {...panelProps} /> : null}
          {group === "inventory" ? <InventoryPanel {...panelProps} /> : null}
          {group === "contact" ? <ContactPanel {...panelProps} /> : null}
          {group === "sections" ? <SectionsPanel {...panelProps} /> : null}
        </div>

        {/* Live preview */}
        <div className={cn("relative min-w-0 flex-1 bg-muted", mobileView === "edit" && "hidden lg:block")}>
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 px-4 py-1.5 text-xs text-muted-foreground">
            <span>Preview{dirty ? " of unsaved changes" : ""}. Links and forms are inactive here.</span>
          </div>
          <div className={cn("absolute inset-0 top-7", device === "desktop" && "lg:inset-x-3 lg:bottom-3 lg:overflow-hidden lg:rounded-md lg:border lg:border-border")}>
            <PreviewFrame device={device} handle={preview}>
              <div
                className={cn("microsite ms-site min-h-screen", fraunces.variable, `ms-theme-${form.template_id}`, `ms-font-${font}`)}
                style={brandVars(form.primary_color, form.accent_color) as React.CSSProperties}
              >
                <MicrositeHome ctx={ctx} />
              </div>
            </PreviewFrame>
          </div>
        </div>
      </div>
    </div>
  );
}
