import { ensureSeeded, sql, sqlOne } from "@/lib/db";

export type Brand = {
  id: string;
  account_id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  primary_color: string | null;
  accent_color: string | null;
  theme: Record<string, unknown> | null;
  contact_phone: string | null;
  contact_email: string | null;
  contact_whatsapp: string | null;
  description: string | null;
  seo_title: string | null;
  seo_description: string | null;
  is_default: boolean;
  active: boolean;
};

export type Project = {
  id: string;
  account_id: string;
  brand_id: string;
  name: string;
  slug: string;
  project_type: string;
  status: string;
  city: string | null;
  locality: string | null;
  state: string | null;
  pincode: string | null;
  address: string | null;
  price_min: number | null;
  price_max: number | null;
  amenities: string[] | null;
  gallery: string[] | null;
  description: string | null;
  location_highlights: string | null;
  seo_title: string | null;
  seo_description: string | null;
  microsite_path: string | null;
  published: boolean;
};

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 64);
}

export async function listBrands(accountId: string) {
  await ensureSeeded();
  return sql<Brand>(
    `select * from brands where account_id=$1 order by is_default desc, name asc`,
    [accountId],
  );
}

export async function getDefaultBrand(accountId: string) {
  await ensureSeeded();
  const existing = await sqlOne<Brand>(
    `select * from brands where account_id=$1 and is_default=true limit 1`,
    [accountId],
  );
  if (existing) return existing;
  return ensureDefaultBrand(accountId);
}

/** Create/fetch default brand. Safe to call from ensureSeeded (does not re-enter ensureSeeded). */
export async function ensureDefaultBrand(accountId: string) {
  const existing = await getBrandByDefault(accountId);
  if (existing) return existing;

  const account = await sqlOne<{ slug: string; product_name: string }>(
    `select slug, product_name from accounts where id=$1`,
    [accountId],
  );
  const profile = await sqlOne<{ business_name: string }>(
    `select business_name from dealer_profiles where account_id=$1`,
    [accountId],
  );
  const name = profile?.business_name || account?.product_name || account?.slug || "Default Brand";
  const slug = slugify(account?.slug || name) || "default";

  return sqlOne<Brand>(
    `insert into brands (account_id, name, slug, is_default, active)
     values ($1,$2,$3,true,true)
     on conflict (account_id, slug) do update set is_default=true, updated_at=now()
     returning *`,
    [accountId, name, slug],
  );
}

async function getBrandByDefault(accountId: string) {
  return sqlOne<Brand>(
    `select * from brands where account_id=$1 and is_default=true limit 1`,
    [accountId],
  );
}

export async function getBrand(accountId: string, brandId: string) {
  await ensureSeeded();
  return sqlOne<Brand>(`select * from brands where account_id=$1 and id=$2`, [accountId, brandId]);
}

export async function createBrand(
  accountId: string,
  input: {
    name: string;
    slug?: string;
    logo_url?: string | null;
    primary_color?: string | null;
    accent_color?: string | null;
    contact_phone?: string | null;
    contact_email?: string | null;
    contact_whatsapp?: string | null;
    description?: string | null;
    is_default?: boolean;
  },
) {
  await ensureSeeded();
  const slug = slugify(input.slug || input.name);
  if (input.is_default) {
    await sql(`update brands set is_default=false where account_id=$1`, [accountId]);
  }
  return sqlOne<Brand>(
    `insert into brands (
      account_id, name, slug, logo_url, primary_color, accent_color,
      contact_phone, contact_email, contact_whatsapp, description, is_default
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
    returning *`,
    [
      accountId,
      input.name.trim(),
      slug,
      input.logo_url ?? null,
      input.primary_color ?? "#0F3D2E",
      input.accent_color ?? "#C4A35A",
      input.contact_phone ?? null,
      input.contact_email ?? null,
      input.contact_whatsapp ?? null,
      input.description ?? null,
      Boolean(input.is_default),
    ],
  );
}

export async function updateBrand(
  accountId: string,
  brandId: string,
  patch: Partial<{
    name: string;
    slug: string;
    logo_url: string | null;
    primary_color: string | null;
    accent_color: string | null;
    contact_phone: string | null;
    contact_email: string | null;
    contact_whatsapp: string | null;
    description: string | null;
    seo_title: string | null;
    seo_description: string | null;
    active: boolean;
    is_default: boolean;
  }>,
) {
  await ensureSeeded();
  if (patch.is_default) {
    await sql(`update brands set is_default=false where account_id=$1`, [accountId]);
  }
  return sqlOne<Brand>(
    `update brands set
      name=coalesce($3, name),
      slug=coalesce($4, slug),
      logo_url=coalesce($5, logo_url),
      primary_color=coalesce($6, primary_color),
      accent_color=coalesce($7, accent_color),
      contact_phone=coalesce($8, contact_phone),
      contact_email=coalesce($9, contact_email),
      contact_whatsapp=coalesce($10, contact_whatsapp),
      description=coalesce($11, description),
      seo_title=coalesce($12, seo_title),
      seo_description=coalesce($13, seo_description),
      active=coalesce($14, active),
      is_default=coalesce($15, is_default),
      updated_at=now()
     where account_id=$1 and id=$2
     returning *`,
    [
      accountId,
      brandId,
      patch.name ?? null,
      patch.slug ? slugify(patch.slug) : null,
      patch.logo_url === undefined ? null : patch.logo_url,
      patch.primary_color ?? null,
      patch.accent_color ?? null,
      patch.contact_phone ?? null,
      patch.contact_email ?? null,
      patch.contact_whatsapp ?? null,
      patch.description ?? null,
      patch.seo_title ?? null,
      patch.seo_description ?? null,
      patch.active ?? null,
      patch.is_default ?? null,
    ],
  );
}

