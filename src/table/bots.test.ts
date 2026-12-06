import { describe, expect, it } from "vitest";
import { Hono } from "hono";
import { generateScenarioWithPlan } from "../services/scenario-generator";
import { ITEMS, LOCATIONS, SUSPECTS, TIME_PERIODS } from "../data/game-elements";
import { chooseBotCommand, DEFAULT_BOT_DELAYS, type BotDelays, type BotView } from "./bots";
import { DigitalTableHub, TABLE_IDLE_MS } from "./hub";
import { addBot, applyCommand, DISPROOF_STEP_MS, joinTable, newTable, snapshot, type Table } from "./model";
import routes from "./routes";
import { commandSchema, createSchema, EVIDENCE_ROOM } from "./rules";

type PublicSnapshot = Pick<ReturnType<typeof snapshot>, "table">;
type PlayerSnapshot = Extract<ReturnType<typeof snapshot>, { me: unknown }>;
type JoinResponse = PlayerSnapshot & { playerToken: string };

const FAST_DELAYS: BotDelays = {
  move: [50, 50],
  action: [50, 50],
  disprove: [50, 50],
  observation: [50, 50],
  surrender: [50, 50],
  endTurn: [50, 50],
  turnIn: [50, 50],
  ack: [120, 120],
};

function tableD1() {
  const rows = new Map<string, { revision: number; state: string }>();
  return {
    rows,
    db: {
      prepare: (sql: string) => ({
        bind: (...values: unknown[]) => ({
          first: async () => {
            const code = values[0] as string;
            if (sql.startsWith("SELECT hub_code")) return rows.has(code) ? code : null;
            return rows.get(code) ?? null;
          },
          run: async () => {
            const insert = sql.startsWith("INSERT");
            const [code, state] = (insert ? values : [values[1], values[0]]) as [string, string];
            const current = rows.get(code);
            const canWrite = insert ? !current : current?.revision === values[2];
            if (canWrite) rows.set(code, { state, revision: (current?.revision ?? 0) + 1 });
            return { meta: { changes: canWrite ? 1 : 0 } };
          },
        }),
      }),
    } as unknown as D1Database,
  };
}

function wireSocket(code: string) {
  let attachment: unknown = { code, audience: null };
  const messages: Array<Record<string, unknown>> = [];
  const closed: number[] = [];
  const socket = {
    readyState: WebSocket.OPEN,
    send: (wire: string) => messages.push(JSON.parse(wire)),
    close: (code: number) => closed.push(code),
    deserializeAttachment: () => attachment,
    serializeAttachment: (value: unknown) => { attachment = value; },
  } as unknown as WebSocket;
  return { socket, messages, closed };
}

function botHarness(delays: BotDelays = FAST_DELAYS) {
  const { db, rows } = tableD1();
  const app = new Hono<{ Bindings: CloudflareBindings }>().route("/api/table", routes);
  const sockets: WebSocket[] = [];
  let clock = 1_000_000;

  const kvByHub = new Map<string, Map<string, unknown>>();
  const alarmByHub = new Map<string, number | null>();
  const hubs = new Map<string, DigitalTableHub>();
  let failScheduleWrite = false;

  const getStorage = (name: string) => {
    if (!kvByHub.has(name)) kvByHub.set(name, new Map());
    const store = kvByHub.get(name)!;
    return {
      get: async <T>(key: string) => store.get(key) as T | undefined,
      put: async (key: string, value: unknown) => {
        if (key === "digital:botSchedule" && failScheduleWrite) {
          failScheduleWrite = false;
          throw new Error("Simulated schedule write failure");
        }
        store.set(key, value);
      },
      delete: async (key: string) => store.delete(key),
      setAlarm: async (ts: number | Date) => { alarmByHub.set(name, typeof ts === "number" ? ts : ts.getTime()); },
      deleteAlarm: async () => { alarmByHub.set(name, null); },
      getAlarm: async () => alarmByHub.get(name) ?? null,
    };
  };

  const getHub = (name: string) => {
    if (!hubs.has(name)) {
      const state = {
        getWebSockets: () => sockets,
        storage: getStorage(name),
      } as unknown as DurableObjectState;
      hubs.set(name, new DigitalTableHub(
        state,
        db,
        async (themeId) => generateScenarioWithPlan({ themeId }).scenario,
        { botDelays: delays, now: () => clock },
      ));
    }
    return hubs.get(name)!;
  };

  const env = {
    DB: db,
    PHONE_SESSION_HUB: {
      idFromName: (name: string) => name,
      get: getHub,
    },
  } as unknown as CloudflareBindings;

  return {
    failNextScheduleWrite: () => { failScheduleWrite = true; },
    now: () => clock,
    advance: (ms: number) => { clock += ms; },
    alarmTime: (code: string) => alarmByHub.get(`digital:${code}`) ?? null,
    fireAlarm: async (code: string) => {
      const name = `digital:${code}`;
      const scheduled = alarmByHub.get(name);
      if (scheduled === null || scheduled === undefined) return false;
      if (scheduled > clock) clock = scheduled;
      alarmByHub.set(name, null);
      await getHub(name).alarm();
      return true;
    },
    rawTable: (code: string) => JSON.parse(rows.get(code)!.state) as Table,
    setHands: (code: string, hands: string[][]) => {
      const row = rows.get(code)!;
      const table = JSON.parse(row.state) as Table;
      table.players.forEach((player, index) => { player.hand = hands[index]; });
      row.state = JSON.stringify(table);
    },
    request: (suffix = "", method = "GET", body?: unknown, token?: string) =>
      app.request(`/api/table/sessions${suffix}`, {
        method,
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: body === undefined ? undefined : JSON.stringify(body),
      }, env),
    subscribe: async (code: string, token?: string) => {
      const hub = getHub(`digital:${code}`);
      const wire = wireSocket(code);
      sockets.push(wire.socket);
      await hub.webSocketMessage(wire.socket, JSON.stringify({ type: "subscribe", token }));
      return wire;
    },
    restart: (code: string) => hubs.delete(`digital:${code}`),
  };
}

