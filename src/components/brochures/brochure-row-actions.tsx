"use client";

import Link from "next/link";
import { useState } from "react";
import { Check, Copy, ExternalLink, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";

export function BrochureRowActions({ id, path, title }: { id: string; path: string; title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        type="button"
        size="sm"
        variant="ghost"
        className="h-8"
        onClick={() => {
          void navigator.clipboard?.writeText(`${window.location.origin}${path}`).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          });
        }}
        aria-label={`Copy link for ${title}`}
      >
        {copied ? <Check /> : <Copy />}
        <span className="hidden sm:inline">{copied ? "Copied" : "Copy link"}</span>
      </Button>
      <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0">
        <Link href={`/portal/brochures/${id}`} aria-label={`Edit ${title}`} title="Edit">
          <Pencil />
        </Link>
      </Button>
      <Button asChild size="sm" variant="ghost" className="h-8 w-8 p-0">
        <a href={path} target="_blank" rel="noopener noreferrer" aria-label={`Open ${title}`} title="Open">
          <ExternalLink />
        </a>
      </Button>
    </div>
  );
}
