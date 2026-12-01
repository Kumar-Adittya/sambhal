import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  createBrand,
  createProject,
  listBrands,
  listProjects,
  updateBrand,
  updateProject,
} from "@/lib/brands";
import { requireFeature } from "@/lib/billing/feature-governance";

export async function GET(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const url = new URL(request.url);
  const brandId = url.searchParams.get("brand_id");
  const [brands, projects] = await Promise.all([
    listBrands(account.id),
    listProjects(account.id, brandId || undefined),
  ]);
  return NextResponse.json({ brands, projects });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const kind = String(body.kind || "brand");

  if (kind === "project") {
    if (!body.brand_id || !body.name) {
      return NextResponse.json({ error: "brand_id and name required" }, { status: 400 });
    }
    const project = await createProject(account.id, {
      brand_id: String(body.brand_id),
      name: String(body.name),
      slug: body.slug ? String(body.slug) : undefined,
      project_type: body.project_type ? String(body.project_type) : undefined,
      city: body.city ? String(body.city) : null,
      locality: body.locality ? String(body.locality) : null,
      state: body.state ? String(body.state) : null,
      pincode: body.pincode ? String(body.pincode) : null,
      description: body.description ? String(body.description) : null,
      published: Boolean(body.published),
    });
    revalidatePath("/portal");
    return NextResponse.json({ ok: true, project }, { status: 201 });
  }

  const existing = await listBrands(account.id);
  // First/default brand always allowed; additional brands need multi_brand + max_brands
  if (existing.length >= 1) {
    const gate = await requireFeature(account.id, "multi_brand");
    if (!gate.allowed) return NextResponse.json(gate, { status: 402 });
    const { checkFeatureLimit } = await import("@/lib/billing/tenant-entitlements");
    const limitGate = await checkFeatureLimit(account.id, "max_brands", existing.length);
    if (!limitGate.allowed) return NextResponse.json(limitGate, { status: 402 });
  }

  if (!body.name) {
    return NextResponse.json({ error: "name required" }, { status: 400 });
  }

  const brand = await createBrand(account.id, {
    name: String(body.name),
    slug: body.slug ? String(body.slug) : undefined,
    logo_url: body.logo_url ? String(body.logo_url) : null,
    primary_color: body.primary_color ? String(body.primary_color) : undefined,
    accent_color: body.accent_color ? String(body.accent_color) : undefined,
    contact_phone: body.contact_phone ? String(body.contact_phone) : null,
    contact_email: body.contact_email ? String(body.contact_email) : null,
    contact_whatsapp: body.contact_whatsapp ? String(body.contact_whatsapp) : null,
    description: body.description ? String(body.description) : null,
    is_default: Boolean(body.is_default) || existing.length === 0,
  });

  revalidatePath("/portal");
  return NextResponse.json({ ok: true, brand }, { status: 201 });
}

export async function PATCH(request: Request) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const body = (await request.json()) as Record<string, unknown>;
  const kind = String(body.kind || "brand");

  if (kind === "project") {
    if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
    const project = await updateProject(account.id, String(body.id), {
      name: body.name ? String(body.name) : undefined,
      slug: body.slug ? String(body.slug) : undefined,
      status: body.status ? String(body.status) : undefined,
      city: body.city !== undefined ? (body.city ? String(body.city) : null) : undefined,
      locality:
        body.locality !== undefined ? (body.locality ? String(body.locality) : null) : undefined,
      description:
        body.description !== undefined
          ? body.description
            ? String(body.description)
            : null
          : undefined,
      published: typeof body.published === "boolean" ? body.published : undefined,
    });
    return NextResponse.json({ ok: true, project });
  }

  if (!body.id) return NextResponse.json({ error: "id required" }, { status: 400 });
  const brand = await updateBrand(account.id, String(body.id), {
    name: body.name ? String(body.name) : undefined,
    slug: body.slug ? String(body.slug) : undefined,
    active: typeof body.active === "boolean" ? body.active : undefined,
    is_default: typeof body.is_default === "boolean" ? body.is_default : undefined,
    logo_url: body.logo_url !== undefined ? (body.logo_url ? String(body.logo_url) : null) : undefined,
    description:
      body.description !== undefined
        ? body.description
          ? String(body.description)
          : null
        : undefined,
  });
  return NextResponse.json({ ok: true, brand });
}
