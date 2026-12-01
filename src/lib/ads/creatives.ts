import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { writeMetaAudit } from "@/lib/ads/audit";

const IMAGE_MIME = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const VIDEO_MIME = new Set(["video/mp4", "video/quicktime"]);

/** Meta Lead Ads / feed creative practical limits (documented dealer guidance). */
export const CREATIVE_LIMITS = {
  imageMaxBytes: 30 * 1024 * 1024,
  videoMaxBytes: 4 * 1024 * 1024 * 1024, // Meta allows large uploads; we cap locally at 4GB guidance
  primaryTextMax: 2200,
  headlineMax: 255,
  descriptionMax: 500,
  minImageWidth: 600,
  minImageHeight: 600,
  instagramFeedAspectMin: 0.8, // 4:5
  instagramFeedAspectMax: 1.91, // 1.91:1
};

export type CreativeInput = {
  name: string;
  format?: "image" | "video" | "carousel";
  primary_text?: string | null;
  headline?: string | null;
  description?: string | null;
  call_to_action?: string | null;
  destination_url?: string | null;
  lead_form_id?: string | null;
  facebook_page_id?: string | null;
  instagram_actor_id?: string | null;
  media_url?: string | null;
  media_storage_key?: string | null;
  media_mime?: string | null;
  media_bytes?: number | null;
  media_width?: number | null;
  media_height?: number | null;
  media_duration_sec?: number | null;
  demo?: boolean;
};

