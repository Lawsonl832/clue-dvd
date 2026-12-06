import { z } from "zod";
import { generateSessionCode } from "../phone/utils";
import type { GeneratedScenario } from "../types/campaign";
import type { MysteryProgressEvent } from "../services/ai-mystery-engine";
import { chooseBotCommand, DEFAULT_BOT_DELAYS, pickDelay, type BotDelays, type BotView } from "./bots";
import {
  addBot, advanceCaseClock, advanceDisproof, applyCommand, audienceFor, configureGeneratedCase, joinTable, newTable,
  nextCaseAlarm, nextDisproofAlarm, nextMomentAlarm, removeBot, restorePendingMoments, snapshot, TableError,
} from "./model";
import type { Audience, TableEvent, Table } from "./model";
import { addBotSchema, commandSchema, createSchema, joinSchema, removeBotSchema, themeId, type Command } from "./rules";

type TableSocket = { code: string; hubCode?: string; audience: Audience | null };
type StoredTable = { revision: number; state: string };
type BotSchedule = {
  turnKey: string | null;
  turnAt: number | null;
  ackDue: Record<string, number>;
};

export interface HubOptions {
  botDelays?: BotDelays;
  now?: () => number;
}

const CODE_STORAGE_KEY = "digital:code";
const BOT_SCHEDULE_KEY = "digital:botSchedule";
const RECOVERY_DELAY = 5_000;
export const TABLE_IDLE_MS = 6 * 60 * 60 * 1000;

const socketMessage = z.discriminatedUnion("type", [
  z.object({ type: z.literal("subscribe"), token: z.string().min(1).max(64).optional() }).strict(),
  z.object({ type: z.literal("ping") }).strict(),
]);
const startSchema = z.object({ themeId: themeId.optional() }).strict();

function json(value: unknown, status = 200): Response {
  return Response.json(value, { status, headers: { "Cache-Control": "no-store" } });
}

function readBearer(request: Request): string | null {
  const header = request.headers.get("Authorization");
  if (header === null) return null;
  const token = /^Bearer ([0-9a-f]{32}|[0-9a-f]{48})$/i.exec(header)?.[1];
  if (!token) throw new TableError(403, "Invalid table token");
  return token;
}

function send(socket: WebSocket, message: unknown) {
  if (socket.readyState !== WebSocket.OPEN) return;
  try {
    socket.send(JSON.stringify(message));
  } catch {
    // A disconnected client can recover from the authoritative snapshot.
  }
}

export class DigitalTableHub {
  private pending = Promise.resolve();
  private tableCode: string | null = null;

  constructor(private state: DurableObjectState, private db: D1Database,
    private generateCase: (themeId: string, onProgress: (event: MysteryProgressEvent) => void) => Promise<GeneratedScenario>,
    private options: HubOptions = {}) {}

  private now() {
    return (this.options.now ?? Date.now)();
  }

  private delays() {
    return this.options.botDelays ?? DEFAULT_BOT_DELAYS;
  }

  private async rememberCode(code: string) {
    if (this.tableCode === code) return;
    await this.state.storage?.put(CODE_STORAGE_KEY, code);
    this.tableCode = code;
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.pending.then(operation);
    this.pending = next.then(() => undefined, () => undefined);
    return next;
  }

  fetch(request: Request): Promise<Response> {
    return this.enqueue(async () => {
      try {
        return await this.handleRequest(request);
      } catch (error) {
        if (error instanceof TableError) return json({ error: error.message }, error.status);
        if (error instanceof z.ZodError) return json({ error: "Invalid payload", issues: error.issues }, 400);
        throw error;
      }
    });
  }

  private async load(code: string) {
    const row = await this.db.prepare("SELECT revision, state FROM digital_tables WHERE hub_code = ?")
      .bind(code).first<StoredTable>();
    if (!row) throw new TableError(404, "Table not found");
    const table = JSON.parse(row.state) as Table;
    restorePendingMoments(table);
    return { revision: row.revision, table };
  }

