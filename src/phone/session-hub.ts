import { DigitalTableHub } from "../table/hub";
import { generateForRequest } from "../routes/scenarios";
import { getPlayerByToken, getSessionByCode, listEvents, listPlayers, verifyHostToken } from "./session-store";
import { sessionMessage } from "./session-view";
import type { PhoneEvent } from "./types";

type PhysicalSocket = { code: string; playerId: string | null; ready?: boolean; host?: boolean };
type PhysicalBroadcast = { type: "session" } | { type: "event"; event: PhoneEvent };
type TtsLimits = { day: number; dailyCount: number; minute: number; tables: Record<string, number> };
const TTS_TABLE_LIMIT = 12;
const TTS_DAILY_LIMIT = 200;

export class PhoneSessionHub implements DurableObject {
  private digital: DigitalTableHub;
  private pendingPhysicalEvents = Promise.resolve();

  constructor(private state: DurableObjectState, private env: CloudflareBindings) {
    this.digital = new DigitalTableHub(state, env.DB, async (themeId, onProgress) =>
      (await generateForRequest(env, { themeId }, onProgress, "table")).scenario);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/table/")) return this.digital.fetch(request);

    const code = url.searchParams.get("code") ?? "";
    if (url.pathname === "/tts-limit" && request.method === "POST") {
      return this.queuePhysicalEvents(() => this.reserveSpeech(code));
    }
    if (url.pathname === "/ws") return this.handleWebSocket(request, code);
    if (url.pathname === "/broadcast") {
      const message = await request.json<PhysicalBroadcast>();
      await this.queuePhysicalEvents(async () => {
        const sockets = this.state.getWebSockets("physical");
        if (message.type === "session") {
          const session = await getSessionByCode(this.env.DB, code);
          if (!session) return;
          const players = await listPlayers(this.env.DB, session.id);
          for (const socket of sockets) {
            const connection = socket.deserializeAttachment() as PhysicalSocket | null;
            if (connection?.ready) this.safeSend(socket, sessionMessage(session, players, connection.playerId));
          }
        } else {
          for (const socket of sockets) {
            const connection = socket.deserializeAttachment() as PhysicalSocket | null;
            if (connection?.host) this.safeSend(socket, message);
          }
        }
      });
      return new Response("ok");
    }
    return new Response("Not found", { status: 404 });
  }

  private async handleWebSocket(request: Request, code: string): Promise<Response> {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return new Response("Expected websocket upgrade", { status: 400 });
    }
    const session = await getSessionByCode(this.env.DB, code);
    if (!session) return new Response("Session not found", { status: 404 });

    const pair = new WebSocketPair();
    const server = pair[1];
    this.state.acceptWebSocket(server, ["physical"]);
    server.serializeAttachment({ code, playerId: null } satisfies PhysicalSocket);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  async alarm(): Promise<void> {
    await this.digital.alarm();
  }

  async webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    if (this.state.getTags(socket).includes("digital")) return this.digital.webSocketMessage(socket, raw);

    // Old sockets may survive a code update. Reconnect to bind a player.
    const connection = socket.deserializeAttachment() as PhysicalSocket | null;
    if (!connection) {
      socket.close(1012, "Reconnect to this session");
      return;
    }
    if (typeof raw !== "string" || raw.length > 1024) return;
    let message: { type?: string; lastEventId?: unknown; hostToken?: unknown; playerToken?: unknown } | null;
    try {
      message = JSON.parse(raw);
    } catch {
      return;
    }
    if (message?.type === "ping") this.safeSend(socket, { type: "pong" });
    if (message?.type !== "resume") return;

    const { lastEventId, hostToken, playerToken } = message;
    await this.queuePhysicalEvents(async () => {
      const session = await getSessionByCode(this.env.DB, connection.code);
      if (!session) return;
      const host = typeof hostToken === "string" && await verifyHostToken(this.env.DB, connection.code, hostToken);
      const player = typeof playerToken === "string" ? await getPlayerByToken(this.env.DB, session.id, playerToken) : null;
      const events = host ? await listEvents(this.env.DB, session.id, typeof lastEventId === "number" ? lastEventId : undefined) : [];
      const players = await listPlayers(this.env.DB, session.id);
      socket.serializeAttachment({ code: connection.code, playerId: player?.id ?? null, ready: true, host } satisfies PhysicalSocket);
      this.safeSend(socket, sessionMessage(session, players, player?.id));
      for (const event of events) this.safeSend(socket, { type: "event", event });
    });
  }

  private async reserveSpeech(code: string): Promise<Response> {
    const now = Date.now();
    const minute = Math.floor(now / 60_000);
    const day = Math.floor(now / 86_400_000);
    const storage = this.state.storage;
    const previous = await storage.get<TtsLimits>("tts:limits");
    const dailyCount = previous?.day === day ? previous.dailyCount : 0;
    const tables = previous?.minute === minute ? previous.tables : {};
    const tableCount = tables[code] ?? 0;
    if (dailyCount >= TTS_DAILY_LIMIT || tableCount >= TTS_TABLE_LIMIT) {
      const windowMs = dailyCount >= TTS_DAILY_LIMIT ? 86_400_000 : 60_000;
      return Response.json({ error: "Narration rate limit reached" }, {
        status: 429,
        headers: { "Retry-After": String(Math.ceil((windowMs - now % windowMs) / 1000)) },
      });
    }
    tables[code] = tableCount + 1;
    await storage.put("tts:limits", { day, dailyCount: dailyCount + 1, minute, tables } satisfies TtsLimits);
    return new Response(null, { status: 204 });
  }

  private queuePhysicalEvents<T>(operation: () => Promise<T>) {
    const next = this.pendingPhysicalEvents.then(operation);
    this.pendingPhysicalEvents = next.then(() => undefined, () => undefined);
    return next;
  }

  private safeSend(socket: WebSocket, message: unknown) {
    if (socket.readyState !== WebSocket.OPEN) return;
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // Another client disconnecting must not interrupt this broadcast.
    }
  }
}
