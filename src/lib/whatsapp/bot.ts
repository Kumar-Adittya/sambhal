import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getListings } from "@/lib/queries";
import { listProjects, listBrands } from "@/lib/brands";

export type BotConfig = {
  account_id: string;
  enabled: boolean;
  preferred_language: string;
  tone: string;
  greeting_style: string | null;
  business_introduction: string | null;
  brand_information: string | null;
  projects_context: string | null;
  business_location: string | null;
  escalation_rules: string | null;
  site_visit_instructions: string | null;
  contact_details: string | null;
  instruction_prompt: string | null;
  model_provider: string;
  model_name: string | null;
  max_tokens_per_reply: number;
  monthly_token_budget: number;
  tokens_used_month: number;
  token_period_ym: string | null;
  rate_limit_per_minute: number;
};

const DEFAULT_PROMPT = `You are a friendly real-estate enquiry assistant for an Indian property dealer.
Reply in the customer's language (Hindi, English, or Hinglish). Be warm and concise.
Never invent prices, availability, locations, or project details — only use provided inventory.
Ask clarifying questions about budget, locality, BHK, and timeline.
Offer to share microsite property links and help schedule site visits.
Escalate to a human agent when the customer asks for a person, negotiates aggressively, or you lack data.`;

export async function getBotConfig(accountId: string) {
  await ensureSeeded();
  let row = await sqlOne<BotConfig>(`select * from wa_bot_configs where account_id=$1`, [accountId]);
  if (!row) {
    await sql(
      `insert into wa_bot_configs (account_id, instruction_prompt) values ($1,$2)
       on conflict (account_id) do nothing`,
      [accountId, DEFAULT_PROMPT],
    );
    row = await sqlOne<BotConfig>(`select * from wa_bot_configs where account_id=$1`, [accountId]);
  }
  return row;
}

export async function updateBotConfig(
  accountId: string,
  patch: Partial<{
    enabled: boolean;
    preferred_language: string;
    tone: string;
    greeting_style: string | null;
    business_introduction: string | null;
    brand_information: string | null;
    projects_context: string | null;
    business_location: string | null;
    escalation_rules: string | null;
    site_visit_instructions: string | null;
    contact_details: string | null;
    instruction_prompt: string | null;
    model_name: string | null;
    max_tokens_per_reply: number;
    monthly_token_budget: number;
    rate_limit_per_minute: number;
  }>,
) {
  await ensureSeeded();
  await getBotConfig(accountId);
  if (patch.instruction_prompt && patch.instruction_prompt.length > 12000) {
    throw new Error("instruction_prompt_too_long");
  }
  return sqlOne<BotConfig>(
    `update wa_bot_configs set
       enabled=coalesce($2, enabled),
       preferred_language=coalesce($3, preferred_language),
       tone=coalesce($4, tone),
       greeting_style=coalesce($5, greeting_style),
       business_introduction=coalesce($6, business_introduction),
       brand_information=coalesce($7, brand_information),
       projects_context=coalesce($8, projects_context),
       business_location=coalesce($9, business_location),
       escalation_rules=coalesce($10, escalation_rules),
       site_visit_instructions=coalesce($11, site_visit_instructions),
       contact_details=coalesce($12, contact_details),
       instruction_prompt=coalesce($13, instruction_prompt),
       model_name=coalesce($14, model_name),
       max_tokens_per_reply=coalesce($15, max_tokens_per_reply),
       monthly_token_budget=coalesce($16, monthly_token_budget),
       rate_limit_per_minute=coalesce($17, rate_limit_per_minute),
       updated_at=now()
     where account_id=$1
     returning *`,
    [
      accountId,
      patch.enabled ?? null,
      patch.preferred_language ?? null,
      patch.tone ?? null,
      patch.greeting_style ?? null,
      patch.business_introduction ?? null,
      patch.brand_information ?? null,
      patch.projects_context ?? null,
      patch.business_location ?? null,
      patch.escalation_rules ?? null,
      patch.site_visit_instructions ?? null,
      patch.contact_details ?? null,
      patch.instruction_prompt ?? null,
      patch.model_name ?? null,
      patch.max_tokens_per_reply ?? null,
      patch.monthly_token_budget ?? null,
      patch.rate_limit_per_minute ?? null,
    ],
  );
}