/** Simple human simulator that makes legal moves, suggestions, disproofs, and acks. */
async function playHumanStep(
  h: ReturnType<typeof botHarness>,
  code: string,
  humanToken: string,
  hostToken: string,
): Promise<boolean> {
  const path = `/${code}`;
  const view = await (await h.request(path, "GET", undefined, humanToken)).json<PlayerSnapshot>();
  const { table, me } = view;
  if (table.status !== "active") return false;

  if (me.pendingShownCards.length > 0) {
    const receipt = me.pendingShownCards[0];
    const res = await h.request(`${path}/ack-shown-card`, "POST", {
      turn: receipt.turn,
      suggestionId: receipt.suggestionId,
    }, humanToken);
    expect(res.status).toBe(200);
    return true;
  }

  const prompt = table.moments[0];
  if (prompt?.kind === "turn-in") {
    const res = await h.request(`${path}/continue-moment`, "POST", { momentId: prompt.id }, hostToken);
    expect(res.status).toBe(200);
    return true;
  }
  if (me.turnIn && !me.turnIn.selectedCardId) {
    const res = await h.request(`${path}/choose-turn-in`, "POST", {
      turn: me.turnIn.turn,
      turnInId: me.turnIn.id,
      cardId: me.turnIn.cardIds[0],
    }, humanToken);
    expect(res.status).toBe(200);
    return true;
  }
  if (table.turnIn) return false;

  const turn = table.turn;
  if (!turn) return false;

  if (turn.phase === "disprove" && table.suggestion?.responderId === me.playerId && me.disproofOptions.length > 0) {
    const res = await h.request(`${path}/disprove`, "POST", {
      turn: turn.number,
      suggestionId: table.suggestion.id,
      cardId: me.disproofOptions[0],
    }, humanToken);
    expect(res.status).toBe(200);
    return true;
  }

  if (turn.playerId !== me.playerId) return false;

  if (turn.phase === "move") {
    const nonEvidence = turn.legalDestinations.filter(({ roomId }) => roomId !== EVIDENCE_ROOM);
    const dest = nonEvidence[0] ?? turn.legalDestinations[0];
    if (!dest) {
      expect((await h.request(`${path}/end-turn`, "POST", { turn: turn.number }, humanToken)).status).toBe(200);
      return true;
    }
    const res = await h.request(`${path}/move`, "POST", {
      turn: turn.number,
      roomId: dest.roomId,
      via: dest.via,
    }, humanToken);
    expect(res.status).toBe(200);
    return true;
  }

  if (turn.phase === "action") {
    const seat = table.players.find(({ id }) => id === me.playerId)!;
    const room = table.positions[seat.suspectId];
    if (room === EVIDENCE_ROOM) {
      const res = await h.request(`${path}/accuse`, "POST", {
        turn: turn.number,
        cards: {
          suspectId: SUSPECTS[0].id,
          itemId: ITEMS[0].id,
          locationId: LOCATIONS[0].id,
          timeId: TIME_PERIODS[0].id,
        },
      }, humanToken);
      expect(res.status).toBe(200);
      return true;
    }
    const res = await h.request(`${path}/suggest`, "POST", {
      turn: turn.number,
      cards: { suspectId: SUSPECTS[0].id, locationId: room, timeId: TIME_PERIODS[0].id },
    }, humanToken);
    expect(res.status).toBe(200);
    return true;
  }

  if (turn.phase === "surrender") {
    const res = await h.request(`${path}/surrender`, "POST", {
      turn: turn.number,
      cardIds: me.hand.slice(0, me.surrenderCount),
    }, humanToken);
    expect(res.status).toBe(200);
    return true;
  }

  if (turn.phase === "complete") {
    expect((await h.request(`${path}/end-turn`, "POST", { turn: turn.number }, humanToken)).status).toBe(200);
    return true;
  }

  return false;
}

