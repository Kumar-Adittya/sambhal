import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { graphPost, graphGet } from "@/lib/ads/graph";
import { getDecryptedUserToken } from "@/lib/ads/oauth";
import { decryptMetaToken } from "@/lib/ads/token-crypto";
import { writeMetaAudit } from "@/lib/ads/audit";
import { toMetaBudgetUnits, validateBudget } from "@/lib/ads/budget";
import { normalizeObjective } from "@/lib/ads/objectives";
import {
  getCampaign,
  listAdSets,
  listAds,
  markCampaignReady,
} from "@/lib/ads/campaigns";
import { validateHousingTargeting, type TargetingSpec } from "@/lib/ads/targeting";
import { getCreative } from "@/lib/ads/creatives";

function actPath(adAccountId: string) {
  const id = adAccountId.startsWith("act_") ? adAccountId : `act_${adAccountId}`;
  return `/${id}`;
}

export async function buildPublishReview(accountId: string, campaignId: string) {
  await ensureSeeded();
  const campaign = await getCampaign(accountId, campaignId);
  if (!campaign) return { ok: false as const, error: "not_found" };
  const adsets = await listAdSets(accountId, campaignId);
  const ads = await listAds(accountId, campaignId);
  const account = await sqlOne<{ product_name: string; slug: string }>(
    `select product_name, slug from accounts where id=$1`,
    [accountId],
  );
  const conn = await sqlOne<{
    meta_business_id: string | null;
    meta_ad_account_id: string | null;
    mode: string;
  }>(
    `select meta_business_id, meta_ad_account_id, mode from meta_ad_connections where account_id=$1`,
    [accountId],
  );

  const c = campaign as Record<string, unknown>;
  const budget = validateBudget({
    dailyBudget: c.daily_budget as number | null,
    lifetimeBudget: c.lifetime_budget as number | null,
    currency: String(c.currency || "INR"),
  });

  return {
    ok: true as const,
    review: {
      dealer_name: account?.product_name || account?.slug || accountId,
      meta_business: conn?.meta_business_id || null,
      ad_account: c.meta_ad_account_id || conn?.meta_ad_account_id || null,
      campaign_name: c.name,
      objective: c.objective,
      special_ad_categories: c.special_ad_categories,
      adsets: adsets.map((s) => ({
        id: (s as { id: string }).id,
        name: (s as { name: string }).name,
        optimization_goal: (s as { optimization_goal?: string }).optimization_goal,
        targeting: (s as { targeting?: unknown }).targeting,
        placements: (s as { placements?: unknown }).placements,
        daily_budget: (s as { daily_budget?: number }).daily_budget,
        lifetime_budget: (s as { lifetime_budget?: number }).lifetime_budget,
      })),
      ads: ads.map((a) => ({
        id: (a as { id: string }).id,
        name: (a as { name: string }).name,
        creative_id: (a as { creative_id?: string }).creative_id,
      })),
      facebook_page_id: c.facebook_page_id,
      instagram_actor_id: c.instagram_actor_id,
      start_time: c.start_time,
      end_time: c.end_time,
      currency: budget.currency,
      budget_period: budget.periodLabel,
      max_configured_spend: budget.maxConfiguredSpend,
      demo: Boolean(c.demo),
      publish_mode: c.publish_mode,
      note: "Meta charges the connected Ad Account directly. Sambhaal does not collect advertising budgets.",
    },
  };
}