function detectLanguage(text: string): "hi" | "en" | "hinglish" {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hinglishHints =
    /\b(hai|kya|mujhe|chahiye|bhk|flat|ghar|kitna|price|budget|visit)\b/i.test(text);
  if (hasDevanagari) return "hi";
  if (hinglishHints) return "hinglish";
  return "en";
}

function wantsHuman(text: string) {
  return /\b(agent|human|person|call me|talk to|representative|insan|insaan|agent se|baat kar)\b/i.test(
    text,
  );
}

async function inventoryContext(accountId: string, accountSlug: string) {
  const [listings, projects, brands] = await Promise.all([
    getListings(accountId, { activeOnly: true }),
    listProjects(accountId),
    listBrands(accountId),
  ]);
  const brandLines = brands
    .slice(0, 8)
    .map((b) => `- Brand: ${b.name} (${b.slug})`)
    .join("\n");
  const projectLines = projects
    .slice(0, 12)
    .map(
      (p) =>
        `- Project: ${p.name} | ${p.city || ""} ${p.locality || ""} | ${p.status} | published=${p.published}`,
    )
    .join("\n");
  const listingLines = listings
    .slice(0, 25)
    .map((l) => {
      const url = `/site/${accountSlug}/property/${l.id}`;
      return `- ${l.property_code}: ${l.title} | ${l.bhk || "?"}BHK | ${l.locality}, ${l.city} | ₹${l.price} | ${l.availability} | ${url}`;
    })
    .join("\n");
  return { brandLines, projectLines, listingLines, listingCount: listings.length };
}

/** Heuristic demo reply when OPENAI_API_KEY is absent — never invents inventory. */
function demoReply(input: {
  language: string;
  customerText: string;
  inventory: Awaited<ReturnType<typeof inventoryContext>>;
  config: BotConfig;
  escalate: boolean;
}) {
  if (input.escalate) {
    if (input.language === "hi") {
      return "Zaroor — main aapko hamare agent se connect kar raha/rahi hoon. Thoda intezaar kijiye 🙂";
    }
    return "Sure — connecting you with a human agent now. Please hold on 🙂";
  }

  const sample = input.inventory.listingLines.split("\n").filter(Boolean).slice(0, 3).join("\n");
  const intro =
    input.config.business_introduction ||
    "Thanks for reaching out! I can help with property enquiries.";

  if (input.language === "hi") {
    return `${intro}\n\nMere paas ${input.inventory.listingCount} active listings hain. Kuch options:\n${sample || "Abhi koi listing share karne layak nahi — agent se baat karein."}\n\nAapka budget aur preferred locality bataiye? Site visit schedule kar sakte hain 🏠`;
  }
  if (input.language === "hinglish") {
    return `${intro}\n\nMere paas ${input.inventory.listingCount} active properties hain. Examples:\n${sample || "Inventory update pending — human agent help karega."}\n\nBudget aur locality share kariye, main match suggest karunga/karungi. Visit bhi book kar sakte hain ✨`;
  }
  return `${intro}\n\nI can share accurate inventory only. Here are up to 3 current listings:\n${sample || "No active listings available to share right now."}\n\nShare your budget and preferred locality, and I can help schedule a site visit.`;
}

async function callOpenAI(system: string, user: string, model: string, maxTokens: number) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return null;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model || "gpt-4o-mini",
      temperature: 0.4,
      max_tokens: maxTokens,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`openai_error:${res.status}:${err.slice(0, 200)}`);
  }
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  return {
    text: data.choices?.[0]?.message?.content?.trim() || "",
    prompt_tokens: data.usage?.prompt_tokens || 0,
    completion_tokens: data.usage?.completion_tokens || 0,
  };
}

