import { afterEach, expect, it, vi } from "vitest";
import { PhoneSessionHub } from "../phone/session-hub";
import { joinTable, newTable } from "../table/model";
import { createSchema } from "../table/rules";
import tts from "./tts";

const digitalCode = "ABCDEF";
const otherCode = "JKMNPQ";
const physicalCode = "ABCD";
const physicalToken = "a".repeat(48);

function fixture() {
  const rules = createSchema.parse({}).rules;
  const table = newTable(digitalCode, rules);
  const other = newTable(otherCode, rules);
  const player = joinTable(table, { name: "Detective", suspectId: "S01" });
  table.status = other.status = "active";
  table.players.push({ ...player, bot: true, token: "b".repeat(32) });
  const tables = new Map([[digitalCode, table], [otherCode, other]]);
  const db = {
    prepare: (sql: string) => ({
      bind: (code: string) => ({
        first: async () => {
          if (sql.includes("digital_tables")) {
            return tables.has(code) ? { state: JSON.stringify(tables.get(code)) } : null;
          }
          return code === physicalCode ? { id: "physical", code, status: "active", host_token: physicalToken } : null;
        },
      }),
    }),
  } as unknown as D1Database;
  const entries = new Map<string, unknown>();
  const state = {
    storage: {
      get: async (key: string) => structuredClone(entries.get(key)),
      put: async (key: string, value: unknown) => { entries.set(key, structuredClone(value)); },
    },
  } as unknown as DurableObjectState;
  const env = {
    DB: db,
    ELEVENLABS_API_KEY: "unused-test-key",
    ELEVENLABS_INSPECTOR_VOICE_ID: "test-voice",
    PHONE_SESSION_HUB: {
      idFromName: (name: string) => name,
      get: () => ({ fetch: (url: string, init?: RequestInit) => hub.fetch(new Request(url, init)) }),
    },
  } as unknown as CloudflareBindings;
  let hub = new PhoneSessionHub(state, env);
  const cache = new Map<string, Response>();
  const match = vi.fn(async ({ url }: Request) => cache.get(url)?.clone());
  vi.stubGlobal("caches", {
    default: { match, put: async ({ url }: Request, response: Response) => { cache.set(url, response); } },
  });
  const upstream = vi.fn(async () => new Response("audio"));
  vi.stubGlobal("fetch", upstream);
  const request = (code: string, token?: string, text = "Inspector Brown is here.") =>
    tts.request("/tts", {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: JSON.stringify({ code, text, role: "inspector" }),
    }, env, { waitUntil() {}, passThroughOnException() {}, props: {} });

  return { table, other, player, request, match, upstream, hibernate: () => { hub = new PhoneSessionHub(state, env); } };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("authenticates digital and physical credentials before reading cached audio", async () => {
  const { table, other, player, request, match, upstream } = fixture();
  for (const token of [undefined, "wrong", other.hostToken, "b".repeat(32)]) {
    expect((await request(digitalCode, token)).status).toBe(403);
  }
  expect((await request(physicalCode, player.token)).status).toBe(403);
  expect(match).not.toHaveBeenCalled();
  expect(upstream).not.toHaveBeenCalled();

  const first = await request(digitalCode, table.hostToken);
  expect(first.status).toBe(200);
  expect(first.headers.get("Cache-Control")).toBe("private, no-store");
  expect(await first.text()).toBe("audio");
  expect((await request(digitalCode, player.token)).status).toBe(200);
  expect((await request(digitalCode)).status).toBe(403);
  expect(upstream).toHaveBeenCalledTimes(1);
  expect((await request(physicalCode, physicalToken)).status).toBe(200);
  expect(upstream).toHaveBeenCalledTimes(2);
  table.status = "closed";
  expect((await request(digitalCode, table.hostToken)).status).toBe(403);
});

it("shares a persisted minute limit across table members and resets it the next minute", async () => {
  const clock = vi.spyOn(Date, "now").mockReturnValue(60_000);
  const { table, player, request, upstream, hibernate } = fixture();
  const requests = Array.from({ length: 12 }, (_, i) =>
    request(digitalCode, i % 2 ? table.hostToken : player.token, `Line ${i}`));
  expect((await Promise.all(requests)).map(({ status }) => status)).toEqual(Array(12).fill(200));

  hibernate();
  const limited = await request(digitalCode, player.token, "Line 0");
  expect(limited.status).toBe(429);
  expect(limited.headers.get("Retry-After")).toBe("60");
  expect(limited.headers.get("Cache-Control")).toBe("private, no-store");
  expect(upstream).toHaveBeenCalledTimes(12);
  expect((await request(physicalCode, physicalToken)).status).toBe(200);

  clock.mockReturnValue(120_000);
  expect((await request(digitalCode, player.token)).status).toBe(200);
});

it("caps requests across all tables for the day and keeps provider error details private", async () => {
  const clock = vi.spyOn(Date, "now");
  const { table, other, request, upstream } = fixture();
  upstream.mockResolvedValueOnce(new Response("provider account details", { status: 400 }));
  clock.mockReturnValue(60_000);
  const error = await request(digitalCode, table.hostToken);
  expect(error.status).toBe(502);
  expect(await error.json()).toEqual({ error: "TTS request failed" });

  for (let i = 1; i < 200; i++) {
    clock.mockReturnValue((1 + Math.floor(i / 12)) * 60_000);
    expect((await request(digitalCode, table.hostToken)).status).toBe(200);
  }

  expect((await request(otherCode, other.hostToken)).status).toBe(429);
  clock.mockReturnValue(86_400_000);
  expect((await request(otherCode, other.hostToken)).status).toBe(200);
});