  private async save(table: Table, revision: number) {
    const result = await this.db.prepare(
      "UPDATE digital_tables SET state = ?, revision = revision + 1 WHERE code = ? AND revision = ?"
    ).bind(JSON.stringify(table), table.code, revision).run();
    if (result.meta.changes !== 1) throw new TableError(409, "The table changed. Refresh and retry");
  }

  private async loadCurrent(code: string) {
    const { table, revision } = await this.load(code);
    if (table.status !== "lobby" && table.status !== "active") return { table, revision };
    const now = this.now();
    const expired = table.lastActivityAt !== undefined && now >= table.lastActivityAt + TABLE_IDLE_MS;
    // Older saves have no activity timestamp. Start their idle window on first access.
    const head = table.moments?.[0];
    const momentsChanged = !expired && !!head && head.kind !== "turn-in" &&
      now >= (nextMomentAlarm(table) ?? now) && advanceCaseClock(table, now);
    if (table.lastActivityAt === undefined) {
      table.lastActivityAt = now;
    } else if (expired) {
      applyCommand(table, { role: "host" }, { type: "close" }, now);
      table.version++;
    } else if (momentsChanged) {
      table.version++;
    } else {
      return { table, revision };
    }
    await this.rememberCode(code);
    await this.save(table, revision);
    if (expired || momentsChanged) this.publish(table, null);
    await this.syncAlarm(table);
    return { table, revision: revision + 1 };
  }

