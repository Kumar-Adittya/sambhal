export type AccountStatus = "onboarding" | "active" | "suspended" | "demo";
export type LeadStatus =
  | "new"
  | "contacted"
  | "interested"
  | "site_visit_scheduled"
  | "follow_up_required"
  | "converted"
  | "lost"
  // legacy (readable only)
  | "qualified"
  | "site_visit_completed"
  | "negotiation"
  | "quotation_sent"
  | "not_interested"
  | "opted_out";

/** @deprecated Phase 8 — scoring removed from V1 */
export type ScoreLabel = "hot" | "warm" | "cold";
export type TemplateId = "luxury" | "marketplace" | "professional";

export interface Account {
  id: string;
  slug: string;
  product_name: string;
  status: AccountStatus;
  owner_email: string | null;
  is_demo: boolean;
  subscription_plan?: string | null;
  subscription_status?: string | null;
}

export interface DealerProfile {
  account_id: string;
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
  onboarding_step: number;
  onboarding_completed: boolean;
}

export interface Listing {
  id: string;
  account_id: string;
  property_code: string;
  title: string;
  property_type: string;
  listing_type: string;
  category: string;
  city: string;
  locality: string;
  address: string | null;
  price: number;
  negotiable: boolean;
  bhk: number | null;
  bathrooms: number | null;
  area: number | null;
  area_unit: string | null;
  carpet_area: number | null;
  builtup_area: number | null;
  furnishing: string | null;
  floor_no: string | null;
  total_floors: number | null;
  amenities: string[] | null;
  description: string | null;
  images: string[] | null;
  video_url: string | null;
  availability: string;
  featured: boolean;
  source: string;
  active: boolean;
  brand_id?: string | null;
  project_id?: string | null;
  state?: string | null;
  pincode?: string | null;
}

export interface Lead {
  id: string;
  account_id: string;
  name: string;
  mobile: string;
  whatsapp_number: string | null;
  email: string | null;
  interested_type: string | null;
  preferred_location: string | null;
  budget_min: number | null;
  budget_max: number | null;
  intent: string | null;
  message: string | null;
  listing_id: string | null;
  source: string;
  status: LeadStatus;
  priority: string;
  /** @deprecated historical only */
  score?: number;
  /** @deprecated historical only */
  score_label?: ScoreLabel;
  /** @deprecated historical only */
  score_explanation?: string | null;
  follow_up_at: string | null;
  consent: boolean;
  whatsapp_consent?: boolean;
  brand_id?: string | null;
  project_id?: string | null;
  source_channel?: string | null;
  source_detail?: string | null;
  duplicate_of?: string | null;
  lost_at?: string | null;
  archived_at?: string | null;
  archive_reason?: string | null;
  merged_into_id?: string | null;
  external_lead_id?: string | null;
  portal_listing_id?: string | null;
  assigned_to_user_id?: string | null;
  created_at: string;
  listing_title?: string | null;
  property_code?: string | null;
  assignee_name?: string | null;
}

export interface MicrositeSettings {
  account_id: string;
  template_id: TemplateId;
  logo_url: string | null;
  primary_color: string | null;
  accent_color: string | null;
  banner_images: string[] | null;
  favicon_url?: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  contact_whatsapp: string | null;
  website_path: string | null;
  sections: Record<string, boolean> | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  about_text: string | null;
  why_choose_us: string[] | null;
  testimonials: { name: string; text: string; city?: string }[] | null;
  seo_title: string | null;
  seo_description: string | null;
  published: boolean;
}

/** Joined public microsite dealer payload */
export interface PublicDealer {
  account_id: string;
  slug: string;
  is_demo?: boolean;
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
  template_id: TemplateId;
  primary_color: string | null;
  accent_color: string | null;
  banner_images: string[] | null;
  favicon_url?: string | null;
  contact_phone: string | null;
  contact_email: string | null;
  contact_whatsapp: string | null;
  website_path: string | null;
  sections: Record<string, boolean> | null;
  hero_title: string | null;
  hero_subtitle: string | null;
  about_text: string | null;
  why_choose_us: string[] | null;
  testimonials: { name: string; text: string; city?: string }[] | null;
  seo_title: string | null;
  seo_description: string | null;
  published: boolean;
}

export interface PropertyComparison {
  id: string;
  account_id: string;
  share_token: string;
  listing_ids: string[];
  created_at: string;
}

export interface Brochure {
  id: string;
  account_id: string;
  listing_id: string;
  public_token: string;
  pdf_url: string | null;
  download_count: number;
  generated_at: string;
  /** Brochure-only details and per-brochure overrides of property values (migration 041). */
  details?: Record<string, unknown> | null;
  updated_at?: string | null;
}

export interface Quotation {
  id: string;
  account_id: string;
  lead_id: string | null;
  listing_id: string | null;
  template_id: string;
  quotation_number: string;
  property_price: number;
  negotiated_price: number;
  token_amount?: number;
  booking_amount?: number;
  brokerage: number;
  registration_charges: number;
  stamp_duty?: number;
  maintenance: number;
  parking_charges?: number;
  legal_charges?: number;
  additional_charges: number;
  discount: number;
  taxes: number;
  total: number;
  payment_terms?: string | null;
  special_instructions?: string | null;
  terms?: string | null;
  possession_timeline?: string | null;
  dealer_notes?: string | null;
  recipient_name?: string | null;
  recipient_whatsapp?: string | null;
  include_visit_invite?: boolean;
  status: string;
  validity_date: string | null;
  created_at: string;
}

export interface DashboardKpis {
  total_properties: number;
  active_listings: number;
  total_leads: number;
  new_leads_today: number;
  qualified_leads: number;
  /** @deprecated always 0 in Phase 8 */
  hot_leads: number;
  visits_scheduled: number;
  visits_completed: number;
  pending_callbacks: number;
  quotations_sent: number;
  converted_leads: number;
  conversion_rate: number;
  follow_up_required?: number;
  lead_sources?: { source: string; count: number }[];
}
