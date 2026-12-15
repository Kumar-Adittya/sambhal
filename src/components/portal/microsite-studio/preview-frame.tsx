"use client";

import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from "react";
import { createPortal } from "react-dom";

export type PreviewHandle = { scrollTo: (id: string) => void };

const WIDTH = { desktop: 1280, mobile: 390 } as const;

/**
 * Renders its children inside a same-origin iframe so the public site's real breakpoints apply
 * (a 390px iframe shows the true mobile layout). The page's stylesheets are mirrored in, links and
 * forms are inert, and in-page anchors scroll the preview instead of navigating.
 */
export function PreviewFrame({
  device,
  children,
  handle,
}: {
  device: "desktop" | "mobile";
  children: React.ReactNode;
  handle?: Ref<PreviewHandle>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [mount, setMount] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useImperativeHandle(handle, () => ({
    scrollTo(id: string) {
      const doc = frame.current?.contentDocument;
      const el = doc?.getElementById(id);
      if (el && doc) doc.defaultView?.scrollTo({ top: el.getBoundingClientRect().top + doc.defaultView.scrollY - 8, behavior: "smooth" });
    },
  }));

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const iframe = frame.current;
    const doc = iframe?.contentDocument;
    if (!iframe || !doc) return;
    doc.open();
    doc.write('<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"></head><body></body></html>');
    doc.close();

    const syncStyles = () => {
      doc.head.querySelectorAll("[data-mirrored]").forEach((n) => n.remove());
      document.querySelectorAll('link[rel="stylesheet"], style').forEach((n) => {
        const copy = n.cloneNode(true) as HTMLElement;
        copy.setAttribute("data-mirrored", "");
        doc.head.appendChild(copy);
      });
    };
    syncStyles();
    const mo = new MutationObserver(syncStyles);
    mo.observe(document.head, { childList: true });
    // Fonts (Geist variable classes) without the portal's dark mode.
    doc.documentElement.className = document.documentElement.className.replace(/\bdark\b/g, "").trim();
    doc.body.className = document.body.className;
    doc.body.style.margin = "0";

    const onClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      // Tabs, menus and FAQ toggles work; anything that would navigate, track or open a form does not.
      if (target.closest('[role="tab"], summary')) return;
      const a = target.closest("a");
      const button = target.closest("button");
      if (!a && !button) return;
      e.preventDefault();
      e.stopPropagation();
      const href = a?.getAttribute("href") || "";
      const hash = href.includes("#") ? href.slice(href.indexOf("#") + 1) : "";
      if (hash) {
        const el = doc.getElementById(hash);
        if (el) doc.defaultView?.scrollTo({ top: el.getBoundingClientRect().top + (doc.defaultView?.scrollY || 0), behavior: "smooth" });
      }
    };
    const onSubmit = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
    };
    doc.addEventListener("click", onClick, true);
    doc.addEventListener("submit", onSubmit, true);
    setMount(doc.body);
    return () => {
      mo.disconnect();
      doc.removeEventListener("click", onClick, true);
      doc.removeEventListener("submit", onSubmit, true);
    };
  }, []);

  const width = WIDTH[device];
  const pad = device === "mobile" ? 24 : 0;
  const scale = size.w ? Math.min(1, (size.w - pad * 2) / width) : 1;
  const height = device === "mobile" ? Math.min(844, (size.h - pad * 2) / scale) : size.h / scale;

  return (
    <div ref={box} className="relative h-full w-full overflow-hidden">
      <div
        className={device === "mobile" ? "absolute left-1/2 top-6 overflow-hidden rounded-[28px] border-[6px] border-foreground bg-card shadow-overlay" : "absolute left-0 top-0"}
        style={{
          width: width * scale + (device === "mobile" ? 12 : 0),
          height: height * scale + (device === "mobile" ? 12 : 0),
          transform: device === "mobile" ? "translateX(-50%)" : undefined,
        }}
      >
        <iframe
          ref={frame}
          title={`Website preview, ${device}`}
          style={{ width, height, transform: `scale(${scale})`, transformOrigin: "0 0", border: 0, display: "block" }}
        />
      </div>
      {mount ? createPortal(children, mount) : null}
    </div>
  );
}
