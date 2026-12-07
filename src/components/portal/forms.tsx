"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { Button } from "@/components/ui/button";

type JsonBody = Record<string, unknown>;

export function ApiForm({
  action,
  method = "POST",
  body,
  onSuccess,
  successHref,
  children,
  submitLabel = "Save",
  className,
}: {
  action: string;
  method?: "POST" | "PATCH" | "DELETE";
  body?: () => JsonBody | FormData;
  onSuccess?: (data: unknown) => void;
  successHref?: string;
  children: ReactNode;
  submitLabel?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const form = e.currentTarget;
      let payload: BodyInit;
      let headers: HeadersInit | undefined;
      if (body) {
        const built = body();
        if (built instanceof FormData) {
          payload = built;
        } else {
          payload = JSON.stringify(built);
          headers = { "Content-Type": "application/json" };
        }
      } else {
        const fd = new FormData(form);
        const obj: JsonBody = {};
        fd.forEach((value, key) => {
          if (key.endsWith("[]")) {
            const k = key.slice(0, -2);
            const arr = (obj[k] as string[]) || [];
            arr.push(String(value));
            obj[k] = arr;
          } else if (form.querySelector(`[name="${key}"]`)?.getAttribute("type") === "checkbox") {
            obj[key] = true;
          } else if (value !== "") {
            obj[key] = value;
          }
        });
        // Unchecked checkboxes
        form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach((el) => {
          if (!el.name) return;
          if (!(el.name in obj)) obj[el.name] = false;
        });
        payload = JSON.stringify(obj);
        headers = { "Content-Type": "application/json" };
      }

      const res = await fetch(action, { method, headers, body: payload });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Request failed");
        return;
      }
      onSuccess?.(data);
      if (successHref) router.push(successHref);
      else router.refresh();
    } catch {
      setError("Network error");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className={className}>
      {children}
      {error && <p className="mt-2 text-sm text-destructive">{error}</p>}
      <div className="mt-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function StatusAction({
  action,
  method = "PATCH",
  body,
  label,
  variant = "secondary",
  icon,
  confirmMessage,
}: {
  action: string;
  method?: "POST" | "PATCH" | "DELETE";
  body: JsonBody;
  label: string;
  variant?: "default" | "secondary" | "outline" | "ghost" | "danger";
  icon?: ReactNode;
  confirmMessage?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function run() {
    if (confirmMessage && !window.confirm(confirmMessage)) return;
    setPending(true);
    try {
      await fetch(action, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      router.refresh();
    } finally {
      setPending(false);
    }
  }

  if (icon) {
    return (
      <Button
        type="button"
        size="icon"
        variant={variant}
        disabled={pending}
        onClick={run}
        title={label}
        aria-label={label}
        className="h-7 w-7"
      >
        {pending ? "…" : icon}
      </Button>
    );
  }

  return (
    <Button type="button" size="sm" variant={variant} disabled={pending} onClick={run}>
      {pending ? "…" : label}
    </Button>
  );
}