  private async handleRequest(request: Request) {
    const [, , code, action, hubCode = code] = new URL(request.url).pathname.split("/");
    if (action === "create" && request.method === "POST") {
      const { rules } = createSchema.parse(await request.json().catch(() => null));
      const table = newTable(code, rules);
      table.lastActivityAt = this.now();
      const result = await this.db.prepare(
        `INSERT INTO digital_tables (code, revision, state)
         SELECT ?, 1, ? WHERE NOT EXISTS (SELECT 1 FROM digital_table_codes WHERE code = ?)
         ON CONFLICT(code) DO NOTHING`
      ).bind(code, JSON.stringify(table), code).run();
      if (result.meta.changes === 0) return json({ error: "Table code already in use" }, 409);
      await this.rememberCode(code);
      await this.syncAlarm(table);
      return json({ ...snapshot(table, { role: "host" }), hostToken: table.hostToken }, 201);
    }
    const { table, revision } = await this.loadCurrent(hubCode);
    await this.rememberCode(hubCode);
    if (action === "ws" && request.method === "GET") return this.upgrade(request, code, hubCode);

    const audience = audienceFor(table, readBearer(request));
    if (code !== table.code && (audience.role === "public" || action === "join")) {
      throw new TableError(404, "Table not found");
    }
    if (action === "rotate-code" && request.method === "POST") {
      if (audience.role !== "host") throw new TableError(403, "Host authorization required");
      if (code !== table.code) return json(snapshot(table, audience));
      if (table.status !== "lobby") throw new TableError(409, "Only lobby codes can be changed");
      return this.rotateCode(table, revision, audience);
    }
    if (!action && request.method === "GET") return json(snapshot(table, audience));
    if (action === "board" && request.method === "GET") {
      if (audience.role === "public") throw new TableError(403, "Table authorization required");
      if (table.status !== "active") throw new TableError(404, "Board unavailable");
      const encoded = await this.db.prepare("SELECT jpeg_base64 FROM private_board WHERE id = 1")
        .first<string>("jpeg_base64");
      if (!encoded) throw new TableError(404, "Board unavailable");
      const decoded = atob(encoded);
      const image = new Uint8Array(decoded.length);
      for (let offset = 0; offset < decoded.length; offset++) image[offset] = decoded.charCodeAt(offset);
      return new Response(image, {
        headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store" },
      });
    }


    if (action === "join" && request.method === "POST") {
      const player = joinTable(table, joinSchema.parse(await request.json().catch(() => null)));
      table.lastActivityAt = this.now();
      table.version++;
      await this.save(table, revision);
      this.publish(table, null);
      await this.syncAlarm(table);
      return json({ ...snapshot(table, { role: "player", playerId: player.id }), playerToken: player.token }, 201);
    }

    if (action === "add-bot" && request.method === "POST") {
      if (audience.role !== "host") throw new TableError(403, "Host authorization required");
      const raw = await request.text();
      let payload: unknown = {};
      if (raw.trim()) {
        try { payload = JSON.parse(raw); } catch { throw new TableError(400, "Expected a JSON object"); }
      }
      const parsed = addBotSchema.parse(payload);
      addBot(table, parsed);
      table.lastActivityAt = this.now();
      table.version++;
      await this.save(table, revision);
      this.publish(table, null);
      await this.syncAlarm(table);
      return json(snapshot(table, audience), 201);
    }

    if (action === "remove-bot" && request.method === "POST") {
      if (audience.role !== "host") throw new TableError(403, "Host authorization required");
      const { playerId } = removeBotSchema.parse(await request.json().catch(() => null));
      removeBot(table, playerId);
      table.lastActivityAt = this.now();
      table.version++;
      await this.save(table, revision);
      this.publish(table, null);
      await this.syncAlarm(table);
      return json(snapshot(table, audience));
    }

    const body = action === "close" || action === "leave" ? {} : await request.json().catch(() => null);
    if (body === null || typeof body !== "object" || Array.isArray(body)) throw new TableError(400, "Expected a JSON object");
    let command: Command;
    if (action === "start") {
      if (audience.role !== "host") throw new TableError(403, "Host authorization required");
      if (table.status !== "lobby" || table.players.length < table.rules.minPlayers) {
        throw new TableError(409, "The table must be in the lobby with enough detectives to start");
      }
      if (!table.players.some((entry) => !entry.bot)) {
        throw new TableError(409, "At least one human detective is required");
      }
      const requestedTheme = startSchema.parse(body).themeId ?? table.startRequest?.themeId ?? "AI01";
      try {
        this.publishCaseProgress(table.code, {
          stage: "occasion", message: "Preparing the case.", progress: 2, elapsedMs: 0,
        });
        const scenario = await this.generateCase(requestedTheme, (progress) => {
          if (progress.stage !== "complete") this.publishCaseProgress(table.code, progress);
        });
        command = commandSchema.parse({
          type: "deal",
          locationTurnInAfterClue: 3,
          solution: scenario.solution,
          butlerClues: scenario.clues.filter(({ type }) => type === "butler").slice(0, 10).map(({ text }) => text),
          inspectorNotes: scenario.inspectorNotes?.slice(0, 2).map(({ text }) => text),
          observations: [{
            roomId: "L03", onTurn: 2,
            scene: "An ivory place card leans against a blue vase. Three candles burn beside a folded napkin.",
            question: "What color was the vase?", choices: ["Green", "Blue", "Red"], answer: 1,
          }],
        });
        configureGeneratedCase(table, scenario, this.now());
        table.narrative = scenario.narrative;
      } catch {
        return json({ error: "Unable to prepare the case." }, 500);
      }
    } else command = commandSchema.parse({ ...body, type: action });
    await this.commitCommand(table, revision, audience, command);
    await this.syncAlarm(table);
    if (command.type === "leave") return json(snapshot(table, { role: "public" }));
    return json(snapshot(table, audience));
  }

  private async rotateCode(table: Table, revision: number, audience: Audience) {
    const previousCode = table.code;
    table.version++;
    table.lastActivityAt = this.now();
    for (let attempt = 0; attempt < 5; attempt++) {
      table.code = generateSessionCode(6);
      const result = await this.db.prepare(
        `UPDATE digital_tables SET code = ?, state = ?, revision = revision + 1
         WHERE code = ? AND revision = ? AND NOT EXISTS (SELECT 1 FROM digital_table_codes WHERE code = ?)`
      ).bind(table.code, JSON.stringify(table), previousCode, revision, table.code).run();
      if (result.meta.changes === 0) continue;
      this.publish(table, null);
      await this.syncAlarm(table);
      return json(snapshot(table, audience));
    }
    return json({ error: "Failed to allocate a table code" }, 503);
  }