export async function generateBotReply(input: {
  accountId: string;
  accountSlug: string;
  conversationId: string;
  leadId?: string | null;
  customerText: string;
  recentMessages?: { direction: string; body: string }[];
}) {
  await ensureSeeded();
  const config = await getBotConfig(input.accountId);
  if (!config?.enabled) {
    return { ok: false as const, reason: "bot_disabled" as const };
  }

  const period = new Date().toISOString().slice(0, 7);
  if (config.token_period_ym !== period) {
    await sql(
      `update wa_bot_configs set tokens_used_month=0, token_period_ym=$2 where account_id=$1`,
      [input.accountId, period],
    );
    config.tokens_used_month = 0;
    config.token_period_ym = period;
  }
  if (config.tokens_used_month >= config.monthly_token_budget) {
    return { ok: false as const, reason: "token_budget_exceeded" as const };
  }

  const recent = await sqlOne<{ c: number }>(
    `select count(*)::int as c from wa_bot_logs
     where account_id=$1 and created_at > now() - interval '1 minute'`,
    [input.accountId],
  );
  if ((recent?.c || 0) >= (config.rate_limit_per_minute || 20)) {
    return { ok: false as const, reason: "rate_limited" as const };
  }

  const language =
    config.preferred_language === "auto"
      ? detectLanguage(input.customerText)
      : (config.preferred_language as "hi" | "en" | "hinglish");
  const escalate = wantsHuman(input.customerText);
  const inventory = await inventoryContext(input.accountId, input.accountSlug);

  const system = [
    config.instruction_prompt || DEFAULT_PROMPT,
    `Tone: ${config.tone}`,
    config.greeting_style ? `Greeting style: ${config.greeting_style}` : "",
    config.business_introduction ? `Business: ${config.business_introduction}` : "",
    config.brand_information ? `Brands: ${config.brand_information}` : "",
    config.projects_context ? `Projects notes: ${config.projects_context}` : "",
    config.business_location ? `Location: ${config.business_location}` : "",
    config.escalation_rules ? `Escalation: ${config.escalation_rules}` : "",
    config.site_visit_instructions ? `Site visits: ${config.site_visit_instructions}` : "",
    config.contact_details ? `Contact: ${config.contact_details}` : "",
    `Preferred reply language: ${language}`,
    "INVENTORY (source of truth):",
    inventory.brandLines,
    inventory.projectLines,
    inventory.listingLines || "(no active listings)",
  ]
    .filter(Boolean)
    .join("\n");

  const history = (input.recentMessages || [])
    .slice(-8)
    .map((m) => `${m.direction}: ${m.body}`)
    .join("\n");
  const userMsg = `${history ? `Recent conversation:\n${history}\n\n` : ""}Customer: ${input.customerText}`;

  let replyText = "";
  let promptTokens = 0;
  let completionTokens = 0;
  let modelUsed = config.model_name || "demo-heuristic";
  let simulated = true;

  try {
    const llm = await callOpenAI(
      system,
      userMsg,
      config.model_name || "gpt-4o-mini",
      config.max_tokens_per_reply || 400,
    );
    if (llm?.text) {
      replyText = llm.text;
      promptTokens = llm.prompt_tokens;
      completionTokens = llm.completion_tokens;
      modelUsed = config.model_name || "gpt-4o-mini";
      simulated = false;
    }
  } catch (err) {
    await sql(
      `insert into wa_bot_logs
         (account_id, conversation_id, lead_id, direction, language, body, meta)
       values ($1,$2,$3,'system',$4,$5,$6::jsonb)`,
      [
        input.accountId,
        input.conversationId,
        input.leadId ?? null,
        language,
        "openai_failed",
        JSON.stringify({ error: String(err) }),
      ],
    );
  }

  if (!replyText) {
    replyText = demoReply({
      language,
      customerText: input.customerText,
      inventory,
      config,
      escalate,
    });
    promptTokens = Math.ceil(system.length / 4);
    completionTokens = Math.ceil(replyText.length / 4);
  }

  const used = promptTokens + completionTokens;
  await sql(
    `update wa_bot_configs set tokens_used_month=tokens_used_month+$2, token_period_ym=$3 where account_id=$1`,
    [input.accountId, used, period],
  );

  await sql(
    `insert into wa_bot_logs
       (account_id, conversation_id, lead_id, direction, language,
        prompt_tokens, completion_tokens, model_name, body, meta)
     values ($1,$2,$3,'outbound',$4,$5,$6,$7,$8,$9::jsonb)`,
    [
      input.accountId,
      input.conversationId,
      input.leadId ?? null,
      language,
      promptTokens,
      completionTokens,
      modelUsed,
      replyText,
      JSON.stringify({ simulated, escalate }),
    ],
  );

  return {
    ok: true as const,
    text: replyText,
    language,
    escalate,
    simulated,
    tokens: used,
  };
}

export async function conversationAllowsBot(accountId: string, conversationId: string) {
  await ensureSeeded();
  const conv = await sqlOne<{ control_mode: string | null; status: string }>(
    `select control_mode, status from conversations where account_id=$1 and id=$2`,
    [accountId, conversationId],
  );
  if (!conv) return false;
  if (conv.control_mode === "HUMAN_TAKEOVER") return false;
  if (conv.status === "human") return false;
  return true;
}