export function validateCreative(input: CreativeInput) {
  const errors: string[] = [];
  const warnings: string[] = [];
  const format = input.format || "image";

  if (!input.name?.trim()) errors.push("Creative name is required.");
  if ((input.primary_text || "").length > CREATIVE_LIMITS.primaryTextMax) {
    errors.push(`Primary text exceeds ${CREATIVE_LIMITS.primaryTextMax} characters.`);
  }
  if ((input.headline || "").length > CREATIVE_LIMITS.headlineMax) {
    errors.push(`Headline exceeds ${CREATIVE_LIMITS.headlineMax} characters.`);
  }
  if ((input.description || "").length > CREATIVE_LIMITS.descriptionMax) {
    errors.push(`Description exceeds ${CREATIVE_LIMITS.descriptionMax} characters.`);
  }

  if (input.destination_url) {
    try {
      const u = new URL(input.destination_url);
      if (u.protocol !== "https:" && u.protocol !== "http:") {
        errors.push("Destination URL must be http(s).");
      }
    } catch {
      errors.push("Destination URL is invalid.");
    }
  }

  if (!input.lead_form_id && !input.destination_url) {
    warnings.push("Provide a lead form id or destination URL before publishing.");
  }

  if (input.media_mime) {
    if (format === "image" && !IMAGE_MIME.has(input.media_mime)) {
      errors.push("Image creatives require JPEG, PNG, or WebP.");
    }
    if (format === "video" && !VIDEO_MIME.has(input.media_mime)) {
      errors.push("Video creatives require MP4 or MOV.");
    }
  }

  if (input.media_bytes != null) {
    if (format === "image" && input.media_bytes > CREATIVE_LIMITS.imageMaxBytes) {
      errors.push("Image exceeds 30MB limit.");
    }
    if (format === "video" && input.media_bytes > CREATIVE_LIMITS.videoMaxBytes) {
      errors.push("Video exceeds configured upload size limit.");
    }
  }

  if (input.media_width && input.media_height) {
    if (
      input.media_width < CREATIVE_LIMITS.minImageWidth ||
      input.media_height < CREATIVE_LIMITS.minImageHeight
    ) {
      warnings.push("Image is below 600×600 — Meta may reject or crop poorly.");
    }
    const aspect = input.media_width / input.media_height;
    if (
      input.instagram_actor_id &&
      (aspect < CREATIVE_LIMITS.instagramFeedAspectMin ||
        aspect > CREATIVE_LIMITS.instagramFeedAspectMax)
    ) {
      warnings.push(
        "Aspect ratio may be unsuitable for Instagram feed (prefer 4:5 to 1.91:1). Adjust before Instagram placements.",
      );
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}

export async function createCreative(accountId: string, input: CreativeInput) {
  await ensureSeeded();
  const v = validateCreative(input);
  if (!v.ok) return { ok: false as const, errors: v.errors, warnings: v.warnings };

  const demo = input.demo !== false;
  const row = await sqlOne(
    `insert into meta_ad_creatives (
       account_id, name, status, format, primary_text, headline, description,
       call_to_action, destination_url, lead_form_id, facebook_page_id, instagram_actor_id,
       media_url, media_storage_key, media_mime, media_bytes, media_width, media_height,
       media_duration_sec, preview_source, demo
     ) values (
       $1::uuid,$2,'draft',$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,
       'local',$19
     ) returning *`,
    [
      accountId,
      input.name.trim(),
      input.format || "image",
      input.primary_text || null,
      input.headline || null,
      input.description || null,
      input.call_to_action || "SIGN_UP",
      input.destination_url || null,
      input.lead_form_id || null,
      input.facebook_page_id || null,
      input.instagram_actor_id || null,
      input.media_url || null,
      input.media_storage_key || null,
      input.media_mime || null,
      input.media_bytes ?? null,
      input.media_width ?? null,
      input.media_height ?? null,
      input.media_duration_sec ?? null,
      demo,
    ],
  );

  await writeMetaAudit({
    accountId,
    action: "creative_created",
    entityType: "meta_ad_creative",
    entityId: (row as { id?: string } | null)?.id || null,
    detail: { demo, format: input.format || "image" },
  });

  return { ok: true as const, creative: row, warnings: v.warnings };
}

export async function listCreatives(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, name, status, format, primary_text, headline, description, call_to_action,
            destination_url, lead_form_id, facebook_page_id, instagram_actor_id,
            media_url, media_mime, media_bytes, media_width, media_height,
            preview_source, external_creative_id, demo, created_at, updated_at
     from meta_ad_creatives where account_id=$1 order by created_at desc`,
    [accountId],
  );
}

export async function getCreative(accountId: string, creativeId: string) {
  await ensureSeeded();
  return sqlOne(
    `select * from meta_ad_creatives where account_id=$1 and id=$2::uuid`,
    [accountId, creativeId],
  );
}

/**
 * Local structural preview only — not a Meta-generated preview.
 * Meta Ad Preview API can replace this when credentials + creative ids exist.
 */
export function buildLocalCreativePreview(creative: {
  primary_text?: string | null;
  headline?: string | null;
  description?: string | null;
  call_to_action?: string | null;
  media_url?: string | null;
  format?: string | null;
}) {
  const cta = creative.call_to_action || "Learn more";
  return {
    source: "local" as const,
    note: "Local layout preview — not generated by Meta. Use Meta preview after publish when available.",
    html: `<article style="font-family:system-ui;max-width:360px;border:1px solid #ddd;border-radius:8px;overflow:hidden">
  ${creative.media_url ? `<img src="${escapeAttr(creative.media_url)}" alt="" style="width:100%;display:block;aspect-ratio:1/1;object-fit:cover"/>` : `<div style="background:#f3f3f3;height:200px;display:flex;align-items:center;justify-content:center;color:#666">${creative.format || "image"}</div>`}
  <div style="padding:12px">
    <p style="margin:0 0 8px;font-size:14px">${escapeHtml(creative.primary_text || "")}</p>
    <strong style="display:block;font-size:15px">${escapeHtml(creative.headline || "")}</strong>
    <p style="margin:4px 0 12px;font-size:12px;color:#555">${escapeHtml(creative.description || "")}</p>
    <span style="display:inline-block;padding:8px 12px;background:#1877f2;color:#fff;border-radius:6px;font-size:13px">${escapeHtml(cta)}</span>
  </div>
</article>`,
  };
}

function escapeHtml(s: string) {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(s: string) {
  return escapeHtml(s).replace(/'/g, "&#39;");
}

export async function attachLocalPreview(accountId: string, creativeId: string) {
  const creative = await getCreative(accountId, creativeId);
  if (!creative) return { ok: false as const, error: "not_found" };
  const preview = buildLocalCreativePreview(creative as never);
  await sql(
    `update meta_ad_creatives set preview_html=$3, preview_source='local', updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [accountId, creativeId, preview.html],
  );
  return { ok: true as const, preview };
}