  private async commitCommand(table: Table, revision: number, audience: Audience, command: Command) {
    const activeTurnIn = table.turnIn;
    const passageChoice = table.passageChoice;
    const lastInterruption = table.lastTurnIn;
    const pendingCards = table.pendingCardReturns;
    const startRequest = table.startRequest;
    const headMomentId = table.moments?.[0]?.id;
    const playerId = audience.role === "player" ? audience.playerId : undefined;
    const previousAcknowledgment = table.players.find(({ id }) => id === playerId)?.acknowledgedAccusationTurn;
    const humanAction = command.type !== "interruption" &&
      (audience.role === "host" || (playerId && table.players.some(({ id, bot }) => id === playerId && !bot)));
    const activeChoice = command.type === "choose-turn-in" && activeTurnIn && lastInterruption?.id === command.turnInId;
    const previousPick = activeChoice && playerId ? activeTurnIn.choices[playerId] : undefined;
    const event = applyCommand(table, audience, command, this.now());
    let recipients: string[] | undefined;
    if (command.type === "ack-accusation") {
      const acknowledged = table.players.find(({ id }) => id === playerId)?.acknowledgedAccusationTurn;
      if (previousAcknowledgment === acknowledged) return;
      recipients = [playerId!];
    } else if (command.type === "ack-shown-card") {
      const receipt = pendingCards?.find(({ suggestionId }) => suggestionId === command.suggestionId);
      if (!receipt) return;
      recipients = [receipt.playerId, receipt.responderId];
    } else if (command.type === "choose-turn-in") {
      if (passageChoice === table.passageChoice) {
        if (!activeChoice || previousPick === command.cardId) return;
        if (table.turnIn && table.lastTurnIn === lastInterruption) recipients = [playerId!];
      }
    } else if (command.type === "choose-passage-target" && passageChoice === table.passageChoice) {
      return;
    } else if (command.type === "interruption" && lastInterruption === table.lastTurnIn) {
      return;
    } else if (command.type === "request-start" && startRequest === table.startRequest) {
      return;
    } else if (command.type === "continue-moment" && command.momentId !== headMomentId) {
      return;
    } else if (command.type === "pad") {
      recipients = [playerId!];
    }
    if (recipients) {
      for (const player of table.players) {
        if (recipients.includes(player.id)) player.privateVersion = (player.privateVersion ?? 0) + 1;
      }
    } else table.version++;
    if (humanAction) table.lastActivityAt = this.now();
    await this.armRecoveryAlarm(table);
    await this.save(table, revision);
    this.publish(table, event, recipients);
  }

  private async armRecoveryAlarm(table: Table) {
    // D1 and DO storage commit independently. Keep a fallback alarm
    // in case the new schedule cannot be stored after the state commits.
    const storage = this.state.storage;
    if (!storage || table.status !== "active" ||
      !(nextDisproofAlarm(table) !== null || nextMomentAlarm(table) !== null || table.caseProgress || table.players.some(({ bot }) => bot))) return;
    const now = this.now();
    const recoveryAt = now + RECOVERY_DELAY;
    const existing = await storage.getAlarm();
    if (existing === null || existing <= now || existing > recoveryAt) await storage.setAlarm(recoveryAt);
  }

  private pendingTurnTask(table: Table): { key: string; delay: [number, number]; botId: string } | null {
    const botIds = new Set(table.players.filter((entry) => entry.bot).map(({ id }) => id));
    if (!botIds.size || table.status !== "active") return null;
    const delays = this.delays();
    if (table.turnIn && table.lastTurnIn) {
      const waiting = table.turnIn.playerIds.filter((id) => botIds.has(id) && !table.turnIn!.choices[id]);
      if (!waiting.length) return null;
      return { key: `turnIn:${table.lastTurnIn.id}:${waiting.join(",")}`, delay: delays.turnIn, botId: waiting[0] };
    }
    const turn = table.turn;
    if (!turn) return null;
    if (turn.phase === "disprove") {
      if (nextDisproofAlarm(table) !== null) return null;
      const responderId = table.suggestion?.responderId;
      if (responderId && botIds.has(responderId)) {
        return { key: `disprove:${table.version}:${table.suggestion!.id}`, delay: delays.disprove, botId: responderId };
      }
      return null;
    }
    if (!botIds.has(turn.playerId)) return null;
    const phaseDelays: Record<typeof turn.phase, [number, number]> = {
      move: delays.move,
      action: delays.action,
      observation: delays.observation,
      surrender: delays.surrender,
      complete: delays.endTurn,
    };
    return { key: `turn:${table.version}:${turn.number}:${turn.phase}`, delay: phaseDelays[turn.phase], botId: turn.playerId };
  }

