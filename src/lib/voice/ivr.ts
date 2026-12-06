import { ensureSeeded, sql, sqlOne } from "@/lib/db";
import { getVoiceProvider } from "@/lib/voice/provider";

export type IvrNodeType =
  | "start"
  | "play_audio"
  | "tts"
  | "collect_dtmf"
  | "branch"
  | "transfer"
  | "end";

export type IvrNode = {
  id: string;
  type: IvrNodeType;
  label?: string;
  data?: Record<string, unknown>;
};

export type IvrFlowDefinition = {
  nodes: IvrNode[];
  edges: { id: string; from: string; to: string; condition?: string }[];
};

export function validateIvrFlow(
  definition: IvrFlowDefinition,
  providerId = "mock",
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const features = getVoiceProvider(providerId).getSupportedFeatures();
  if (!features.ivr) errors.push("Provider does not support IVR");

  if (!definition.nodes?.length) errors.push("Flow has no nodes");
  const starts = definition.nodes.filter((n) => n.type === "start");
  if (starts.length !== 1) errors.push("Flow must have exactly one start node");
  const ends = definition.nodes.filter((n) => n.type === "end");
  if (!ends.length) errors.push("Flow must have at least one end node");

  const ids = new Set(definition.nodes.map((n) => n.id));
  for (const edge of definition.edges || []) {
    if (!ids.has(edge.from) || !ids.has(edge.to)) {
      errors.push(`Edge ${edge.id} references missing node`);
    }
  }

  for (const node of definition.nodes) {
    if (node.type === "tts" && !features.tts) {
      errors.push(`Node ${node.id}: TTS not supported by provider`);
    }
    if (node.type === "collect_dtmf" && !features.dtmf) {
      errors.push(`Node ${node.id}: DTMF not supported by provider`);
    }
    if (node.type === "transfer" && !features.transfer) {
      errors.push(`Node ${node.id}: Transfer not supported by provider`);
    }
    if (node.type === "play_audio" && !node.data?.audioUrl && !node.data?.storageKey) {
      errors.push(`Node ${node.id}: play_audio requires audioUrl or storageKey`);
    }
  }

  return { ok: errors.length === 0, errors };
}

export async function upsertIvrFlow(
  accountId: string,
  input: { id?: string; name: string; definition: IvrFlowDefinition; providerId?: string },
) {
  await ensureSeeded();
  const validation = validateIvrFlow(input.definition, input.providerId || "mock");
  const status = validation.ok ? "validated" : "draft";
  if (input.id) {
    await sql(
      `update voice_ivr_flows set
         name = $3, definition = $4::jsonb, status = $5,
         validation_errors = $6::jsonb, updated_at = now()
       where account_id = $1 and id = $2`,
      [
        accountId,
        input.id,
        input.name,
        JSON.stringify(input.definition),
        status,
        JSON.stringify(validation.errors),
      ],
    );
    return sqlOne(`select * from voice_ivr_flows where account_id = $1 and id = $2`, [
      accountId,
      input.id,
    ]);
  }
  return sqlOne(
    `insert into voice_ivr_flows (account_id, name, definition, status, validation_errors)
     values ($1,$2,$3::jsonb,$4,$5::jsonb)
     returning *`,
    [
      accountId,
      input.name,
      JSON.stringify(input.definition),
      status,
      JSON.stringify(validation.errors),
    ],
  );
}

export async function listIvrFlows(accountId: string) {
  await ensureSeeded();
  return sql(
    `select id, name, status, validation_errors, updated_at from voice_ivr_flows
     where account_id = $1 order by updated_at desc limit 50`,
    [accountId],
  );
}
