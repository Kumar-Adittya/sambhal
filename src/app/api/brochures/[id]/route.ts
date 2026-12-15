import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded, sqlOne } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import { cleanDetails } from "../details";

/** Update a brochure's details. The public link (token) and download count stay the same. */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  await ensureSeeded();
  const _apiCtx = await getApiDealerContext();
  if (!_apiCtx.ok) return _apiCtx.response;
  const { account } = _apiCtx;
  const { id } = await params;
  const body = (await request.json()) as { details?: unknown };
  const details = cleanDetails(body.details);
  if (!details.ok) return NextResponse.json({ error: details.error }, { status: 400 });

  const brochure = await sqlOne(
    `update brochures set details = $3::jsonb, updated_at = now()
     where account_id = $1 and id = $2
     returning *`,
    [account.id, id, details.json],
  );
  if (!brochure) return NextResponse.json({ error: "not found" }, { status: 404 });

  revalidatePath("/portal/brochures");
  return NextResponse.json({ brochure });
}