  private async syncAlarm(table: Table, resetTurn = false) {
    const storage = this.state.storage;
    if (!storage) return;
    const botIds = new Set(table.players.filter((entry) => entry.bot).map(({ id }) => id));
    const deadline = table.status === "lobby" || table.status === "active"
      ? (table.lastActivityAt ?? this.now()) + TABLE_IDLE_MS
      : null;
    const caseAt = Math.min(nextCaseAlarm(table, this.now()) ?? Infinity, nextMomentAlarm(table) ?? Infinity);
    const disproofAt = nextDisproofAlarm(table);
    if (table.status !== "active" || !botIds.size) {
      await storage.delete(BOT_SCHEDULE_KEY);
      if (deadline === null) await storage.deleteAlarm();
      else await storage.setAlarm(Math.max(this.now(), Math.min(deadline, caseAt, disproofAt ?? Infinity)));
      return;
    }
    const existing = (await storage.get<BotSchedule>(BOT_SCHEDULE_KEY)) ?? { turnKey: null, turnAt: null, ackDue: {} };
    const now = this.now();
    const delays = this.delays();

    const ackDue: Record<string, number> = {};
    for (const receipt of table.pendingCardReturns ?? []) {
      if (!botIds.has(receipt.playerId)) continue;
      ackDue[receipt.suggestionId] = existing.ackDue[receipt.suggestionId] ?? (now + pickDelay(delays.ack));
    }

    const task = this.pendingTurnTask(table);
    let turnKey: string | null = null;
    let turnAt: number | null = null;
    if (task) {
      turnKey = task.key;
      turnAt = !resetTurn && existing.turnKey === task.key && existing.turnAt !== null
        ? existing.turnAt
        : now + pickDelay(task.delay);
    }

    const dueTimes = [
      ...(turnAt !== null ? [turnAt] : []),
      ...Object.values(ackDue),
      ...(Number.isFinite(caseAt) ? [caseAt] : []),
      ...(disproofAt !== null ? [disproofAt] : []),
      ...(deadline !== null ? [deadline] : []),
    ];
    if (!dueTimes.length) {
      await storage.delete(BOT_SCHEDULE_KEY);
      await storage.deleteAlarm();
      return;
    }
    await storage.put(BOT_SCHEDULE_KEY, { turnKey, turnAt, ackDue } satisfies BotSchedule);
    await storage.setAlarm(Math.max(now, Math.min(...dueTimes)));
  }

