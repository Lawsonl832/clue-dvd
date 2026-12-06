import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod/v4";
import { generateForRequest } from "../routes/scenarios";
import { DEFAULT_AI_MYSTERY_MODEL } from "./ai-mystery-provider";
import { generateWithinBudget, takeCachedMystery } from "./ai-spend-guard";

const migration = readFileSync(new URL("../../migrations/0012_ai_spend_guard.sql", import.meta.url), "utf8");
const savedCases = [
  "SCN-V2-1007-mxapfejm", "SCN-V2-101-mxaperub", "SCN-V2-202-mxap0tvr",
].map((name) => JSON.parse(readFileSync(new URL(`../../deploy/mysteries/${name}.json`, import.meta.url), "utf8")));

let sqlite;
let db;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  sqlite.exec(migration);
  db = { prepare: (sql) => ({ bind: (...values) => {
    const stmt = sqlite.prepare(sql);
    const params = Object.fromEntries(values.map((value, index) => [`?${index + 1}`, value]));
    return {
      run: async () => ({ meta: { changes: stmt.run(params).changes } }),
      first: async (column) => stmt.get(params)?.[column] ?? null,
    };
  } }) };
});
afterEach(() => sqlite.close());

const balance = () => ({ ...sqlite.prepare("SELECT spent_microdollars, reserved_microdollars FROM ai_spend_budget").get() });
const live = { AI_LIVE_GENERATION: "on", AI_SPEND_CAP_CENTS: "300" };
const toolCall = {
  stage: "renderer", system: "system", prompt: "prompt", toolName: "submit",
  toolDescription: "submit", inputSchema: { type: "object" }, outputSchema: z.object({ ok: z.boolean() }),
  maxTokens: 500,
};
const modelPayload = {
  content: [{ type: "tool_use", name: "submit", input: { ok: true } }],
  usage: { input_tokens: 1_000, output_tokens: 200 },
};

function bindingRuntime(run) {
  return { model: DEFAULT_AI_MYSTERY_MODEL, gatewayId: "default", ai: { run } };
}

describe("D1 AI spend guard", () => {
  it("counts pre-generation, denies concurrent reservations beyond the cap, and settles usage", async () => {
    const run = vi.fn(async () => modelPayload);
    const runtime = bindingRuntime(run);
    const generate = vi.fn(async (provider) => {
      await provider({ ...toolCall, runtime });
      await provider({ ...toolCall, stage: "revision", runtime });
      return savedCases[0];
    });
    expect(balance()).toEqual({ spent_microdollars: 640_000, reserved_microdollars: 0 });
    const out = await Promise.all(Array.from({ length: 5 }, () =>
      generateWithinBudget(db, { ...live, AI_SPEND_CAP_CENTS: "500" }, runtime, generate)));
    expect(out.filter(Boolean)).toHaveLength(3);
    expect(run).toHaveBeenCalledTimes(6);
    expect(balance()).toEqual({ spent_microdollars: 766_000, reserved_microdollars: 0 });
  });

  it("denies new attempts when additional repair costs would exceed the cap", async () => {
    sqlite.exec("UPDATE ai_spend_budget SET spent_microdollars = 2350000");
    const run = vi.fn(async () => ({}));
    const runtime = bindingRuntime(run);
    const generate = async (provider) => {
      await provider({ ...toolCall, prompt: "a".repeat(70_000), runtime });
      throw new Error("unreachable");
    };
    expect(await generateWithinBudget(db, live, runtime, generate)).toBeNull();
    expect(run).not.toHaveBeenCalled();
    expect(balance()).toEqual({ spent_microdollars: 2_350_000, reserved_microdollars: 0 });
  });

  it("keeps the allowance for an ambiguous failed call and never retries a paid transport", async () => {
    const run = vi.fn(async () => { throw new Error("possibly billed"); });
    const runtime = { ...bindingRuntime(run), accountId: "test", gatewayToken: "test", anthropicApiKey: "test" };
    const fetchImpl = vi.fn();
    const generate = (provider) => provider({ ...toolCall, runtime, fetchImpl });
    expect(await generateWithinBudget(db, live, runtime, generate)).toBeNull();
    expect(run).toHaveBeenCalledOnce();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(balance().spent_microdollars).toBeGreaterThan(640_000);
    expect(balance().reserved_microdollars).toBe(0);
  });

  it("uses the full allowance when a successful response omits usage", async () => {
    const run = vi.fn(async () => ({ content: modelPayload.content }));
    const runtime = bindingRuntime(run);
    const generated = await generateWithinBudget(db, live, runtime, async (provider) => {
      await provider({ ...toolCall, runtime });
      return savedCases[0];
    });
    expect(generated).toBe(savedCases[0]);
    expect(run).toHaveBeenCalledOnce();
    expect(balance().spent_microdollars).toBeGreaterThan(640_000);
    expect(balance().reserved_microdollars).toBe(0);
  });

  it("rotates the private seed cases with AI off, keeps them out of public generation, and falls back to DEV01", async () => {
    for (const item of savedCases) {
      sqlite.prepare("INSERT INTO cached_ai_mysteries (id, audience, scenario_json) VALUES (?, 'table', ?)")
        .run(item.id, JSON.stringify(item));
    }
    const run = vi.fn();
    const env = { DB: db, AI_LIVE_GENERATION: "off", AI: { run } };
    const progress = vi.fn();
    const start = () => generateForRequest(env, { themeId: "AI01" }, progress, "table");
    const round = await Promise.all([start(), start(), start()]);
    expect(round.map(({ scenario }) => scenario.metadata.seed)).toEqual(savedCases.map(({ metadata }) => metadata.seed));
    expect(round.map(({ scenario }) => scenario.id)).not.toContain(savedCases[0].id);
    expect((await start()).scenario.metadata.seed).toBe(savedCases[0].metadata.seed);
    expect(progress).toHaveBeenCalledTimes(4);
    expect(progress).toHaveBeenCalledWith(expect.objectContaining({ stage: "complete", progress: 100 }));
    expect((await generateForRequest(env, { themeId: "AI01" })).scenario.theme.id).toBe("DEV01");
    expect((await generateForRequest({ ...env, ...live, AI_SPEND_CAP_CENTS: "64" }, { themeId: "AI01" }, undefined, "table"))
      .scenario.theme.id).toBe("AI01");
    expect(run).not.toHaveBeenCalled();
    expect(balance()).toEqual({ spent_microdollars: 640_000, reserved_microdollars: 0 });

    const excluded = savedCases.slice(0, 2).map(({ solution }) => solution.suspectId);
    expect((await takeCachedMystery(db, "table", { excludeSuspects: excluded })).solution).toEqual(savedCases[2].solution);
  });
});
