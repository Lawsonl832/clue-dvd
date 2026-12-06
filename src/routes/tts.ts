import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { getSessionByCode, verifyHostToken } from "../phone/session-store";
import { audienceFor, TableError, type Table } from "../table/model";

const tts = new Hono<{ Bindings: CloudflareBindings }>();

const MAX_TTS_CHARS = 2000;

type TtsRole = "butler" | "inspector";

const getEnvVoiceId = (env: Record<string, string | undefined>, role: TtsRole): string | undefined => {
  if (role === "inspector") {
    return env.ELEVENLABS_INSPECTOR_VOICE_ID || env.INSPECTOR_VOICE_ID;
  }
  return env.ELEVENLABS_BUTLER_VOICE_ID || env.BUTLER_VOICE_ID;
};

const toHex = (buffer: ArrayBuffer) =>
  Array.from(new Uint8Array(buffer))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");

async function buildCacheKey(code: string, text: string, role: TtsRole, voiceId: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify([code, role, voiceId, text])),
  );
  return toHex(hash);
}

async function canNarrate(db: D1Database, code: string, token: string): Promise<boolean> {
  if (code.length === 4) {
    const session = await getSessionByCode(db, code);
    return !!session && session.status !== "closed" && await verifyHostToken(db, code, token);
  }
  const row = await db.prepare("SELECT state FROM digital_tables WHERE code = ?").bind(code).first<{ state: string }>();
  if (!row) return false;
  const table = JSON.parse(row.state) as Table;
  if (table.status !== "active" && table.status !== "finished") return false;
  try {
    return audienceFor(table, token).role !== "public";
  } catch (error) {
    if (error instanceof TableError && error.status === 403) return false;
    throw error;
  }
}

tts.use("/tts", async (c, next) => {
  await next();
  c.header("Cache-Control", "private, no-store");
});

tts.post("/tts", bodyLimit({ maxSize: 16_384 }), async (c) => {
  const token = /^Bearer ([0-9a-f]{32}|[0-9a-f]{48})$/i.exec(c.req.header("Authorization") ?? "")?.[1];
  if (!token) return c.json({ error: "Valid table authorization required" }, 403);

  const payload = await c.req.json().catch(() => null);
  const text = typeof payload?.text === "string" ? payload.text.trim() : "";
  const role = payload?.role === "inspector" ? "inspector" : "butler";
  const code = typeof payload?.code === "string" ? payload.code.toUpperCase() : "";
  if (!/^(?:[A-Z2-9]{4}|[A-Z2-9]{6})$/.test(code) || !await canNarrate(c.env.DB, code, token)) {
    return c.json({ error: "Valid table authorization required" }, 403);
  }

  if (!text) {
    return c.json({ error: "Missing text" }, 400);
  }
  if (text.length > MAX_TTS_CHARS) {
    return c.json({ error: "Text too long" }, 400);
  }

  const apiKey = c.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    return c.json({ error: "TTS not configured" }, 500);
  }

  const envVars = c.env as unknown as Record<string, string | undefined>;
  const voiceId = getEnvVoiceId(envVars, role);
  if (!voiceId) {
    return c.json({ error: "TTS voice not configured" }, 500);
  }

  const namespace = c.env.PHONE_SESSION_HUB;
  const limiter = namespace.get(namespace.idFromName("tts:limits"));
  const allowance = await limiter.fetch(`https://phone-session-hub/tts-limit?code=${code}`, { method: "POST" });
  if (!allowance.ok) return allowance;

  const cacheKey = await buildCacheKey(code, text, role, voiceId);
  const cacheUrl = new URL(c.req.url);
  cacheUrl.pathname = `/api/tts/${role}/${cacheKey}.mp3`;
  cacheUrl.search = "";
  const cacheRequest = new Request(cacheUrl.toString(), { method: "GET" });
  const cache = (caches as unknown as { default: Cache }).default;
  const cached = await cache.match(cacheRequest);
  if (cached) {
    return new Response(cached.body, { headers: { "Content-Type": "audio/mpeg" } });
  }

  const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/stream`, {
    method: "POST",
    headers: {
      "xi-api-key": apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text,
      model_id: "eleven_multilingual_v2",
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.8,
      },
    }),
  });

  if (!response.ok || !response.body) {
    return c.json({ error: "TTS request failed" }, 502);
  }

  const audioResponse = new Response(response.body, {
    headers: {
      "Content-Type": "audio/mpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });

  c.executionCtx.waitUntil(cache.put(cacheRequest, audioResponse.clone()));
  return new Response(audioResponse.body, { headers: { "Content-Type": "audio/mpeg" } });
});

export default tts;