  alarm(): Promise<void> {
    return this.enqueue(async () => {
      const storage = this.state.storage;
      if (!storage) return;
      const code = this.tableCode ?? await storage.get<string>(CODE_STORAGE_KEY);
      if (!code) return;
      this.tableCode = code;

      let loaded: { revision: number; table: Table };
      try {
        loaded = await this.loadCurrent(code);
      } catch (error) {
        if (!(error instanceof TableError && error.status === 404)) throw error;
        await storage.delete(BOT_SCHEDULE_KEY);
        await storage.deleteAlarm();
        return;
      }

      const { table, revision } = loaded;
      if (table.status !== "active") {
        await this.syncAlarm(table);
        return;
      }

      const schedule = await storage.get<BotSchedule>(BOT_SCHEDULE_KEY);
      const now = this.now();
      const disproof = advanceDisproof(table, now);
      const caseChanged = advanceCaseClock(table, now);
      if (disproof || caseChanged) {
        table.version++;
        await this.armRecoveryAlarm(table);
        await this.save(table, revision);
        this.publish(table, disproof?.event ?? null);
        await this.syncAlarm(table);
        return;
      }
      const botIds = new Set(table.players.filter((entry) => entry.bot).map(({ id }) => id));

      // Handle due private shown-card acknowledgments ("All done") first.
      const dueAck = (table.pendingCardReturns ?? []).find(
        (receipt) => botIds.has(receipt.playerId) && (schedule?.ackDue[receipt.suggestionId] ?? Infinity) <= now
      );
      if (dueAck) {
        await this.commitCommand(table, revision, { role: "player", playerId: dueAck.playerId }, {
          type: "ack-shown-card",
          turn: dueAck.turn,
          suggestionId: dueAck.suggestionId,
        });
        await this.syncAlarm(table);
        return;
      }

      const task = this.pendingTurnTask(table);
      if (task && schedule?.turnKey === task.key && schedule.turnAt !== null && schedule.turnAt <= now) {
        const view = snapshot(table, { role: "player", playerId: task.botId }) as BotView;
        const command = chooseBotCommand(view);
        if (!command) {
          await this.syncAlarm(table, true);
          return;
        }
        await this.commitCommand(table, revision, { role: "player", playerId: task.botId }, commandSchema.parse(command));
      }
      await this.syncAlarm(table);
    });
  }

  private upgrade(request: Request, code: string, hubCode: string) {
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      throw new TableError(400, "Expected WebSocket upgrade");
    }
    const pair = new WebSocketPair();
    this.state.acceptWebSocket(pair[1], ["digital"]);
    pair[1].serializeAttachment({ code, hubCode, audience: null } satisfies TableSocket);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  webSocketMessage(socket: WebSocket, raw: string | ArrayBuffer): Promise<void> {
    return this.enqueue(async () => {
      let body: unknown;
      if (typeof raw === "string" && raw.length <= 1024) {
        try { body = JSON.parse(raw); } catch { /* Invalid messages are rejected below. */ }
      }
      const parsed = socketMessage.safeParse(body);
      const connection = socket.deserializeAttachment() as TableSocket;
      if (!parsed.success) {
        socket.close(1008, "Invalid message");
        return;
      }
      const message = parsed.data;
      if (message.type === "ping") {
        send(socket, { type: "pong" });
        return;
      }
      if (connection.audience) {
        socket.close(1008, "Already subscribed");
        return;
      }
      try {
        const { table } = await this.loadCurrent(connection.hubCode ?? connection.code);
        const audience = audienceFor(table, message.token ?? null);
        if (audience.role === "public" && connection.code !== table.code) {
          throw new TableError(404, "Table not found");
        }
        socket.serializeAttachment({ ...connection, audience });
        send(socket, { type: "snapshot", ...snapshot(table, audience) });
      } catch (error) {
        if (!(error instanceof TableError)) throw error;
        socket.close(1008, "Subscription rejected");
      }
    });
  }

  private publishCaseProgress(code: string, progress: MysteryProgressEvent) {
    for (const socket of this.state.getWebSockets("digital")) {
      const { audience } = socket.deserializeAttachment() as TableSocket;
      if (audience?.role === "host") send(socket, { type: "case-progress", code, progress });
    }
  }

  private publish(table: Table, event: TableEvent | null, recipients?: string[]) {
    for (const socket of this.state.getWebSockets("digital")) {
      const { audience, code } = socket.deserializeAttachment() as TableSocket;
      if (!audience) continue;
      if (audience.role === "public" && code !== table.code) {
        if (socket.readyState === WebSocket.OPEN) socket.close(1008, "Join code changed");
        continue;
      }
      if (audience.role === "player" && !table.players.some(({ id, token }) => id === audience.playerId && token)) {
        if (socket.readyState === WebSocket.OPEN) socket.close(1008, "Seat no longer available");
        continue;
      }
      if (recipients && (audience.role !== "player" || !recipients.includes(audience.playerId))) continue;
      send(socket, { type: "update", ...snapshot(table, audience), event });
    }
  }
}