export async function listProjects(accountId: string, brandId?: string) {
  await ensureSeeded();
  if (brandId) {
    return sql<Project>(
      `select * from projects where account_id=$1 and brand_id=$2 order by name asc`,
      [accountId, brandId],
    );
  }
  return sql<Project>(
    `select * from projects where account_id=$1 order by name asc`,
    [accountId],
  );
}

export async function getProject(accountId: string, projectId: string) {
  await ensureSeeded();
  return sqlOne<Project>(
    `select * from projects where account_id=$1 and id=$2`,
    [accountId, projectId],
  );
}

export async function createProject(
  accountId: string,
  input: {
    brand_id: string;
    name: string;
    slug?: string;
    project_type?: string;
    city?: string | null;
    locality?: string | null;
    state?: string | null;
    pincode?: string | null;
    address?: string | null;
    price_min?: number | null;
    price_max?: number | null;
    amenities?: string[];
    gallery?: string[];
    description?: string | null;
    location_highlights?: string | null;
    published?: boolean;
  },
) {
  await ensureSeeded();
  const brand = await getBrand(accountId, input.brand_id);
  if (!brand) throw new Error("brand_not_found");
  const slug = slugify(input.slug || input.name);
  return sqlOne<Project>(
    `insert into projects (
      account_id, brand_id, name, slug, project_type, city, locality, state, pincode,
      address, price_min, price_max, amenities, gallery, description,
      location_highlights, published
    ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)
    returning *`,
    [
      accountId,
      input.brand_id,
      input.name.trim(),
      slug,
      input.project_type || "residential",
      input.city ?? null,
      input.locality ?? null,
      input.state ?? null,
      input.pincode ?? null,
      input.address ?? null,
      input.price_min ?? null,
      input.price_max ?? null,
      input.amenities || [],
      input.gallery || [],
      input.description ?? null,
      input.location_highlights ?? null,
      Boolean(input.published),
    ],
  );
}

export async function updateProject(
  accountId: string,
  projectId: string,
  patch: Partial<{
    name: string;
    slug: string;
    project_type: string;
    status: string;
    city: string | null;
    locality: string | null;
    state: string | null;
    pincode: string | null;
    address: string | null;
    price_min: number | null;
    price_max: number | null;
    amenities: string[];
    gallery: string[];
    description: string | null;
    location_highlights: string | null;
    seo_title: string | null;
    seo_description: string | null;
    microsite_path: string | null;
    published: boolean;
  }>,
) {
  await ensureSeeded();
  return sqlOne<Project>(
    `update projects set
      name=coalesce($3, name),
      slug=coalesce($4, slug),
      project_type=coalesce($5, project_type),
      status=coalesce($6, status),
      city=coalesce($7, city),
      locality=coalesce($8, locality),
      state=coalesce($9, state),
      pincode=coalesce($10, pincode),
      address=coalesce($11, address),
      price_min=coalesce($12, price_min),
      price_max=coalesce($13, price_max),
      amenities=coalesce($14, amenities),
      gallery=coalesce($15, gallery),
      description=coalesce($16, description),
      location_highlights=coalesce($17, location_highlights),
      seo_title=coalesce($18, seo_title),
      seo_description=coalesce($19, seo_description),
      microsite_path=coalesce($20, microsite_path),
      published=coalesce($21, published),
      updated_at=now()
     where account_id=$1 and id=$2
     returning *`,
    [
      accountId,
      projectId,
      patch.name ?? null,
      patch.slug ? slugify(patch.slug) : null,
      patch.project_type ?? null,
      patch.status ?? null,
      patch.city ?? null,
      patch.locality ?? null,
      patch.state ?? null,
      patch.pincode ?? null,
      patch.address ?? null,
      patch.price_min ?? null,
      patch.price_max ?? null,
      patch.amenities ?? null,
      patch.gallery ?? null,
      patch.description ?? null,
      patch.location_highlights ?? null,
      patch.seo_title ?? null,
      patch.seo_description ?? null,
      patch.microsite_path ?? null,
      patch.published ?? null,
    ],
  );
}