describe("practice bots", () => {
  it.each(["lobby", "active"] as const)("closes an idle %s and broadcasts the terminal snapshot", async (status) => {
    const h = botHarness();
    const created = await h.request("", "POST", { rules: { startingSeat: "first" } });
    const { table, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const { playerToken } = await (await h.request(`${path}/join`, "POST", { name: "Alex", suspectId: "S02" })).json<JoinResponse>();
    await h.request(`${path}/join`, "POST", { name: "Sam", suspectId: "S03" });
    if (status === "active") expect((await h.request(`${path}/deal`, "POST", {
      solution: { suspectId: "S10", itemId: "I11", locationId: "L11", timeId: "T10" },
    }, hostToken)).status).toBe(200);
    const initial = h.now();
    h.advance(TABLE_IDLE_MS - 1);
    const wire = await h.subscribe(table.code, playerToken);
    expect(wire.messages.at(-1)).toMatchObject({ table: { status } });
    expect(h.alarmTime(table.code)).toBe(initial + TABLE_IDLE_MS);

    const pad = await h.request(`${path}/pad`, "PATCH", { notes: "Still investigating" }, playerToken);
    expect(pad.status).toBe(200);
    expect(h.alarmTime(table.code)).toBe(h.now() + TABLE_IDLE_MS);
    h.restart(table.code);
    expect(await h.fireAlarm(table.code)).toBe(true);
    expect(wire.messages.at(-1)).toMatchObject({ table: { status: "closed", turn: null } });
    expect((await (await h.request(path)).json<PublicSnapshot>()).table.status).toBe("closed");
    expect(h.alarmTime(table.code)).toBeNull();
  });

  it("adds and removes bots in the lobby, enforces limits, and requires at least one human", async () => {
    const h = botHarness();
    const created = await h.request("", "POST", { rules: { minPlayers: 2, maxPlayers: 3 } });
    const { table: lobby, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${lobby.code}`;

    // Non-host cannot add a bot.
    expect((await h.request(`${path}/add-bot`, "POST", {})).status).toBe(403);

    // Host adds 2 bots to a 3-seat lobby (leaving 1 seat for a human).
    const bot1Res = await h.request(`${path}/add-bot`, "POST", { suspectId: "S06" }, hostToken);
    expect(bot1Res.status).toBe(201);
    const bot1Snap = await bot1Res.json<PublicSnapshot>();
    expect(Object.keys(bot1Snap)).toEqual(["table"]);
    expect(bot1Snap.table.players).toEqual([
      expect.objectContaining({ name: "Bot Plum", suspectId: "S06", bot: true, retired: false }),
    ]);

    const bot2Res = await h.request(`${path}/add-bot`, "POST", {}, hostToken);
    expect(bot2Res.status).toBe(201);
    const bot2Snap = await bot2Res.json<PublicSnapshot>();
    expect(bot2Snap.table.players).toHaveLength(2);
    expect(bot2Snap.table.players[1]).toMatchObject({ bot: true });
    expect(bot2Snap.table.players[1].name).toMatch(/^Bot /);

    // Cannot fill the final open seat with a bot while 0 humans are seated.
    const blockedBot = await h.request(`${path}/add-bot`, "POST", {}, hostToken);
    expect(blockedBot.status).toBe(409);

    // Cannot start with 0 humans even though minPlayers (2) is met.
    expect((await h.request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken)).status).toBe(409);

    // Remove one bot before start.
    const removedBotId = bot2Snap.table.players[1].id;
    const removeRes = await h.request(`${path}/remove-bot`, "POST", { playerId: removedBotId }, hostToken);
    expect(removeRes.status).toBe(200);
    expect((await removeRes.json<PublicSnapshot>()).table.players).toHaveLength(1);

    // Human joins.
    const human = await (await h.request(`${path}/join`, "POST", { name: "Lawson", suspectId: "S01" })).json<JoinResponse>();
    expect(Object.keys(human.table.players.find((p) => p.id === human.me.playerId)!).sort())
      .toEqual(["id", "name", "retired", "suspectId"]);

    // Host cannot remove a human via remove-bot.
    expect((await h.request(`${path}/remove-bot`, "POST", { playerId: human.me.playerId }, hostToken)).status).toBe(409);
    // Player cannot add or remove bots.
    expect((await h.request(`${path}/add-bot`, "POST", {}, human.playerToken)).status).toBe(403);

    // Host can now fill the 3rd seat with a bot (1 human + 2 bots = maxPlayers 3).
    expect((await h.request(`${path}/add-bot`, "POST", {}, hostToken)).status).toBe(201);
    expect((await h.request(`${path}/add-bot`, "POST", {}, hostToken)).status).toBe(409);

    // Start succeeds and locks the roster.
    const started = await h.request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken);
    expect(started.status).toBe(200);
    const botId = (await started.json<PublicSnapshot>()).table.players.find((p) => p.bot)!.id;
    expect((await h.request(`${path}/remove-bot`, "POST", { playerId: botId }, hostToken)).status).toBe(409);
    expect((await h.request(`${path}/add-bot`, "POST", {}, hostToken)).status).toBe(409);
  });

  it("delivers a generated case interruption after restart without any bots or host connection", async () => {
    const h = botHarness();
    const created = await h.request("", "POST", { rules: { startingSeat: "first" } });
    const { table, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    for (const suspectId of ["S01", "S02"]) {
      expect((await h.request(`${path}/join`, "POST", { name: suspectId, suspectId })).status).toBe(201);
    }
    const openedAt = h.now();
    expect((await h.request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken)).status).toBe(200);
    expect(h.alarmTime(table.code)).not.toBeNull();
    h.restart(table.code);
    h.advance(60 * 60_000);
    expect(await h.fireAlarm(table.code)).toBe(true);
    const view = await (await h.request(path)).json<PublicSnapshot>();
    expect(view.table.startedAt).toBe(openedAt);
    expect(view.table.turnIn).toMatchObject({ interruptionCount: 1, scope: "most-cards" });
    expect(view.table.nextInterruptionAt).toBeNull();
    expect(view.table.turn?.legalDestinations).toEqual([]);
    expect(h.alarmTime(table.code)).toBe(openedAt + TABLE_IDLE_MS);
  });

  it("lets a bot take its turn without letting it dismiss a public moment", async () => {
    const h = botHarness();
    const { table, hostToken } = await (await h.request("", "POST", {
      rules: { startingSeat: "first" },
    })).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const human = await (await h.request(`${path}/join`, "POST", {
      name: "Hazel", suspectId: "S02",
    })).json<JoinResponse>();
    await h.request(`${path}/add-bot`, "POST", { suspectId: "S03" }, hostToken);
    const { scenario } = generateScenarioWithPlan({ themeId: "DEV01" });
    await h.request(`${path}/deal`, "POST", {
      solution: scenario.solution, butlerClues: ["A public testimony."],
    }, hostToken);
    expect((await h.request(`${path}/move`, "POST", { turn: 1, roomId: "L03" }, human.playerToken)).status).toBe(200);
    const summoned = await (await h.request(`${path}/summon-butler`, "POST", {
      turn: 1,
    }, human.playerToken)).json<PlayerSnapshot>();
    expect(summoned.table.moments).toMatchObject([{ id: "butler-1" }]);
    expect(await h.fireAlarm(table.code)).toBe(true);
    const afterBot = h.rawTable(table.code);
    const bot = afterBot.players.find(({ bot }) => bot)!;
    expect(afterBot.turn).toMatchObject({ playerId: bot.id, number: 2, phase: "action" });
    expect(afterBot.moments?.map(({ id }) => id)).toEqual(summoned.table.moments.map(({ id }) => id));
    const command = commandSchema.parse({ type: "continue-moment", momentId: "butler-1" });
    expect(() => applyCommand(afterBot, { role: "player", playerId: bot.id }, command, h.now())).toThrow(
      "Only a human detective or the host",
    );
    expect(afterBot.moments?.map(({ id }) => id)).toEqual(summoned.table.moments.map(({ id }) => id));
  });

  it("recovers a bot turn after D1 commits but the alarm schedule write fails", async () => {
    const h = botHarness();
    const created = await (await h.request("", "POST", { rules: { startingSeat: "first" } }))
      .json<PublicSnapshot & { hostToken: string }>();
    const { code } = created.table;
    const path = `/${code}`;
    await h.request(`${path}/add-bot`, "POST", { suspectId: "S02" }, created.hostToken);
    await h.request(`${path}/join`, "POST", { name: "Detective", suspectId: "S01" });

    h.failNextScheduleWrite();
    const error = await h.request(`${path}/start`, "POST", { themeId: "DEV01" }, created.hostToken);
    expect(error.status).toBe(500);
    expect(h.rawTable(code).turn).toMatchObject({ number: 1, phase: "move" });
    h.restart(code);

    expect(await h.fireAlarm(code)).toBe(true);
    expect(h.rawTable(code).turn).toMatchObject({ number: 1, phase: "move" });
    expect(h.alarmTime(code)).toBe(h.now() + FAST_DELAYS.move[0]);
    expect(await h.fireAlarm(code)).toBe(true);
    expect(h.rawTable(code).turn).toMatchObject({ number: 1, phase: "action" });
  });

  it.each([
    { label: "1 human + 2 bots", botCount: 2, rounds: 5 },
    { label: "1 human + 5 bots", botCount: 5, rounds: 5 },
  ])("completes $rounds full games to a winner with $label via Durable Object alarms", async ({ botCount, rounds }) => {
    for (let round = 0; round < rounds; round++) {
      const h = botHarness();
      const total = 1 + botCount;
      const created = await h.request("", "POST", { rules: { minPlayers: total, maxPlayers: total, startingSeat: "first" } });
      const { table: lobby, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
      const path = `/${lobby.code}`;

      const human = await (await h.request(`${path}/join`, "POST", { name: "Lawson", suspectId: "S01" })).json<JoinResponse>();
      for (let i = 0; i < botCount; i++) {
        expect((await h.request(`${path}/add-bot`, "POST", {}, hostToken)).status).toBe(201);
      }

      const hostWire = await h.subscribe(lobby.code, hostToken);
      const humanWire = await h.subscribe(lobby.code, human.playerToken);

      expect((await h.request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken)).status).toBe(200);

      let steps = 0;
      let botAlarmsFired = 0;
      let restarted = false;

      // Six-seat games take about 700-1000 alarm steps (each disproof beat is one), so leave headroom.
      while (steps < 3000) {
        steps++;
        const current = await (await h.request(path, "GET", undefined, hostToken)).json<PublicSnapshot>();
        if (current.table.status === "finished") break;

        // Simulate DO hibernation mid-game to prove alarm() recovers the code from DO storage.
        if (!restarted && botAlarmsFired === 5) {
          restarted = true;
          h.restart(lobby.code);
        }

        const humanActed = await playHumanStep(h, lobby.code, human.playerToken, hostToken);
        if (humanActed) continue;

        const alarmAt = h.alarmTime(lobby.code);
        expect(alarmAt, `Stuck state (round ${round}, step ${steps}): turn=${JSON.stringify(current.table.turn)}`).not.toBeNull();
        const fired = await h.fireAlarm(lobby.code);
        expect(fired).toBe(true);
        botAlarmsFired++;
      }

      const finalSnap = await (await h.request(path, "GET", undefined, hostToken)).json<PublicSnapshot>();
      expect(finalSnap.table.status).toBe("finished");
      expect(finalSnap.table.winnerPlayerId).toBeTruthy();
      expect(finalSnap.table.revealedSolution).toBeTruthy();
      expect(botAlarmsFired).toBeGreaterThan(0);
      expect(h.alarmTime(lobby.code)).toBeNull();
      // Host socket never received private "me" payloads.
      expect(hostWire.messages.every((m) => !("me" in m))).toBe(true);
      expect(humanWire.messages.length).toBeGreaterThan(1);
    }
  }, 90_000);

  it("paces a bot pass and a bot match before the private bot choice", async () => {
    const h = botHarness();
    const { table: lobby, hostToken } = await (await h.request("", "POST", {
      rules: { startingSeat: "first", turnMode: "flexible" },
    })).json<PublicSnapshot & { hostToken: string }>();
    const code = lobby.code;
    const path = `/${code}`;
    const human = await (await h.request(`${path}/join`, "POST", { name: "Lawson", suspectId: "S01" })).json<JoinResponse>();
    for (const suspectId of ["S02", "S03"]) {
      expect((await h.request(`${path}/add-bot`, "POST", { suspectId }, hostToken)).status).toBe(201);
    }
    const solution = { suspectId: "S10", locationId: "L11", timeId: "T10", itemId: "I11" };
    expect((await h.request(`${path}/deal`, "POST", { solution }, hostToken)).status).toBe(200);
    h.setHands(code, [["S07"], ["S08"], ["S04", "T08"]]);
    const [, passer, responder] = h.rawTable(code).players;
    const wire = await h.subscribe(code);
    const started = await (await h.request(`${path}/suggest`, "POST", {
      turn: 1, cards: { suspectId: "S04", timeId: "T08", itemId: "I11" },
    }, human.playerToken)).json<PlayerSnapshot>();
    const suggestionId = started.table.suggestion!.id;
    const pass = { suggestionId, index: 0, playerId: passer.id, canDisprove: false };
    const match = { suggestionId, index: 1, playerId: responder.id, canDisprove: true };
    expect(started.table.currentDisproofStep).toEqual(pass);
    expect(h.alarmTime(code)).toBe(h.now() + DISPROOF_STEP_MS);
    h.restart(code);
    expect(await h.fireAlarm(code)).toBe(true);
    expect(wire.messages.at(-1)).toMatchObject({
      event: { type: "disproof-step", step: match },
      table: { disproofSteps: [pass, match], currentDisproofStep: match },
    });
    expect(h.alarmTime(code)).toBe(h.now() + DISPROOF_STEP_MS);
    expect(await h.fireAlarm(code)).toBe(true);
    expect(h.alarmTime(code)).toBe(h.now() + FAST_DELAYS.disprove[0]);
    expect(h.rawTable(code).pendingCardReturns).toBeUndefined();
    expect(await h.fireAlarm(code)).toBe(true);
    const resolved = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
    expect(resolved.table).toMatchObject({ currentDisproofStep: null, suggestion: { status: "disproved" } });
    expect(resolved.me.shownCards).toMatchObject([{ suggestionId, responderId: responder.id, cardId: expect.stringMatching(/^(S04|T08)$/) }]);
    expect(wire.messages.at(-1)).not.toHaveProperty("me");
    expect(wire.messages.at(-1)).toHaveProperty("event", null);
  });

  it("never leaks bot hands, disproofs, or private state and acknowledges shown cards after a delay", async () => {
    const h = botHarness(DEFAULT_BOT_DELAYS);
    const created = await h.request("", "POST", { rules: { minPlayers: 3, maxPlayers: 3, startingSeat: "first" } });
    const { table: lobby, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${lobby.code}`;

    const human = await (await h.request(`${path}/join`, "POST", { name: "Lawson", suspectId: "S01" })).json<JoinResponse>();
    expect((await h.request(`${path}/add-bot`, "POST", { suspectId: "S02" }, hostToken)).status).toBe(201);
    expect((await h.request(`${path}/add-bot`, "POST", { suspectId: "S06" }, hostToken)).status).toBe(201);

    const publicWire = await h.subscribe(lobby.code);
    const hostWire = await h.subscribe(lobby.code, hostToken);
    const humanWire = await h.subscribe(lobby.code, human.playerToken);

    const solution = { suspectId: "S10", itemId: "I11", locationId: "L11", timeId: "T10" };
    expect((await h.request(`${path}/deal`, "POST", { solution }, hostToken)).status).toBe(200);

    // Bots have no usable auth token.
    const rawAfterDeal = h.rawTable(lobby.code);
    const botSeats = rawAfterDeal.players.filter((p) => p.bot);
    expect(botSeats).toHaveLength(2);
    for (const bot of botSeats) {
      expect(bot.token).toBe("");
      expect(bot.hand.length).toBeGreaterThan(0);
    }

    // Play Turn 1 as human (move + suggest something that forces a bot with 2+ matches to disprove, or any match).
    const humanView = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
    const bot1 = botSeats[0];
    const bot2 = botSeats[1];
    // Pick two cards from bot1's hand (not location) + a room to trigger a multi-match bot disprove!
    const bot1Suspect = bot1.hand.find((c) => c.startsWith("S"));
    const bot1Time = bot1.hand.find((c) => c.startsWith("T"));
    expect((await h.request(`${path}/move`, "POST", { turn: 1, roomId: "L01" }, human.playerToken)).status).toBe(200);
    if (bot1Suspect && bot1Time) {
      const sug = await h.request(`${path}/suggest`, "POST", {
        turn: 1,
        cards: { suspectId: bot1Suspect, locationId: "L01", timeId: bot1Time },
      }, human.playerToken);
      expect(sug.status).toBe(200);
      const afterSug = await sug.json<PlayerSnapshot>();
      expect(afterSug.table.turn?.phase).toBe("disprove");
      expect(afterSug.table.suggestion?.responderId).toBe(bot1.id);

      expect(afterSug.table.currentDisproofStep).toMatchObject({ playerId: bot1.id, canDisprove: true });
      expect(h.alarmTime(lobby.code)).toBe(h.now() + DISPROOF_STEP_MS);
      await h.fireAlarm(lobby.code);
      const afterBeat = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
      expect(afterBeat.table.currentDisproofStep).toBeNull();
      expect(afterBeat.me.shownCards).toEqual([]);

      // The bot's private choice starts after the public beat.
      const disproveAlarm = h.alarmTime(lobby.code);
      expect(disproveAlarm).not.toBeNull();
      expect(disproveAlarm! - h.now()).toBeGreaterThanOrEqual(DEFAULT_BOT_DELAYS.disprove[0]);

      // Fire alarm -> bot1 disproves with one of its matching cards.
      await h.fireAlarm(lobby.code);
      const humanAfter = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
      expect(humanAfter.me.shownCards).toHaveLength(1);
      expect([bot1Suspect, bot1Time, "L01"]).toContain(humanAfter.me.shownCards[0].cardId);
      // Acknowledge so turn proceeds cleanly.
      await h.request(`${path}/ack-shown-card`, "POST", {
        turn: 1,
        suggestionId: humanAfter.me.shownCards[0].suggestionId,
      }, human.playerToken);
    } else {
      expect((await h.request(`${path}/suggest`, "POST", {
        turn: 1,
        cards: { suspectId: solution.suspectId, locationId: "L01", timeId: solution.timeId },
      }, human.playerToken)).status).toBe(200);
    }

    // Let bot1 and bot2 take turns until human disproves a bot's suggestion,
    // then wait for the bot's ack alarm before taking the next human turn so "All done" fires cleanly!
    let sawHumanDisproveBot = false;
    let sawBotAck = false;
    let pendingAckSince: number | undefined;
    for (let step = 0; step < 30; step++) {
      const snap = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
      if (snap.table.status !== "active") break;
      if (snap.me.returnedCards.some((r) => r.reason === "acknowledged")) {
        sawBotAck = true;
        expect(h.now() - pendingAckSince!).toBeGreaterThanOrEqual(DEFAULT_BOT_DELAYS.ack[0]);
        break;
      }
      if (snap.table.turn?.phase === "disprove" && snap.table.suggestion?.responderId === human.me.playerId &&
        snap.me.disproofOptions.length > 0) {
        const res = await h.request(`${path}/disprove`, "POST", {
          turn: snap.table.turn.number,
          suggestionId: snap.table.suggestion.id,
          cardId: snap.me.disproofOptions[0],
        }, human.playerToken);
        expect(res.status).toBe(200);
        sawHumanDisproveBot = true;
        continue;
      }
      if (snap.me.pendingSentCards.length > 0) {
        sawHumanDisproveBot = true;
        // Let the bot tap "All done" via its scheduled alarm while the human holds on their phone.
        const alarmAt = h.alarmTime(lobby.code);
        expect(alarmAt).not.toBeNull();
        // A move and this receipt can share the same alarm. After the earlier task
        // fires, the remaining delay may be shorter than either initial delay.
        pendingAckSince ??= h.now();
        expect(alarmAt!).toBeGreaterThan(h.now());
        await h.fireAlarm(lobby.code);
        continue;
      }
      if (snap.table.turn?.playerId === human.me.playerId &&
        await playHumanStep(h, lobby.code, human.playerToken, hostToken)) {
        continue;
      }
      if (!(await h.fireAlarm(lobby.code))) break;
    }

    if (sawHumanDisproveBot) {
      expect(sawBotAck).toBe(true);
    }

    // Privacy check: host and public sockets NEVER received "me", "hand", "solution", or bot private fields.
    for (const wire of [publicWire, hostWire]) {
      expect(wire.messages.every((m) => !("me" in m))).toBe(true);
      const serialized = JSON.stringify(wire.messages);
      expect(serialized).not.toMatch(/"hand"|"disproofOptions"|"shownCards"|"sentCards"|"returnedCards"|"solution"/);
    }

    // Human socket NEVER sees bot hands (only cards legitimately shown to human or public evidence).
    const humanFinal = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
    const humanLegitKnown = new Set([
      ...humanFinal.me.hand,
      ...humanFinal.me.shownCards.map((c) => c.cardId),
      ...humanFinal.table.evidence,
    ]);
    const secretBotCards = [...bot1.hand, ...bot2.hand].filter((id) => !humanLegitKnown.has(id));
    expect(secretBotCards.length).toBeGreaterThan(0);
    // None of those secret bot cards appear in human's me.hand / me.autoMarks / me.shownCards.
    for (const cardId of secretBotCards) {
      expect(humanFinal.me.hand).not.toContain(cardId);
      expect(humanFinal.me.autoMarks.map((m) => m.cardId)).not.toContain(cardId);
    }
    expect(humanView.me.playerId).toBe(human.me.playerId);
  });

  it("handles Inspector Brown turn-in, stranded pawns, surrender, and flexible turns without getting stuck", async () => {
    const h = botHarness();
    const created = await h.request("", "POST", {
      rules: { minPlayers: 3, maxPlayers: 3, startingSeat: "first", turnMode: "flexible", wrongAccusation: "surrender" },
    });
    const { table: lobby, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${lobby.code}`;

    const human = await (await h.request(`${path}/join`, "POST", { name: "Lawson", suspectId: "S01" })).json<JoinResponse>();
    expect((await h.request(`${path}/add-bot`, "POST", { suspectId: "S02" }, hostToken)).status).toBe(201);
    expect((await h.request(`${path}/add-bot`, "POST", { suspectId: "S03" }, hostToken)).status).toBe(201);

    const solution = { suspectId: "S10", itemId: "I11", locationId: "L11", timeId: "T10" };
    // Lock all 5 exits from Evidence Room? No, lock 4 exits for turn 1-2 only to keep legal paths, test turnIn first.
    expect((await h.request(`${path}/deal`, "POST", { solution }, hostToken)).status).toBe(200);

    // Trigger Inspector Brown turn-in interruption (all 3 tied for most cards!).
    const interruption = await h.request(`${path}/interruption`, "POST", {
      interruption: { type: "turn_in_card", interruptionCount: 1, message: "Turn in a card!" },
    }, hostToken);
    expect(interruption.status).toBe(200);
    const turnIn = (await interruption.json<PublicSnapshot>()).table.turnIn!;

    // Bots choose their turn-in cards via alarms.
    expect(await h.fireAlarm(lobby.code)).toBe(true);
    expect(await h.fireAlarm(lobby.code)).toBe(true);
    // Waiting on the human schedules only the idle expiration.
    expect(h.alarmTime(lobby.code)).toBe(h.rawTable(lobby.code).lastActivityAt! + TABLE_IDLE_MS);

    // Human picks their card -> all 3 cards reveal together!
    const hView = await (await h.request(path, "GET", undefined, human.playerToken)).json<PlayerSnapshot>();
    expect(hView.me.turnIn).not.toBeNull();
    expect((await h.request(`${path}/continue-moment`, "POST", {
      momentId: `turnin-${turnIn.id}`,
    }, hostToken)).status).toBe(200);
    const pick = await h.request(`${path}/choose-turn-in`, "POST", {
      turn: turnIn.turn,
      turnInId: turnIn.id,
      cardId: hView.me.turnIn!.cardIds[0],
    }, human.playerToken);
    expect(pick.status).toBe(200);
    const afterReveal = await pick.json<PlayerSnapshot>();
    expect(afterReveal.table.turnIn).toBeNull();
    expect(afterReveal.table.publicCardEvents.at(-1)?.cards).toHaveLength(3);

    // Human ends turn 1 (flexible mode) -> bot takes turn 2 and completes through "complete" -> "end-turn"!
    expect((await h.request(`${path}/end-turn`, "POST", { turn: 1 }, human.playerToken)).status).toBe(200);
    let progressedToTurn3 = false;
    for (let i = 0; i < 10; i++) {
      const snap = await (await h.request(path, "GET", undefined, hostToken)).json<PublicSnapshot>();
      if (snap.table.turn && snap.table.turn.number >= 3) {
        progressedToTurn3 = true;
        break;
      }
      if (await playHumanStep(h, lobby.code, human.playerToken, hostToken)) continue;
      if (!(await h.fireAlarm(lobby.code))) break;
    }
    expect(progressedToTurn3).toBe(true);

    // Pure model checks for stranded pawn + surrender phase:
    const strandedTable = newTable("ZZZZ99", createSchema.parse({
      rules: {
        minPlayers: 2, maxPlayers: 2, startingSeat: "first",
        roomConnections: {
          [EVIDENCE_ROOM]: ["L01"],
          L01: [EVIDENCE_ROOM], L02: ["L01"], L03: ["L01"], L04: ["L01"], L05: ["L01"],
          L06: ["L01"], L07: ["L01"], L08: ["L01"], L09: ["L01"], L10: ["L01"], L11: ["L01"],
        },
        secretPassages: false,
      },
    }).rules);
    const strandedBot = addBot(strandedTable, { suspectId: "S02" });
    joinTable(strandedTable, { name: "Human", suspectId: "S01" });
    applyCommand(strandedTable, { role: "host" }, commandSchema.parse({
      type: "deal",
      solution,
      lockedPaths: [{ from: EVIDENCE_ROOM, to: "L01", via: "room", opensOnTurn: 5 }],
    }));
    const strandedView = snapshot(strandedTable, { role: "player", playerId: strandedBot.id }) as BotView;
    expect(chooseBotCommand(strandedView)).toEqual({ type: "end-turn", turn: 1 });

    // Surrender phase check: bot chooses exact required number of distinct cards from hand.
    strandedTable.lockedPaths = [];
    applyCommand(strandedTable, { role: "player", playerId: strandedBot.id }, commandSchema.parse({ type: "move", turn: 1, roomId: "L01" }));
    strandedBot.roomId = EVIDENCE_ROOM;
    applyCommand(strandedTable, { role: "player", playerId: strandedBot.id }, commandSchema.parse({
      type: "accuse",
      turn: 1,
      cards: { suspectId: "S01", itemId: "I01", locationId: "L01", timeId: "T01" },
    }));
    expect(strandedTable.turn?.phase).toBe("surrender");
    const surrenderView = snapshot(strandedTable, { role: "player", playerId: strandedBot.id }) as BotView;
    const surrenderCmd = chooseBotCommand(surrenderView);
    expect(surrenderCmd?.type).toBe("surrender");
    if (surrenderCmd?.type === "surrender") {
      expect(surrenderCmd.cardIds).toHaveLength(strandedBot.surrenderCount!);
      expect(new Set(surrenderCmd.cardIds).size).toBe(surrenderCmd.cardIds.length);
      applyCommand(strandedTable, { role: "player", playerId: strandedBot.id }, commandSchema.parse(surrenderCmd));
      expect(strandedTable.turn?.number).toBe(2);
    }
  });
});