export async function publishCampaign(input: {
  accountId: string;
  campaignId: string;
  actorUserId?: string | null;
  confirm_publish: boolean;
  idempotency_key: string;
}) {
  await ensureSeeded();
  if (!input.confirm_publish) {
    return {
      ok: false as const,
      error: "confirm_publish_required",
      message: "Explicit confirm_publish=true is required before publishing to Meta.",
    };
  }
  if (!input.idempotency_key?.trim()) {
    return { ok: false as const, error: "idempotency_key_required" };
  }

  const campaign = await getCampaign(input.accountId, input.campaignId);
  if (!campaign) return { ok: false as const, error: "not_found" };
  const c = campaign as Record<string, unknown>;

  if (c.demo || c.publish_mode === "demo") {
    return {
      ok: false as const,
      error: "demo_cannot_publish",
      message:
        "Demo campaigns never create real Meta objects or spend. Switch to a live Meta connection and create a live draft.",
    };
  }

  // Idempotency: existing successful attempt
  const existingAttempt = await sqlOne<{
    id: string;
    status: string;
    meta_campaign_id: string | null;
  }>(
    `select id, status, meta_campaign_id from meta_ad_publish_attempts
     where account_id=$1 and idempotency_key=$2`,
    [input.accountId, input.idempotency_key],
  );
  if (existingAttempt?.status === "succeeded" && existingAttempt.meta_campaign_id) {
    return {
      ok: true as const,
      duplicate: true as const,
      meta_campaign_id: existingAttempt.meta_campaign_id,
      message: "Publish already completed for this idempotency key.",
    };
  }
  if (existingAttempt && existingAttempt.status === "started") {
    return {
      ok: false as const,
      error: "publish_in_progress",
      message: "A publish attempt with this key is already in progress. Check recovery status.",
    };
  }

  if (c.external_campaign_id) {
    return {
      ok: true as const,
      duplicate: true as const,
      meta_campaign_id: String(c.external_campaign_id),
      message: "Campaign already has a Meta campaign id — not recreating.",
    };
  }

  const ready = await markCampaignReady(input.accountId, input.campaignId);
  if (!ready.ok) return ready;

  const review = await buildPublishReview(input.accountId, input.campaignId);
  if (!review.ok) return review;

  const adAccountId = String(c.meta_ad_account_id || "");
  if (!adAccountId) {
    return { ok: false as const, error: "ad_account_required" };
  }

  const auth = await getDecryptedUserToken(input.accountId);
  if (!auth?.token) {
    return { ok: false as const, error: "token_missing_or_expired" };
  }

  // Budget validation hard-required at publish
  const budget = validateBudget({
    dailyBudget: c.daily_budget as number | null,
    lifetimeBudget: c.lifetime_budget as number | null,
    currency: String(c.currency || "INR"),
  });
  // Prefer ad set budgets when budget_level=adset
  const adsets = await listAdSets(input.accountId, input.campaignId);
  for (const set of adsets) {
    const targeting = ((set as { targeting?: TargetingSpec }).targeting ||
      {}) as TargetingSpec;
    const tv = validateHousingTargeting(targeting);
    if (!tv.ok) {
      return { ok: false as const, error: "targeting_rejected", targeting_errors: tv.errors };
    }
  }

  const attempt = await sqlOne<{ id: string }>(
    `insert into meta_ad_publish_attempts (
       account_id, campaign_id, idempotency_key, actor_user_id, status, review_snapshot
     ) values ($1::uuid,$2::uuid,$3,nullif($4,'')::uuid,'started',$5::jsonb)
     on conflict (account_id, idempotency_key) do update set updated_at=now()
     returning id`,
    [
      input.accountId,
      input.campaignId,
      input.idempotency_key,
      input.actorUserId || "",
      JSON.stringify(review.review),
    ],
  );

  await sql(
    `update meta_ad_campaigns set
       status='publishing', lifecycle_status='publishing',
       publish_idempotency_key=$3, review_snapshot=$4::jsonb, updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [input.accountId, input.campaignId, input.idempotency_key, JSON.stringify(review.review)],
  );

  const token = auth.token;
  const objective = normalizeObjective(String(c.objective || "OUTCOME_LEADS"));
  const specialCats = c.special_ad_categories || ["HOUSING"];
  const specialCountries = c.special_ad_category_country || ["IN"];

  const campaignBody: Record<string, string> = {
    name: String(c.name),
    objective,
    status: "PAUSED",
    buying_type: String(c.buying_type || "AUCTION"),
    special_ad_categories: JSON.stringify(specialCats),
    special_ad_category_country: JSON.stringify(specialCountries),
  };
  if (c.budget_level === "campaign" && budget.dailyBudget != null) {
    campaignBody.daily_budget = String(toMetaBudgetUnits(budget.dailyBudget, budget.currency));
  }
  if (c.budget_level === "campaign" && budget.lifetimeBudget != null) {
    campaignBody.lifetime_budget = String(
      toMetaBudgetUnits(budget.lifetimeBudget, budget.currency),
    );
  }

  const createdCampaign = await graphPost<{ id?: string }>(
    `${actPath(adAccountId)}/campaigns`,
    token,
    campaignBody,
  );

  if (!createdCampaign.ok || !createdCampaign.data.id) {
    const errMsg = createdCampaign.ok
      ? "missing_campaign_id"
      : createdCampaign.error.message;
    await failPublish(input, attempt!.id, errMsg, createdCampaign);
    return { ok: false as const, error: "meta_campaign_create_failed", detail: errMsg };
  }

  const metaCampaignId = createdCampaign.data.id;
  await sql(
    `update meta_ad_campaigns set external_campaign_id=$3, updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [input.accountId, input.campaignId, metaCampaignId],
  );
  await sql(
    `update meta_ad_publish_attempts set meta_campaign_id=$2, status='partial', updated_at=now()
     where id=$1::uuid`,
    [attempt!.id, metaCampaignId],
  );

  const metaAdsetIds: string[] = [];
  const metaAdIds: string[] = [];

  for (const set of adsets) {
    const s = set as Record<string, unknown>;
    const setBudgetDaily =
      s.daily_budget != null ? Number(s.daily_budget) : budget.dailyBudget;
    const setBudgetLife =
      s.lifetime_budget != null ? Number(s.lifetime_budget) : budget.lifetimeBudget;

    const adsetBody: Record<string, string> = {
      name: String(s.name),
      campaign_id: metaCampaignId,
      billing_event: String(s.billing_event || "IMPRESSIONS"),
      optimization_goal: String(s.optimization_goal || "LEAD_GENERATION"),
      status: "PAUSED",
      targeting: JSON.stringify(s.targeting || {}),
      destination_type: String(s.destination_type || "ON_AD"),
      promoted_object: JSON.stringify(s.promoted_object || {}),
    };
    if (c.budget_level !== "campaign") {
      if (setBudgetDaily != null) {
        adsetBody.daily_budget = String(
          toMetaBudgetUnits(setBudgetDaily, String(c.currency || "INR")),
        );
      } else if (setBudgetLife != null) {
        adsetBody.lifetime_budget = String(
          toMetaBudgetUnits(setBudgetLife, String(c.currency || "INR")),
        );
      }
    }
    if (s.start_time) adsetBody.start_time = String(s.start_time);
    if (s.end_time) adsetBody.end_time = String(s.end_time);

    const createdSet = await graphPost<{ id?: string }>(
      `${actPath(adAccountId)}/adsets`,
      token,
      adsetBody,
    );
    if (!createdSet.ok || !createdSet.data.id) {
      const errMsg = createdSet.ok ? "missing_adset_id" : createdSet.error.message;
      await failPublish(input, attempt!.id, errMsg, createdSet, {
        meta_campaign_id: metaCampaignId,
        meta_adset_ids: metaAdsetIds,
        partial: true,
      });
      return {
        ok: false as const,
        error: "meta_adset_create_failed",
        detail: errMsg,
        recovery: {
          meta_campaign_id: metaCampaignId,
          note: "Campaign exists on Meta in PAUSED state. Use recovery before retrying.",
        },
      };
    }

    const metaAdsetId = createdSet.data.id;
    metaAdsetIds.push(metaAdsetId);
    await sql(
      `update meta_ad_sets set external_adset_id=$3, status='published', updated_at=now()
       where account_id=$1 and id=$2::uuid`,
      [input.accountId, s.id, metaAdsetId],
    );

    const adsForSet = (await listAds(input.accountId, input.campaignId)).filter(
      (a) => (a as { adset_id: string }).adset_id === s.id,
    );

    for (const ad of adsForSet) {
      const a = ad as Record<string, unknown>;
      const creative = a.creative_id
        ? await getCreative(input.accountId, String(a.creative_id))
        : null;
      if (!creative) {
        await failPublish(input, attempt!.id, "creative_missing", null, {
          meta_campaign_id: metaCampaignId,
          meta_adset_ids: metaAdsetIds,
          partial: true,
        });
        return {
          ok: false as const,
          error: "creative_missing",
          recovery: { meta_campaign_id: metaCampaignId, meta_adset_ids: metaAdsetIds },
        };
      }

      const cr = creative as Record<string, unknown>;
      let creativeId = cr.external_creative_id
        ? String(cr.external_creative_id)
        : null;

      if (!creativeId) {
        // Create ad creative via Marketing API (link_data / object_story_spec)
        const pageId = String(cr.facebook_page_id || c.facebook_page_id || "");
        const storySpec: Record<string, unknown> = {
          page_id: pageId,
          link_data: {
            message: cr.primary_text || "",
            name: cr.headline || "",
            description: cr.description || "",
            link: cr.destination_url || "https://fb.me/",
            call_to_action: {
              type: cr.call_to_action || "SIGN_UP",
            },
          },
        };
        if (cr.lead_form_id) {
          (storySpec.link_data as Record<string, unknown>).call_to_action = {
            type: cr.call_to_action || "SIGN_UP",
            value: { lead_gen_form_id: cr.lead_form_id },
          };
        }
        if (cr.instagram_actor_id || c.instagram_actor_id) {
          storySpec.instagram_actor_id = cr.instagram_actor_id || c.instagram_actor_id;
        }

        const createdCreative = await graphPost<{ id?: string }>(
          `${actPath(adAccountId)}/adcreatives`,
          token,
          {
            name: String(cr.name || "Creative"),
            object_story_spec: JSON.stringify(storySpec),
          },
        );
        if (!createdCreative.ok || !createdCreative.data.id) {
          const errMsg = createdCreative.ok
            ? "missing_creative_id"
            : createdCreative.error.message;
          await failPublish(input, attempt!.id, errMsg, createdCreative, {
            meta_campaign_id: metaCampaignId,
            meta_adset_ids: metaAdsetIds,
            partial: true,
          });
          return {
            ok: false as const,
            error: "meta_creative_create_failed",
            detail: errMsg,
            recovery: { meta_campaign_id: metaCampaignId, meta_adset_ids: metaAdsetIds },
          };
        }
        creativeId = createdCreative.data.id;
        await sql(
          `update meta_ad_creatives set external_creative_id=$3, status='published', updated_at=now()
           where account_id=$1 and id=$2::uuid`,
          [input.accountId, cr.id, creativeId],
        );
      }

      const createdAd = await graphPost<{ id?: string }>(
        `${actPath(adAccountId)}/ads`,
        token,
        {
          name: String(a.name),
          adset_id: metaAdsetId,
          creative: JSON.stringify({ creative_id: creativeId }),
          status: "PAUSED",
        },
      );
      if (!createdAd.ok || !createdAd.data.id) {
        const errMsg = createdAd.ok ? "missing_ad_id" : createdAd.error.message;
        await failPublish(input, attempt!.id, errMsg, createdAd, {
          meta_campaign_id: metaCampaignId,
          meta_adset_ids: metaAdsetIds,
          meta_ad_ids: metaAdIds,
          partial: true,
        });
        return {
          ok: false as const,
          error: "meta_ad_create_failed",
          detail: errMsg,
          recovery: {
            meta_campaign_id: metaCampaignId,
            meta_adset_ids: metaAdsetIds,
            meta_ad_ids: metaAdIds,
          },
        };
      }
      metaAdIds.push(createdAd.data.id);
      await sql(
        `update meta_ads set external_ad_id=$3, status='published', updated_at=now()
         where account_id=$1 and id=$2::uuid`,
        [input.accountId, a.id, createdAd.data.id],
      );
    }
  }

  // Confirm campaign still exists before marking published
  const confirm = await graphGet<{ id?: string; effective_status?: string }>(
    `/${metaCampaignId}`,
    token,
    { fields: "id,effective_status,status" },
  );
  if (!confirm.ok || !confirm.data.id) {
    await failPublish(input, attempt!.id, "campaign_confirm_failed", confirm, {
      meta_campaign_id: metaCampaignId,
      meta_adset_ids: metaAdsetIds,
      meta_ad_ids: metaAdIds,
      partial: true,
    });
    return {
      ok: false as const,
      error: "meta_confirm_failed",
      recovery: {
        meta_campaign_id: metaCampaignId,
        meta_adset_ids: metaAdsetIds,
        meta_ad_ids: metaAdIds,
      },
    };
  }

  await sql(
    `update meta_ad_campaigns set
       status='published', lifecycle_status='published',
       effective_status=$3, published_at=now(), last_error=null, updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [input.accountId, input.campaignId, confirm.data.effective_status || "PAUSED"],
  );
  await sql(
    `update meta_ad_publish_attempts set
       status='succeeded', meta_adset_ids=$2::jsonb, meta_ad_ids=$3::jsonb, updated_at=now()
     where id=$1::uuid`,
    [attempt!.id, JSON.stringify(metaAdsetIds), JSON.stringify(metaAdIds)],
  );

  await writeMetaAudit({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: "campaign_published",
    entityType: "meta_ad_campaign",
    entityId: input.campaignId,
    detail: {
      meta_campaign_id: metaCampaignId,
      meta_adset_ids: metaAdsetIds,
      meta_ad_ids: metaAdIds,
      status: "PAUSED",
      note: "Created on Meta as PAUSED — activate via resume when ready.",
    },
  });

  return {
    ok: true as const,
    duplicate: false as const,
    meta_campaign_id: metaCampaignId,
    meta_adset_ids: metaAdsetIds,
    meta_ad_ids: metaAdIds,
    effective_status: confirm.data.effective_status || "PAUSED",
    note: "Published to Meta as PAUSED. Resume to start delivery. Sambhaal does not hold ad budgets.",
  };
}

async function failPublish(
  input: { accountId: string; campaignId: string; actorUserId?: string | null },
  attemptId: string,
  message: string,
  detail: unknown,
  recovery?: Record<string, unknown>,
) {
  await sql(
    `update meta_ad_publish_attempts set
       status=case when $2::boolean then 'partial' else 'failed' end,
       error_message=$3, error_detail=$4::jsonb, updated_at=now()
     where id=$1::uuid`,
    [
      attemptId,
      Boolean(recovery?.partial),
      message,
      JSON.stringify({ detail, recovery: recovery || null }),
    ],
  );
  await sql(
    `update meta_ad_campaigns set
       status=case when $3::boolean then 'failed' else 'failed' end,
       lifecycle_status='failed',
       last_error=$4,
       last_meta_error=$5::jsonb,
       updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [
      input.accountId,
      input.campaignId,
      Boolean(recovery?.partial),
      message,
      JSON.stringify({ detail, recovery: recovery || null }),
    ],
  );
  await writeMetaAudit({
    accountId: input.accountId,
    actorUserId: input.actorUserId,
    action: "campaign_publish_failed",
    entityType: "meta_ad_campaign",
    entityId: input.campaignId,
    detail: { message, recovery: recovery || null },
  });
}

