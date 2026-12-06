import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { ensureSeeded } from "@/lib/db";
import { getApiDealerContext } from "@/lib/session";
import {
  approveVoiceCampaign,
  assertCanUseCallCampaigns,
  assignAgents,
  createVoiceCampaign,
  getCampaignDashboard,
  getVoiceCampaign,
  listVoiceCampaigns,
  materializeVoiceAudience,
  setVoiceCampaignStatus,
  updateVoiceCampaign,
  upsertVoiceScript,
  listVoiceScripts,
} from "@/lib/voice/campaigns";
import { parseAudienceFilter } from "@/lib/communications/audience";
import type { VoiceCampaignMode, VoiceCampaignStatus } from "@/lib/voice/types";

export async function GET(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const gate = await assertCanUseCallCampaigns(ctx.account.id);
  if (!gate.allowed) return NextResponse.json({ error: gate.reason }, { status: 403 });

  const url = new URL(request.url);
  if (url.searchParams.get("dashboard") === "1") {
    const dashboard = await getCampaignDashboard(ctx.account.id);
    return NextResponse.json(dashboard);
  }
  if (url.searchParams.get("scripts") === "1") {
    const scripts = await listVoiceScripts(ctx.account.id);
    return NextResponse.json({ scripts });
  }
  const id = url.searchParams.get("id");
  if (id) {
    const campaign = await getVoiceCampaign(ctx.account.id, id);
    if (!campaign) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ campaign });
  }
  const campaigns = await listVoiceCampaigns(ctx.account.id);
  return NextResponse.json({ campaigns });
}

export async function POST(request: Request) {
  await ensureSeeded();
  const ctx = await getApiDealerContext();
  if (!ctx.ok) return ctx.response;
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return NextResponse.json({ error: "invalid_json" }, { status: 400 });

  const action = String(body.action || "create");

  try {
    if (action === "create") {
      const mode = String(body.mode || "") as VoiceCampaignMode;
      if (!["agent_assisted", "automated", "ivr"].includes(mode)) {
        return NextResponse.json({ error: "invalid_mode" }, { status: 400 });
      }
      const campaign = await createVoiceCampaign({
        accountId: ctx.account.id,
        userId: ctx.user.id,
        name: String(body.name || "").trim(),
        description: body.description ? String(body.description) : undefined,
        objective: body.objective ? String(body.objective) : undefined,
        mode,
        timezone: body.timezone ? String(body.timezone) : undefined,
        startsAt: body.starts_at ? String(body.starts_at) : null,
        endsAt: body.ends_at ? String(body.ends_at) : null,
        callingHours: (body.calling_hours as Record<string, unknown>) || undefined,
        dailyCallLimit: body.daily_call_limit ? Number(body.daily_call_limit) : undefined,
        maxConcurrent: body.max_concurrent ? Number(body.max_concurrent) : undefined,
        maxAttempts: body.max_attempts ? Number(body.max_attempts) : undefined,
        retryIntervalMinutes: body.retry_interval_minutes
          ? Number(body.retry_interval_minutes)
          : undefined,
        assignmentStrategy: body.assignment_strategy
          ? String(body.assignment_strategy)
          : undefined,
        providerId: body.provider_id ? String(body.provider_id) : undefined,
        options: (body.options as Record<string, unknown>) || undefined,
      });
      revalidatePath("/portal/communication/call-campaigns");
      return NextResponse.json({ campaign });
    }

    if (action === "update") {
      const id = String(body.id || "");
      if (!id) return NextResponse.json({ error: "id_required" }, { status: 400 });
      const campaign = await updateVoiceCampaign(ctx.account.id, id, body.patch as Record<string, unknown> || body);
      return NextResponse.json({ campaign });
    }

    if (action === "audience") {
      const id = String(body.id || "");
      if (!id) return NextResponse.json({ error: "id_required" }, { status: 400 });
      const filters = body.filters ? parseAudienceFilter(body.filters) : null;
      const summary = await materializeVoiceAudience({
        accountId: ctx.account.id,
        campaignId: id,
        sourceType: String(body.source_type || "filtered"),
        segmentId: body.segment_id ? String(body.segment_id) : null,
        filters,
        leadIds: Array.isArray(body.lead_ids) ? body.lead_ids.map(String) : undefined,
        csvRows: Array.isArray(body.csv_rows)
          ? (body.csv_rows as { name?: string; phone: string }[])
          : undefined,
      });
      return NextResponse.json({ summary });
    }

    if (action === "assign_agents") {
      const id = String(body.id || "");
      const userIds = Array.isArray(body.user_ids) ? body.user_ids.map(String) : [];
      await assignAgents(
        ctx.account.id,
        id,
        userIds,
        String(body.strategy || "manual"),
      );
      return NextResponse.json({ ok: true });
    }

    if (action === "script") {
      const script = await upsertVoiceScript(ctx.account.id, {
        id: body.script_id ? String(body.script_id) : undefined,
        name: String(body.name || "Script"),
        language: body.language ? String(body.language) : undefined,
        voiceKey: body.voice_key ? String(body.voice_key) : undefined,
        introduction: body.introduction ? String(body.introduction) : undefined,
        mainMessage: String(body.main_message || ""),
        closingMessage: body.closing_message ? String(body.closing_message) : undefined,
        ttsEnabled: Boolean(body.tts_enabled),
        variables: Array.isArray(body.variables) ? body.variables.map(String) : undefined,
        status: body.status ? String(body.status) : undefined,
      });
      if (body.campaign_id && script && typeof script === "object" && "id" in script) {
        await updateVoiceCampaign(ctx.account.id, String(body.campaign_id), {
          script_id: String((script as { id: string }).id),
        });
      }
      return NextResponse.json({ script });
    }

    if (action === "approve") {
      const id = String(body.id || "");
      const campaign = await approveVoiceCampaign(ctx.account.id, id, ctx.user.id);
      revalidatePath("/portal/communication/call-campaigns");
      return NextResponse.json({ campaign });
    }

    if (action === "status") {
      const id = String(body.id || "");
      const status = String(body.status || "") as VoiceCampaignStatus;
      const campaign = await setVoiceCampaignStatus(
        ctx.account.id,
        id,
        status,
        ctx.user.id,
      );
      revalidatePath("/portal/communication/call-campaigns");
      return NextResponse.json({ campaign });
    }

    return NextResponse.json({ error: "unknown_action" }, { status: 400 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "error";
    const status =
      message.includes("entitlement") || message.includes("required")
        ? 403
        : message === "not_found"
          ? 404
          : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
