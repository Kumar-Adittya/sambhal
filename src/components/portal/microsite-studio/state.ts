import type { Listing, PublicDealer } from "@/lib/types";
import {
  DEFAULT_WHY_HEADING,
  parseWhyChooseUs,
  serializeWhyChooseUs,
  type WhyBenefit,
} from "@/lib/microsite/why-choose-us";
import {
  SECTION_KEYS,
  cleanSiteConfig,
  isSectionOn,
  readSiteConfig,
  themeOf,
  type ProjectInput,
  type SectionKey,
  type SiteConfig,
  type ThemeId,
} from "@/components/microsite/site-model";

export type Testimonial = { name: string; text: string; city?: string };

export type StudioForm = {
  template_id: ThemeId;
  primary_color: string;
  accent_color: string;
  logo_url: string;
  favicon_url: string;
  banner_images: string[];
  hero_title: string;
  hero_subtitle: string;
  about_text: string;
  why_heading: string;
  why_intro: string;
  why_items: WhyBenefit[];
  testimonials: Testimonial[];
  contact_phone: string;
  contact_whatsapp: string;
  contact_email: string;
  seo_title: string;
  seo_description: string;
  published: boolean;
  visibility: Record<SectionKey, boolean>;
  config: SiteConfig;
};

/** Profile fields the site reads but the builder does not edit (they live in Settings). */
export type StudioProfile = {
  business_name: string;
  owner_name: string;
  mobile: string;
  whatsapp_number: string | null;
  email: string | null;
  business_address: string | null;
  city: string | null;
  logo_url: string | null;
  profile_photo_url: string | null;
  maps_url: string | null;
  description: string | null;
};

export type StudioData = {
  accountId: string;
  slug: string;
  profile: StudioProfile;
  listings: Listing[];
  projects: ProjectInput[];
  hidden: { inactive: number; closed: number; total: number };
  teamNames: { name: string; role: string }[];
};

const s = (v: unknown) => (typeof v === "string" ? v : "");

export function visibilityFor(sections: Record<string, unknown> | null, theme: ThemeId) {
  return Object.fromEntries(SECTION_KEYS.map((k) => [k, isSectionOn(sections, k, theme)])) as Record<SectionKey, boolean>;
}

export function initialForm(initial: Record<string, unknown>): StudioForm {
  const theme = themeOf(s(initial.template_id)).id;
  const sections = (initial.sections as Record<string, unknown>) || null;
  const why = parseWhyChooseUs(Array.isArray(initial.why_choose_us) ? (initial.why_choose_us as string[]) : []);
  return {
    template_id: theme,
    primary_color: s(initial.primary_color) || "#1F3A5F",
    accent_color: s(initial.accent_color) || "#B8893E",
    logo_url: s(initial.logo_url),
    favicon_url: s(initial.favicon_url),
    banner_images: Array.isArray(initial.banner_images) ? (initial.banner_images as string[]).filter(Boolean) : [],
    hero_title: s(initial.hero_title),
    hero_subtitle: s(initial.hero_subtitle),
    about_text: s(initial.about_text),
    why_heading: why.heading || DEFAULT_WHY_HEADING,
    why_intro: why.intro,
    why_items: why.items,
    testimonials: Array.isArray(initial.testimonials) ? (initial.testimonials as Testimonial[]) : [],
    contact_phone: s(initial.contact_phone),
    contact_whatsapp: s(initial.contact_whatsapp),
    contact_email: s(initial.contact_email),
    seo_title: s(initial.seo_title),
    seo_description: s(initial.seo_description),
    published: Boolean(initial.published),
    visibility: visibilityFor(sections, theme),
    config: readSiteConfig(sections),
  };
}

export function cleanTestimonials(list: Testimonial[]) {
  return list
    .map((t) => ({ name: t.name.trim(), text: t.text.trim(), city: (t.city || "").trim() || undefined }))
    .filter((t) => t.name && t.text);
}

/** The exact body the existing PATCH /api/microsite accepts (no new fields at the top level). */
export function toPayload(form: StudioForm, publish?: boolean) {
  const banners = form.banner_images.map((u) => u.trim()).filter(Boolean);
  return {
    template_id: form.template_id,
    primary_color: form.primary_color,
    accent_color: form.accent_color,
    logo_url: form.logo_url.trim(),
    clear_logo: !form.logo_url.trim(),
    favicon_url: form.favicon_url.trim(),
    banner_images: banners,
    hero_title: form.hero_title,
    hero_subtitle: form.hero_subtitle,
    about_text: form.about_text,
    why_choose_us: serializeWhyChooseUs({ heading: form.why_heading, intro: form.why_intro, items: form.why_items }),
    testimonials: cleanTestimonials(form.testimonials),
    contact_phone: form.contact_phone,
    contact_whatsapp: form.contact_whatsapp,
    contact_email: form.contact_email,
    seo_title: form.seo_title,
    seo_description: form.seo_description,
    published: publish ?? form.published,
    sections: { ...form.visibility, __site: cleanSiteConfig(form.config) },
  };
}

/** The draft as the public site would see it, for the live preview. */
export function draftDealer(form: StudioForm, data: StudioData): PublicDealer {
  const p = data.profile;
  return {
    account_id: data.accountId,
    slug: data.slug,
    business_name: p.business_name,
    owner_name: p.owner_name,
    mobile: p.mobile,
    whatsapp_number: p.whatsapp_number,
    email: p.email,
    business_address: p.business_address,
    city: p.city,
    logo_url: form.logo_url.trim() || p.logo_url,
    profile_photo_url: p.profile_photo_url,
    maps_url: p.maps_url,
    description: p.description,
    template_id: form.template_id,
    primary_color: form.primary_color,
    accent_color: form.accent_color,
    banner_images: form.banner_images.filter((u) => u.trim()),
    favicon_url: form.favicon_url,
    contact_phone: form.contact_phone,
    contact_email: form.contact_email,
    contact_whatsapp: form.contact_whatsapp,
    website_path: data.slug,
    sections: { ...form.visibility, __site: cleanSiteConfig(form.config) } as unknown as Record<string, boolean>,
    hero_title: form.hero_title,
    hero_subtitle: form.hero_subtitle,
    about_text: form.about_text,
    why_choose_us: serializeWhyChooseUs({ heading: form.why_heading, intro: form.why_intro, items: form.why_items }),
    testimonials: cleanTestimonials(form.testimonials),
    seo_title: form.seo_title,
    seo_description: form.seo_description,
    published: form.published,
  };
}