export async function setCampaignDelivery(
  accountId: string,
  campaignId: string,
  action: "pause" | "resume" | "archive",
  actorUserId?: string | null,
) {
  await ensureSeeded();
  const campaign = await getCampaign(accountId, campaignId);
  if (!campaign) return { ok: false as const, error: "not_found" };
  const c = campaign as Record<string, unknown>;

  if (c.demo || !c.external_campaign_id) {
    // Local-only state change for demo / unpublished
    const localStatus =
      action === "pause" ? "paused" : action === "archive" ? "archived" : "active";
    await sql(
      `update meta_ad_campaigns set status=$3, lifecycle_status=$3, updated_at=now()
       where account_id=$1 and id=$2::uuid`,
      [accountId, campaignId, localStatus],
    );
    await writeMetaAudit({
      accountId,
      actorUserId,
      action: `campaign_${action}_local`,
      entityType: "meta_ad_campaign",
      entityId: campaignId,
    });
    return { ok: true as const, local: true as const, status: localStatus };
  }

  const auth = await getDecryptedUserToken(accountId);
  if (!auth?.token) return { ok: false as const, error: "token_missing_or_expired" };

  const metaStatus =
    action === "pause" ? "PAUSED" : action === "archive" ? "ARCHIVED" : "ACTIVE";
  const res = await graphPost<{ success?: boolean }>(
    `/${c.external_campaign_id}`,
    auth.token,
    { status: metaStatus },
  );
  if (!res.ok) {
    return { ok: false as const, error: res.error.message };
  }

  const localStatus =
    action === "pause" ? "paused" : action === "archive" ? "archived" : "active";
  await sql(
    `update meta_ad_campaigns set
       status=$3, lifecycle_status=$3, effective_status=$4, updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [accountId, campaignId, localStatus, metaStatus],
  );
  await writeMetaAudit({
    accountId,
    actorUserId,
    action: `campaign_${action}`,
    entityType: "meta_ad_campaign",
    entityId: campaignId,
    detail: { meta_status: metaStatus },
  });
  return { ok: true as const, status: localStatus, meta_status: metaStatus };
}

export async function syncCampaignStatus(accountId: string, campaignId: string) {
  const campaign = await getCampaign(accountId, campaignId);
  if (!campaign) return { ok: false as const, error: "not_found" };
  const c = campaign as Record<string, unknown>;
  if (c.demo || !c.external_campaign_id) {
    return {
      ok: true as const,
      demo: true as const,
      note: "Demo/local campaign — no Meta status sync.",
    };
  }
  const auth = await getDecryptedUserToken(accountId);
  if (!auth?.token) return { ok: false as const, error: "token_missing_or_expired" };

  const res = await graphGet<{
    id?: string;
    status?: string;
    effective_status?: string;
  }>(`/${c.external_campaign_id}`, auth.token, {
    fields: "id,status,effective_status,name",
  });
  if (!res.ok) return { ok: false as const, error: res.error.message };

  await sql(
    `update meta_ad_campaigns set
       effective_status=$3, last_synced_at=now(), updated_at=now()
     where account_id=$1 and id=$2::uuid`,
    [accountId, campaignId, res.data.effective_status || res.data.status || null],
  );
  return { ok: true as const, status: res.data };
}

/** Page token helper for lead form creative paths */
export async function getPageTokenForAccount(accountId: string, pageId: string) {
  const asset = await sqlOne<{ access_token_encrypted: string | null }>(
    `select access_token_encrypted from meta_ad_assets
     where account_id=$1 and asset_type='page' and external_id=$2`,
    [accountId, pageId],
  );
  if (asset?.access_token_encrypted) {
    return decryptMetaToken(asset.access_token_encrypted);
  }
  return null;
}
