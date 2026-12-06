import type { GeneratedScenario, GenerateCampaignRequest } from "../types/campaign";
import { callStructured, DEFAULT_AI_MYSTERY_MODEL, type MysteryProviderRuntime } from "./ai-mystery-provider";

export type MysteryAudience = "public" | "table";
type StructuredCaller = typeof callStructured;

const HARD_CAP_CENTS = 300;
const INITIAL_HOLD = 650_000;

export async function generateWithinBudget(
  db: D1Database,
  env: Record<string, unknown>,
  runtime: MysteryProviderRuntime,
  generate: (provider: StructuredCaller) => Promise<GeneratedScenario>,
): Promise<GeneratedScenario | null> {
  if (env.AI_LIVE_GENERATION !== "on" || runtime.model !== DEFAULT_AI_MYSTERY_MODEL) return null;
  const usesGateway = !!(runtime.ai || (runtime.accountId && runtime.gatewayToken));
  if (!usesGateway && !runtime.anthropicApiKey) return null;
  const fee = usesGateway ? 1.05 : 1;
  const cap = Number(env.AI_SPEND_CAP_CENTS ?? HARD_CAP_CENTS);
  if (!Number.isInteger(cap) || cap <= 0) return null;
  const capMicrodollars = Math.min(cap, HARD_CAP_CENTS) * 10_000;

  const reserve = async (amount: number) => {
    const result = await db.prepare(`
      UPDATE ai_spend_budget
      SET reserved_microdollars = reserved_microdollars + ?1
      WHERE id = 1 AND spent_microdollars + reserved_microdollars + ?1 <= ?2
    `).bind(amount, capMicrodollars).run();
    return result.meta.changes === 1;
  };
  if (!await reserve(INITIAL_HOLD)) return null;

  let held = INITIAL_HOLD;
  let spent = 0;
  // The engine invokes its provider sequentially, including individual repairs.
  const provider: StructuredCaller = async (params) => {
    const input = JSON.stringify([params.system, params.prompt, params.toolName, params.toolDescription, params.inputSchema]);
    // One token per UTF-8 byte, with room for the provider's message/tool framing.
    const inputLimit = new TextEncoder().encode(input).length + 2_048;
    const cost = (inputTokens: number, outputTokens: number) =>
      Math.ceil((10 * inputTokens + 50 * outputTokens) * fee);
    const maximum = cost(inputLimit, params.maxTokens);
    const additional = spent + maximum - held;
    if (additional > 0) {
      if (!await reserve(additional)) throw new Error("AI spend limit reached.");
      held += additional;
    }

    // Retain the full allowance if the transport fails or omits usage.
    spent += maximum;
    const result = await callStructured({ ...params, runtime, singleAttempt: true });
    const { inputTokens, outputTokens } = result.usage ?? {};
    if (typeof inputTokens === "number" && Number.isSafeInteger(inputTokens) && inputTokens >= 0 &&
        typeof outputTokens === "number" && Number.isSafeInteger(outputTokens) && outputTokens >= 0) {
      spent += cost(inputTokens, outputTokens) - maximum;
    }
    return result;
  };

  try {
    return await generate(provider);
  } catch {
    return null;
  } finally {
    // If settlement fails or the isolate stops, the hold remains and counts
    // against the cap. Retrying an ambiguous settlement could release it twice.
    await db.prepare(`
      UPDATE ai_spend_budget
      SET spent_microdollars = spent_microdollars + ?1, reserved_microdollars = reserved_microdollars - ?2
      WHERE id = 1
    `).bind(spent, held).run();
  }
}

export async function saveCachedMystery(db: D1Database, audience: MysteryAudience, scenario: GeneratedScenario) {
  await db.prepare(`
    INSERT INTO cached_ai_mysteries (id, audience, scenario_json, last_used)
    VALUES (?1, ?2, ?3, (SELECT COALESCE(MAX(last_used), 0) + 1 FROM cached_ai_mysteries WHERE audience = ?2))
    ON CONFLICT (id) DO NOTHING
  `).bind(crypto.randomUUID(), audience, JSON.stringify(scenario)).run();
}

export async function takeCachedMystery(db: D1Database, audience: MysteryAudience, request: GenerateCampaignRequest) {
  // Choose and mark a case in one write. A monotonic sequence keeps ordering
  // distinct even when concurrent requests arrive within the same millisecond.
  const scenarioJson = await db.prepare(`
    UPDATE cached_ai_mysteries
    SET last_used = (SELECT MAX(last_used) + 1 FROM cached_ai_mysteries WHERE audience = ?1)
    WHERE id = (
      SELECT id FROM cached_ai_mysteries
      WHERE audience = ?1
        AND json_extract(scenario_json, '$.solution.suspectId') NOT IN (SELECT value FROM json_each(?2))
        AND json_extract(scenario_json, '$.solution.itemId') NOT IN (SELECT value FROM json_each(?3))
        AND json_extract(scenario_json, '$.solution.locationId') NOT IN (SELECT value FROM json_each(?4))
        AND json_extract(scenario_json, '$.solution.timeId') NOT IN (SELECT value FROM json_each(?5))
      ORDER BY
        CASE WHEN json_extract(scenario_json, '$.metadata.mysterySignature') IN (SELECT value FROM json_each(?6))
          THEN 1 ELSE 0 END,
        last_used, id
      LIMIT 1
    )
    RETURNING scenario_json
  `).bind(audience,
    JSON.stringify(request.excludeSuspects ?? []), JSON.stringify(request.excludeItems ?? []),
    JSON.stringify(request.excludeLocations ?? []), JSON.stringify(request.excludeTimes ?? []),
    JSON.stringify(request.recentMysterySignatures ?? []),
  ).first<string>("scenario_json");
  if (!scenarioJson) return null;
  const scenario: GeneratedScenario = JSON.parse(scenarioJson);
  return { ...scenario, id: crypto.randomUUID() };
}
