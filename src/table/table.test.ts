import { describe, expect, it, vi } from "vitest";
import { Hono } from "hono";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PrivateNotes } from "../client/table/PlayerNotebook";
import { canResumeTable, latestTableCode, loadToken, storeToken } from "../client/table/api";
import { DigitalTableHub } from "./hub";
import { addBot, advanceDisproof, applyCommand, DISPROOF_STEP_MS, joinTable, newTable, nextDisproofAlarm, snapshot } from "./model";
import type { Table } from "./model";
import { commandSchema, createSchema, EVIDENCE_ROOM } from "./rules";
import routes from "./routes";
import { generateScenarioWithPlan } from "../services/scenario-generator";
import { SUSPECTS } from "../data/game-elements";
import { PLAYER_CONFIG } from "../data/game-constants";

type PublicSnapshot = Pick<ReturnType<typeof snapshot>, "table">;
type PlayerSnapshot = Extract<ReturnType<typeof snapshot>, { me: unknown }>;
type JoinResponse = PlayerSnapshot & { playerToken: string };

const solution = { suspectId: "S01", itemId: "I01", locationId: "L01", timeId: "T01" };
const host = { role: "host" } as const;
const player = (playerId: string) => ({ role: "player", playerId }) as const;

function apply(table: Table, audience: Parameters<typeof applyCommand>[1], command: unknown) {
  return applyCommand(table, audience, commandSchema.parse(command));
}

function finishDisproofPacing(table: Table) {
  let due = nextDisproofAlarm(table);
  while (due !== null) {
    advanceDisproof(table, due);
    due = nextDisproofAlarm(table);
  }
}

function modelTable(rules = {}, options = {}, suspectIds = ["S02", "S03", "S04"]) {
  const table = newTable("ABCD23", createSchema.parse({ rules: { turnMode: "flexible", startingSeat: "first", ...rules } }).rules);
  const players = suspectIds.map((suspectId) => joinTable(table, { name: suspectId, suspectId }));
  apply(table, host, { type: "deal", solution, ...options });
  return { table, players };
}

describe("digital table rules", () => {
  it("publishes one clockwise result per beat and stops at the first match", () => {
    const { table, players: [suggester, laterMatch, passer, firstMatch] } =
      modelTable({}, {}, ["S02", "S03", "S04", "S05"]);
    // Seat order after the suggester differs from join order.
    table.turnOrder = [suggester.id, passer.id, firstMatch.id, laterMatch.id];
    passer.hand = ["S02"];
    firstMatch.hand = ["T04"];
    laterMatch.hand = ["S06"];
    const start = 100_000;
    const event = applyCommand(table, player(suggester.id), commandSchema.parse({
      type: "suggest", turn: 1, cards: { itemId: "I02", timeId: "T04", suspectId: "S06" },
    }), start);
    const suggestionId = table.suggestion!.id;
    const first = { suggestionId, index: 0, playerId: passer.id, canDisprove: false };
    const second = { suggestionId, index: 1, playerId: firstMatch.id, canDisprove: true };
    expect(Object.keys(table.suggestion!.cards)).toEqual(["suspectId", "timeId", "itemId"]);
    expect(event).toEqual({ type: "disproof-step", version: table.version + 1, turn: 1, step: first });
    expect(snapshot(table, host).table).toMatchObject({
      disproofSteps: [first], currentDisproofStep: first,
      suggestion: { responderId: null, passedPlayerIds: [passer.id] },
    });
    expect(nextDisproofAlarm(table)).toBe(start + DISPROOF_STEP_MS);
    expect(advanceDisproof(table, start + DISPROOF_STEP_MS - 1)).toBeNull();

    const secondAt = start + DISPROOF_STEP_MS + 200;
    expect(advanceDisproof(table, secondAt)?.event?.step).toEqual(second);
    expect(nextDisproofAlarm(table)).toBe(secondAt + DISPROOF_STEP_MS);
    expect(snapshot(table, host).table).toMatchObject({
      disproofSteps: [first, second], currentDisproofStep: second,
      suggestion: { responderId: firstMatch.id },
    });
    expect(snapshot(table, host).table.suggestion).not.toHaveProperty("disproof");
    expect(advanceDisproof(table, secondAt + DISPROOF_STEP_MS)).toEqual({ event: null });
    expect(snapshot(table, host).table).toMatchObject({ disproofSteps: [first, second], currentDisproofStep: null });
    expect(snapshot(table, player(firstMatch.id))).toMatchObject({ me: { disproofOptions: ["T04"] } });
    expect(snapshot(table, player(laterMatch.id))).toMatchObject({ me: { disproofOptions: [] } });
  });

  it("continues a pending disproof when the responder leaves", () => {
    const { table, players: [first, responder, next] } = modelTable();
    first.hand = ["T02"];
    responder.hand = ["S05"];
    next.hand = ["T03"];
    apply(table, player(first.id), { type: "suggest", turn: 1, cards: { suspectId: "S05", itemId: "I01", timeId: "T03" } });
    expect(table.suggestion?.responderId).toBe(responder.id);
    apply(table, player(responder.id), { type: "leave" });
    expect(table.evidence).toContain("S05");
    expect(table.suggestion?.responderId).toBeNull();
    advanceDisproof(table, nextDisproofAlarm(table)!);
    expect(table.suggestion?.responderId).toBe(next.id);
    expect(table.turn?.phase).toBe("disprove");
    expect(first.shownCards).toEqual([]);
  });

  it("resolves a pending Inspector interruption when the last player asked to choose leaves", () => {
    const { table, players: [first, second, third] } = modelTable();
    first.hand = ["S02", "T02"];
    second.hand = ["S03", "T03"];
    third.hand = ["S04"];
    apply(table, host, { type: "interruption", interruption: { type: "turn_in_card", message: "Turn in", interruptionCount: 1 } });
    apply(table, player(second.id), {
      type: "choose-turn-in", turn: 1, turnInId: table.lastTurnIn!.id, cardId: "S03",
    });
    apply(table, player(first.id), { type: "leave" });
    expect(table.turnIn).toBeNull();
    expect(table.turn).toMatchObject({ number: 2, playerId: second.id });
    expect(table.evidence).toEqual(expect.arrayContaining(["S02", "T02", "S03"]));
  });

  it("deals each non-solution card exactly once and draws Pantry items privately", () => {
    for (const itemDeal of ["pantry", "initial"]) {
      const { table, players } = modelTable({ itemDeal });
      const deck = [...players.flatMap(({ hand }) => hand), ...table.evidence, ...table.pantry];
      expect(deck).toHaveLength(38);
      expect(new Set(deck).size).toBe(38);
      for (const card of Object.values(solution)) expect(deck).not.toContain(card);
      expect(new Set(players.map(({ hand }) => hand.length)).size).toBe(1);
      if (itemDeal === "pantry") {
        expect(table.pantry).toHaveLength(10);
        expect(players.flatMap(({ hand }) => hand).filter((card) => card.startsWith("I"))).toEqual([]);
        const draw = table.pantry.at(-1);
        apply(table, player(players[0].id), { type: "move", turn: 1, roomId: "L01" });
        apply(table, player(players[0].id), { type: "summon-butler", turn: 1 });
        expect(players[0].hand).toContain(draw);
        expect(snapshot(table, player(players[0].id))).toMatchObject({
          me: { autoMarks: expect.arrayContaining([{ cardId: draw, sources: ["held"] }]) },
        });
        expect(snapshot(table, host)).not.toHaveProperty("me");
        expect(() => apply(table, player(players[0].id), { type: "summon-butler", turn: 1 })).toThrow();
      } else {
        expect(table.pantry).toEqual([]);
      }
    }
  });

  it.each([
    { count: 2, handSize: 14, leftovers: 0 },
    { count: 3, handSize: 9, leftovers: 1 },
    { count: 4, handSize: 7, leftovers: 0 },
    { count: 5, handSize: 5, leftovers: 3 },
    { count: 6, handSize: 4, leftovers: 4 },
    { count: 7, handSize: 4, leftovers: 0 },
    { count: 8, handSize: 3, leftovers: 4 },
    { count: 9, handSize: 3, leftovers: 1 },
    { count: 10, handSize: 2, leftovers: 8 },
  ])("deals $count detectives evenly and runs Inspector turn-ins to the end", ({ count, handSize, leftovers }) => {
    const table = newTable("ABCD23", createSchema.parse({ rules: { turnMode: "flexible", startingSeat: "first" } }).rules);
    const seats = SUSPECTS.slice(0, count).map(({ id }) => joinTable(table, { name: id, suspectId: id }));
    apply(table, host, { type: "deal", solution });
    expect(seats.map(({ hand }) => hand.length)).toEqual(Array(count).fill(handSize));
    expect(table.evidence).toHaveLength(leftovers);
    expect(new Set([...seats.flatMap(({ hand }) => hand), ...table.evidence]).size).toBe(28);
    for (const [index, seat] of seats.entries()) {
      expect(table.turn).toMatchObject({ number: index + 1, playerId: seat.id });
      apply(table, player(seat.id), { type: "end-turn", turn: index + 1 });
    }
    expect(table.turn).toMatchObject({ number: count + 1, playerId: seats[0].id });

    // First call: everyone is tied for most cards. Later calls ask every remaining detective.
    for (let round = 1; table.status === "active"; round++) {
      apply(table, host, { type: "interruption", interruption: { type: "turn_in_card", message: "Turn in", interruptionCount: round } });
      const { turnIn, lastTurnIn } = table;
      expect(turnIn?.playerIds).toHaveLength(count);
      for (const seat of seats) {
        apply(table, player(seat.id), { type: "choose-turn-in", turn: lastTurnIn!.turn, turnInId: lastTurnIn!.id, cardId: seat.hand[0] });
      }
      expect(table.publicCardEvents!.at(-1)!.cards).toHaveLength(count);
      expect(seats.every(({ hand }) => hand.length === handSize - round)).toBe(true);
    }
    expect(table.status).toBe("finished");
    expect(table.evidence).toHaveLength(28);
    expect(seats.every(({ retired }) => retired)).toBe(true);
  });

  it("seats up to one detective per suspect and no more", () => {
    expect(createSchema.parse({ rules: {} }).rules).toMatchObject({ minPlayers: 2, maxPlayers: 10 });
    expect(() => createSchema.parse({ rules: { maxPlayers: 11 } })).toThrow();
    expect(() => createSchema.parse({ rules: { minPlayers: 1 } })).toThrow();
    const table = newTable("ABCD23", createSchema.parse({ rules: {} }).rules);
    for (const { id } of SUSPECTS) joinTable(table, { name: id, suspectId: id });
    expect(() => joinTable(table, { name: "Extra", suspectId: "S01" })).toThrow("The lobby is full");
    expect(PLAYER_CONFIG).toMatchObject({ minPlayers: 3, maxPlayers: 5 });
  });

  it("enforces the verified board and mandatory movement and action by default", () => {
    const { table, players } = modelTable({ turnMode: "dvd" });
    const starting = player(players[0].id);
    expect(snapshot(table, host).table.turn?.legalDestinations.map(({ roomId }) => roomId))
      .toEqual(["L01", "L03", "L05", "L07", "L08"]);
    expect(() => apply(table, starting, { type: "accuse", turn: 1, cards: solution })).toThrow("Move before");
    expect(() => apply(table, starting, { type: "end-turn", turn: 1 })).toThrow("Move and take");
    expect(() => apply(table, starting, { type: "move", turn: 1, roomId: "L02" })).toThrow("unavailable");
    apply(table, starting, { type: "move", turn: 1, roomId: "L01" });
    expect(() => apply(table, starting, { type: "end-turn", turn: 1 })).toThrow("Move and take");
    const { itemId, locationId, timeId } = solution;
    apply(table, starting, { type: "suggest", turn: 1, cards: { itemId, locationId, timeId } });
    finishDisproofPacing(table);
    expect(table.suggestion).toMatchObject({ status: "undisproved", passedPlayerIds: players.slice(1).map(({ id }) => id) });
    expect(table.turn).toMatchObject({ number: 2, playerId: players[1].id });
  });

  it("clears the previous suggestion when a flexible turn takes an action without moving", () => {
    const { table, players } = modelTable();
    const first = player(players[0].id);
    players[1].roomId = "L03";
    apply(table, first, { type: "move", turn: 1, roomId: "L01" });
    const { itemId, locationId, timeId } = solution;
    apply(table, first, { type: "suggest", turn: 1, cards: { itemId, locationId, timeId } });
    finishDisproofPacing(table);
    apply(table, first, { type: "end-turn", turn: 1 });
    expect(snapshot(table, host).table.suggestion).toMatchObject({ turn: 1, status: "undisproved" });

    apply(table, player(players[1].id), { type: "summon-butler", turn: 2 });
    expect(snapshot(table, host).table).toMatchObject({
      turn: { number: 2, phase: "complete" },
      suggestion: null,
      suggestionHistory: [{ turn: 1, status: "undisproved" }],
    });
  });

  it("validates movement and supports custom connections and secret passages", () => {
    const rooms = [EVIDENCE_ROOM, ...Array.from({ length: 11 }, (_, i) => `L${String(i + 1).padStart(2, "0")}`)];
    const graph = Object.fromEntries(rooms.map((room) => [room, room === EVIDENCE_ROOM ? ["L02"] : [EVIDENCE_ROOM]]));
    const { table, players } = modelTable({ roomConnections: graph });
    const mover = player(players[0].id);
    expect(snapshot(table, host).table.turn?.legalDestinations).toEqual([{ roomId: "L02", via: "room" }]);
    expect(() => apply(table, mover, { type: "move", roomId: "L03", turn: 1 })).toThrow("That move is unavailable");
    expect(() => apply(table, player(players[1].id), { type: "move", roomId: "L02", turn: 1 })).toThrow("It is not your turn");
    expect(apply(table, mover, { type: "move", roomId: "L02", turn: 1 })).toMatchObject({
      type: "move", suspectId: "S02", fromRoomId: EVIDENCE_ROOM, toRoomId: "L02", via: "room",
    });
    expect(() => apply(table, mover, { type: "move", roomId: "L06", via: "secret-passage", turn: 1 })).toThrow();
    for (const [index, seat] of players.entries()) apply(table, player(seat.id), { type: "end-turn", turn: index + 1 });
    expect(snapshot(table, host).table.turn?.legalDestinations).toEqual([
      { roomId: EVIDENCE_ROOM, via: "room" },
      { roomId: "L06", via: "secret-passage" },
    ]);
    expect(() => apply(table, mover, { type: "move", roomId: "L06", via: "secret-passage", turn: 1 })).toThrow();
    apply(table, mover, { type: "move", roomId: "L06", via: "secret-passage", turn: 4 });
    expect(snapshot(table, host).table.positions.S02).toBe("L06");
  });

  it("finds the first matching responder when checking clockwise wraps to the first seat", () => {
    const { table, players } = modelTable();
    players[0].hand = ["S05", "T06"];
    players[1].hand = ["L03"];
    players[2].hand = ["I03"];
    apply(table, player(players[0].id), { type: "end-turn", turn: 1 });
    apply(table, player(players[1].id), { type: "end-turn", turn: 2 });
    const suggesting = player(players[2].id);
    apply(table, suggesting, { type: "move", roomId: "L03", turn: 3 });
    expect(() => apply(table, suggesting, { type: "suggest", turn: 3, cards: {
      suspectId: "S05", locationId: "L02", timeId: "T06",
    } })).toThrow();
    apply(table, suggesting, { type: "suggest", turn: 3, cards: {
      suspectId: "S05", locationId: "L03", timeId: "T06",
    } });
    const suggestionId = table.suggestion!.id;
    expect(table.suggestion?.responderId).toBe(players[0].id);
    expect(snapshot(table, player(players[0].id))).toMatchObject({ me: { disproofOptions: [] } });
    finishDisproofPacing(table);
    expect(snapshot(table, player(players[0].id))).toMatchObject({ me: { disproofOptions: ["S05", "T06"] } });
    expect(() => apply(table, suggesting, { type: "end-turn", turn: 3 })).toThrow("Wait for the responder");
    expect(() => apply(table, player(players[1].id), { type: "disprove", turn: 3, suggestionId, cardId: "S05" })).toThrow("Only the responder");
    expect(() => apply(table, player(players[0].id), { type: "disprove", turn: 3, suggestionId, cardId: "L03" })).toThrow("Choose an eligible card");
    apply(table, player(players[0].id), { type: "disprove", turn: 3, suggestionId, cardId: "T06" });
    expect(snapshot(table, suggesting)).toMatchObject({
      me: {
        shownCards: [{ suggestionId, responderId: players[0].id, cardId: "T06", turn: 3 }],
        autoMarks: expect.arrayContaining([
          { cardId: "I03", sources: ["held"] },
          { cardId: "T06", sources: expect.arrayContaining(["shown"]) },
        ]),
      },
    });
    expect(snapshot(table, player(players[0].id))).toMatchObject({ me: { shownCards: [], disproofOptions: [] } });
    expect(snapshot(table, host).table.suggestion).toMatchObject({ status: "disproved" });
    expect(() => apply(table, player(players[0].id), { type: "disprove", turn: 3, suggestionId, cardId: "S05" })).toThrow();
  });

  it("requires one face-up card per wrong category and eliminates only if the player owes more than they hold", () => {
    const { table, players } = modelTable();
    const actor = player(players[0].id);
    const hand = [...players[0].hand];
    const wrong = { ...solution, suspectId: "S02" };
    const publicEvidence = [...table.evidence];
    apply(table, actor, { type: "accuse", turn: 1, cards: wrong });
    expect(table.turn).toMatchObject({ phase: "surrender", number: 1 });
    expect(snapshot(table, host).table.evidence).toEqual(publicEvidence);
    expect(snapshot(table, host).table.lastAccusation).toEqual({
      playerId: players[0].id, turn: 1, correct: false, correctCount: 3,
    });
    expect(snapshot(table, actor)).toMatchObject({ me: { surrenderCount: 1, lastAccusation: { correctCount: 3 } } });
    expect(() => apply(table, player(players[1].id), { type: "surrender", turn: 1, cardIds: [hand[0]] })).toThrow();
    expect(() => apply(table, actor, { type: "surrender", turn: 1, cardIds: [solution.itemId] })).toThrow();
    apply(table, actor, { type: "surrender", turn: 1, cardIds: [hand[0]] });
    expect(table.evidence).toEqual([...publicEvidence, hand[0]]);
    expect(snapshot(table, host).table.publicCardEvents).toMatchObject([
      { id: "deal-leftovers", type: "deal-leftovers", turn: 1, cards: publicEvidence.map((cardId) => ({ cardId, playerId: null })) },
      { id: "surrender-1", type: "surrender", turn: 1, cards: [{ cardId: hand[0], playerId: players[0].id }] },
    ]);
    expect(players[0].hand).toEqual(hand.slice(1));
    expect(players[0].retired).toBe(false);

    players[1].hand = ["S07"];
    apply(table, player(players[1].id), { type: "accuse", turn: 2, cards: { ...wrong, itemId: "I02" } });
    expect(players[1].retired).toBe(true);
    expect(table.evidence).toContain("S07");
    expect(players[1].hand).toEqual([]);

    players[2].hand = ["T04"];
    const last = player(players[2].id);
    apply(table, last, { type: "accuse", turn: 3, cards: wrong });
    apply(table, last, { type: "surrender", turn: 3, cardIds: ["T04"] });
    expect(players[2].retired).toBe(false);
    expect(table.turn?.playerId).toBe(players[0].id);
  });

  it("opens the Case File when every detective is out, but not when the host closes the table", () => {
    const { table, players } = modelTable({ turnMode: "dvd" }, {}, ["S02", "S03"]);
    const wrong = { ...solution, suspectId: "S02", itemId: "I02" };
    for (const [index, seat] of players.entries()) {
      seat.hand = ["T09"].slice(0, index);
      seat.roomId = EVIDENCE_ROOM;
      table.turn = { number: index + 1, playerId: seat.id, phase: "action" };
      apply(table, player(seat.id), { type: "accuse", turn: index + 1, cards: wrong });
    }
    expect(table.status).toBe("finished");
    expect(snapshot(table, { role: "public" }).table).toMatchObject({ winnerPlayerId: null, revealedSolution: solution });

    const closed = modelTable().table;
    apply(closed, host, { type: "close" });
    expect(snapshot(closed, { role: "public" }).table.revealedSolution).toBeNull();
  });

  it("ends the case when the last human detective leaves a table of bots", () => {
    const table = newTable("BOTS23", createSchema.parse({}).rules);
    const human = joinTable(table, { name: "Solo", suspectId: "S01" });
    addBot(table);
    addBot(table);
    apply(table, host, { type: "deal", solution });
    apply(table, player(human.id), { type: "leave" });
    expect(table).toMatchObject({ status: "finished", turn: null, winnerPlayerId: null });
    expect(snapshot(table, host).table.revealedSolution).toEqual(solution);
  });

  it("automatically shows a single match and advances the default DVD turn", () => {
    const { table, players } = modelTable({ turnMode: "dvd" });
    players[1].hand = ["S05"];
    players[2].hand = ["S06"];
    const actor = player(players[0].id);
    apply(table, actor, { type: "move", turn: 1, roomId: "L01" });
    apply(table, actor, { type: "suggest", turn: 1, cards: { suspectId: "S05", itemId: "I01", timeId: "T01" } });
    expect(table.turn?.number).toBe(1);
    expect(players[0].shownCards).toEqual([]);
    finishDisproofPacing(table);
    expect(table.turn?.number).toBe(2);
    expect(table.suggestion).toMatchObject({ status: "disproved", turn: 1 });
    expect(snapshot(table, actor)).toMatchObject({ me: { shownCards: [{ cardId: "S05" }] } });
    expect(snapshot(table, host)).not.toHaveProperty("me");
    apply(table, player(players[1].id), { type: "move", turn: 2, roomId: "L01" });
    expect(snapshot(table, host).table.suggestion).toBeNull();
    expect(snapshot(table, host).table.suggestionHistory).toMatchObject([{ turn: 1, status: "disproved" }]);
    apply(table, player(players[1].id), { type: "summon-butler", turn: 2 });
    expect(snapshot(table, actor)).toMatchObject({ me: { pendingShownCards: [] } });
    expect(snapshot(table, player(players[1].id))).toMatchObject({
      me: { returnedCards: [{ cardId: "S05", turn: 1, reason: "automatic" }], pendingSentCards: [] },
    });
  });

  it("retires detectives who turn in their last card for Inspector Brown (owner rule)", () => {
    const { table, players } = modelTable();
    players[0].hand = [];
    players[1].hand = ["S04"];
    players[2].hand = ["T05", "L03"];
    const interrupt = (interruptionCount: number) => apply(table, host, {
      type: "interruption",
      interruption: { type: "turn_in_card", message: "Inspector Brown calls a halt to the evening.", interruptionCount },
    });
    interrupt(1);
    const announcement = snapshot(table, host).table.turnIn!;
    expect(announcement.scope).toBe("most-cards");
    expect(players[0].retired).toBe(true);
    expect(snapshot(table, player(players[0].id))).toMatchObject({ me: { turnIn: null } });
    const choose = (index: number, cardId: string, turnInId = announcement.id) => apply(table, player(players[index].id), {
      type: "choose-turn-in", turn: table.lastTurnIn!.turn, turnInId, cardId,
    });
    choose(2, "T05");
    expect(table.players.map(({ retired }) => retired)).toEqual([true, false, false]);
    interrupt(2);
    const second = snapshot(table, host).table.turnIn!;
    choose(1, "S04", second.id);
    choose(2, "L03", second.id);
    expect(table.players.map(({ hand }) => hand)).toEqual([[], [], []]);
    expect(table.players.every(({ retired }) => retired)).toBe(true);
    expect(snapshot(table, host).table).toMatchObject({ status: "finished", revealedSolution: solution, turn: null, turnIn: null });
    expect(snapshot(table, host).table.publicCardEvents.at(-1)?.cards).toEqual([
      { cardId: "S04", playerId: players[1].id }, { cardId: "L03", playerId: players[2].id },
    ]);
  });

  it("advances past a retired active player and preserves legacy public evidence", () => {
    const { table, players } = modelTable();
    delete table.publicCardEvents;
    const oldEvidence = [...table.evidence];
    players[0].hand = [];
    players[1].hand = ["S04", "S05"];
    players[2].hand = ["T05"];
    apply(table, host, {
      type: "interruption", interruption: { type: "turn_in_card", message: "Most cards", interruptionCount: 1 },
    });
    const turnIn = snapshot(table, host).table.turnIn!;
    const choice = { type: "choose-turn-in", turn: 1, turnInId: turnIn.id, cardId: "S04" };
    expect(snapshot(table, player(players[2].id))).toMatchObject({ me: { turnIn: null } });
    expect(() => apply(table, player(players[2].id), { ...choice, cardId: "T05" })).toThrow("did not ask you");
    apply(table, player(players[1].id), choice);
    expect(table.turn).toMatchObject({ number: 2, playerId: players[1].id, phase: "move" });
    expect(snapshot(table, host).table.publicCardEvents[0]).toMatchObject({
      type: "legacy-evidence", cards: oldEvidence.map((cardId) => ({ cardId, playerId: null })),
    });
  });

  it("stages room items and unlocks and privately inspects an item without moving it into a hand", () => {
    const { table, players } = modelTable({ turnMode: "dvd" }, {
      butlerOnTurn: 2,
      inspectorNotes: ["private note"],
      inspectorNoteTurns: [2],
      lockedPaths: [{ from: EVIDENCE_ROOM, to: "L03", opensOnTurn: 2 }],
      observations: [{ roomId: "L01", onTurn: 1, scene: "A blue vase", question: "Which color?", choices: ["Red", "Blue", "Gold"], answer: 1 }],
    });
    const actor = player(players[0].id);
    expect(snapshot(table, host).table).toMatchObject({ butlerAvailable: false, inspectorNoteIds: [], itemRooms: ["L01"], pantryCount: 9 });
    expect(snapshot(table, host).table.turn?.legalDestinations.map(({ roomId }) => roomId)).not.toContain("L03");
    apply(table, actor, { type: "move", turn: 1, roomId: "L01" });
    const oldHand = [...players[0].hand];
    apply(table, actor, { type: "look-at-item", turn: 1 });
    expect(snapshot(table, actor)).toMatchObject({ me: { observation: { choices: ["Red", "Blue", "Gold"] } } });
    expect(JSON.stringify(snapshot(table, host))).not.toContain("A blue vase");
    expect(snapshot(table, player(players[1].id))).toMatchObject({ me: { observation: null, observations: [] } });
    apply(table, actor, { type: "answer-observation", turn: 1, choice: 1 });
    expect(players[0].hand).toEqual(oldHand);
    expect(snapshot(table, actor)).toMatchObject({ me: { observations: [{ cardId: expect.stringMatching(/^I/) }], autoMarks: expect.arrayContaining([{ cardId: expect.stringMatching(/^I/), sources: ["inspected"] }]) } });
    expect(snapshot(table, host).table.turn?.legalDestinations).toContainEqual({ roomId: "L03", via: "room" });
    expect(snapshot(table, host).table).toMatchObject({ butlerAvailable: true, inspectorNoteIds: ["note1"], itemRooms: ["L01"] });
  });

  it("advances after unanswered suggestions and handles wrong and correct accusations", () => {
    const { table, players } = modelTable({ wrongAccusation: "retire" });
    apply(table, player(players[0].id), { type: "accuse", turn: 1, cards: { ...solution, suspectId: "S02" } });
    expect(table.players[0].retired).toBe(true);
    expect(table.turn).toMatchObject({ playerId: players[1].id, number: 2 });
    apply(table, player(players[1].id), { type: "move", roomId: "L01", turn: 2 });
    expect(() => apply(table, player(players[1].id), { type: "accuse", turn: 2, cards: solution })).toThrow("Evidence Room");
    const { itemId, locationId, timeId } = solution;
    apply(table, player(players[1].id), { type: "suggest", turn: 2, cards: { itemId, locationId, timeId } });
    finishDisproofPacing(table);
    expect(table.suggestion).toMatchObject({ status: "undisproved", responderId: null });
    apply(table, player(players[1].id), { type: "end-turn", turn: 2 });
    apply(table, player(players[2].id), { type: "accuse", turn: 3, cards: solution });
    expect(snapshot(table, host).table).toMatchObject({
      status: "finished", winnerPlayerId: players[2].id, turn: null,
      lastAccusation: { playerId: players[2].id, turn: 3, correct: true },
    });
    expect(snapshot(table, host).table).not.toHaveProperty("solution");
  });
});

function tableD1(board?: number[]) {
  const rows = new Map<string, { revision: number; state: string }>();
  return {
    prepare: (sql: string) => {
      if (sql.startsWith("SELECT jpeg_base64")) return { first: async () => board ? btoa(String.fromCharCode(...board)) : null };
      return {
        bind: (...values: unknown[]) => ({
          first: async () => rows.get(values[0] as string) ?? null,
          run: async () => {
            const insert = sql.startsWith("INSERT");
            const [code, state] = (insert ? values : [values[1], values[0]]) as [string, string];
            const current = rows.get(code);
            const canWrite = insert ? !current : current?.revision === values[2];
            if (canWrite) rows.set(code, { state, revision: (current?.revision ?? 0) + 1 });
            return { meta: { changes: canWrite ? 1 : 0 } };
          },
        }),
      };
    },
  } as unknown as D1Database;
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

function harness(board?: number[]) {
  const db = tableD1(board);
  const app = new Hono<{ Bindings: CloudflareBindings }>().route("/api/table", routes);
  const sockets: WebSocket[] = [];
  let now = 1_000_000;
  const storageByName = new Map<string, Map<string, unknown>>();
  const alarms = new Map<string, number>();
  const hubs = new Map<string, DigitalTableHub>();
  const getHub = (name: string) => {
    if (!hubs.has(name)) {
      if (!storageByName.has(name)) storageByName.set(name, new Map());
      const entries = storageByName.get(name)!;
      const storage = {
        get: async (key: string) => entries.get(key),
        put: async (key: string, value: unknown) => { entries.set(key, value); },
        delete: async (key: string) => entries.delete(key),
        getAlarm: async () => alarms.get(name) ?? null,
        setAlarm: async (at: number) => { alarms.set(name, at); },
        deleteAlarm: async () => alarms.delete(name),
      };
      const state = { getWebSockets: () => sockets, storage } as unknown as DurableObjectState;
      hubs.set(name, new DigitalTableHub(state, db, async (themeId, onProgress) => {
        onProgress({ stage: "timeline", message: "Verified the timeline.", progress: 18, elapsedMs: 4 });
        return generateScenarioWithPlan({ themeId }).scenario;
      }, { now: () => now }));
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
    advance: async (code: string, elapsed: number) => {
      const name = `digital:${code}`;
      now += elapsed;
      if ((alarms.get(name) ?? Infinity) > now) return;
      alarms.delete(name);
      await getHub(name).alarm();
    },
  };
}

describe("digital table HTTP and socket privacy", () => {
  it.each(["closed", "finished", 403, 404] as const)("clears saved host and player access on resume from %s", async (outcome) => {
    const { request, subscribe, restart } = harness();
    const { table, hostToken } = await (await request("", "POST", {
      rules: { startingSeat: "first", turnMode: "flexible" },
    })).json<PublicSnapshot & { hostToken: string }>();
    const code = table.code;
    const path = `/${code}`;
    const { playerToken } = await (await request(`${path}/join`, "POST", { name: "Alex", suspectId: "S02" })).json<JoinResponse>();
    await request(`${path}/join`, "POST", { name: "Sam", suspectId: "S03" });
    const wires = await Promise.all([undefined, hostToken, playerToken].map((token) => subscribe(code, token)));

    const storage = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    });
    vi.stubGlobal("fetch", (url: string, init: RequestInit) => {
      const token = new Headers(init.headers).get("Authorization")?.slice(7);
      return request(url.replace("/api/table/sessions", ""), init.method, undefined, token);
    });
    try {
      storeToken("host", code, hostToken);
      storeToken("player", code, playerToken);
      expect(await canResumeTable("host", code)).toBe(true);
      expect(await canResumeTable("player", code)).toBe(true);

      if (outcome === "closed") {
        expect((await request(`${path}/close`, "POST", undefined, hostToken)).status).toBe(200);
        for (const wire of wires) expect(wire.messages.at(-1)).toMatchObject({ type: "update", table: { status: "closed" } });
      } else if (outcome === "finished") {
        expect((await request(`${path}/deal`, "POST", { solution }, hostToken)).status).toBe(200);
        expect((await request(`${path}/accuse`, "POST", { turn: 1, cards: solution }, playerToken)).status).toBe(200);
      } else {
        vi.stubGlobal("fetch", () => Promise.resolve(Response.json({ error: "Unavailable" }, { status: outcome })));
      }
      restart(code);
      for (const role of ["host", "player"] as const) {
        expect(await canResumeTable(role, code)).toBe(false);
        expect(loadToken(role, code)).toBeUndefined();
        expect(latestTableCode(role)).toBeNull();
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("frees a lobby suspect, revokes the old credential, and updates the remaining clients", async () => {
    const { request, subscribe } = harness();
    const { table, hostToken } = await (await request("", "POST")).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const old = await (await request(`${path}/join`, "POST", { name: "Alex", suspectId: "S02" })).json<JoinResponse>();
    expect((await request(`${path}/request-start`, "POST", { themeId: "DEV01" }, old.playerToken)).status).toBe(200);
    const hostWire = await subscribe(table.code, hostToken);
    const oldWire = await subscribe(table.code, old.playerToken);
    expect((await request(`${path}/leave`, "POST", undefined, hostToken)).status).toBe(403);
    const left = await request(`${path}/leave`, "POST", undefined, old.playerToken);
    expect(left.status).toBe(200);
    expect(await left.json()).not.toHaveProperty("me");
    expect(hostWire.messages.at(-1)).toMatchObject({ table: { players: [], startRequest: null } });
    expect(oldWire.closed).toEqual([1008]);
    expect((await request(path, "GET", undefined, old.playerToken)).status).toBe(403);
    expect((await request(`${path}/join`, "POST", { name: "Sam", suspectId: "S02" })).status).toBe(201);
  });

  it("retires an active player, reveals their hand to everyone, and advances their turn", async () => {
    const { request, subscribe } = harness();
    const { table, hostToken } = await (await request("", "POST", {
      rules: { startingSeat: "first" },
    })).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const first = await (await request(`${path}/join`, "POST", { name: "Alex", suspectId: "S02" })).json<JoinResponse>();
    const second = await (await request(`${path}/join`, "POST", { name: "Sam", suspectId: "S03" })).json<JoinResponse>();
    expect((await request(`${path}/deal`, "POST", { solution }, hostToken)).status).toBe(200);
    const hand = (await (await request(path, "GET", undefined, first.playerToken)).json<PlayerSnapshot>()).me.hand;
    const wire = await subscribe(table.code, second.playerToken);
    expect((await request(`${path}/leave`, "POST", undefined, first.playerToken)).status).toBe(200);
    expect((await request(path, "GET", undefined, first.playerToken)).status).toBe(403);
    expect(wire.messages.at(-1)).toMatchObject({
      table: {
        status: "active",
        players: [{ id: first.me.playerId, retired: true }, { id: second.me.playerId, retired: false }],
        evidence: expect.arrayContaining(hand),
        turn: { number: 2, playerId: second.me.playerId, phase: "move" },
      },
    });
  });

  it("shows saved private notes in the phone reader after reload and reconnect", async () => {
    const { request, subscribe, restart } = harness();
    const { table, hostToken } = await (await request("", "POST")).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const { playerToken } = await (await request(`${path}/join`, "POST", { name: "Alex", suspectId: "S02" })).json<JoinResponse>();
    await request(`${path}/join`, "POST", { name: "Sam", suspectId: "S03" });
    expect((await request(`${path}/deal`, "POST", { solution }, hostToken)).status).toBe(200);

    const notes = "Check the Library.\nAsk about Tea Time.";
    const saved = await request(`${path}/pad`, "PATCH", { notes }, playerToken);
    expect(saved.status).toBe(200);
    const savedView = await saved.json<PlayerSnapshot>();
    expect(savedView.me).toMatchObject({ notes, privateVersion: 1 });

    const eliminations = { suspects: ["S04"], items: [], locations: [], times: [] };
    expect((await request(`${path}/pad`, "PATCH", { eliminations }, playerToken)).status).toBe(200);
    restart(table.code);
    const reloaded = await (await request(path, "GET", undefined, playerToken)).json<PlayerSnapshot>();
    expect(reloaded.me).toMatchObject({ notes, eliminations, privateVersion: 2 });
    const reconnected = await subscribe(table.code, playerToken);
    expect(reconnected.messages).toMatchObject([{ type: "snapshot", me: reloaded.me }]);

    const notebook = renderToStaticMarkup(createElement(PrivateNotes, {
      me: reloaded.me, onSave: async () => false,
    }));
    expect(notebook).toContain("Detective’s Notes");
    for (const line of notes.split("\n")) expect(notebook).toContain(`>${line}</span>`);
    // Each entry carries the tags found in its text (item 42).
    expect(notebook).toContain(">Library</button>");
    expect(notebook).toContain(">Tea Time</button>");
  });

  it("lets the lead request a case theme and leaves final start to the host", async () => {
    const { request, subscribe } = harness();
    const { table, hostToken } = await (await request("", "POST")).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const wire = await subscribe(table.code);
    const lead = await (await request(`${path}/join`, "POST", { name: "Lead", suspectId: "S02" })).json<JoinResponse>();
    const guest = await (await request(`${path}/join`, "POST", { name: "Guest", suspectId: "S03" })).json<JoinResponse>();
    const theme = { themeId: "DEV01" };
    expect((await request(`${path}/request-start`, "POST", theme)).status).toBe(403);
    expect((await request(`${path}/request-start`, "POST", theme, guest.playerToken)).status).toBe(403);
    expect((await request(`${path}/request-start`, "POST", theme, lead.playerToken)).status).toBe(200);
    expect(wire.messages.at(-1)).toMatchObject({ table: {
      status: "lobby", leadPlayerId: lead.me.playerId, startRequest: { playerId: lead.me.playerId, ...theme },
    } });
    const published = wire.messages.length;
    expect((await request(`${path}/request-start`, "POST", theme, lead.playerToken)).status).toBe(200);
    expect(wire.messages).toHaveLength(published);
    expect((await request(`${path}/start`, "POST", {}, lead.playerToken)).status).toBe(403);
    const started = await request(`${path}/start`, "POST", {}, hostToken);
    expect(started.status).toBe(200);
    const active = (await started.json<PublicSnapshot>()).table;
    expect(active.caseSettings).toMatchObject({ theme: { id: theme.themeId }, difficulty: "expert" });
    expect(active.turnOrder).toHaveLength(2);
    expect(active.turn?.playerId).toBe(active.turnOrder[0]);
    expect((await request(`${path}/request-start`, "POST", {}, lead.playerToken)).status).toBe(409);
  });

  it("starts a generated case only for the host and returns a redacted deal", async () => {
    const { request, subscribe, restart, advance } = harness();
    const { table, hostToken } = await (await request("", "POST", {})).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const start = () => request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken);
    expect((await request(`${path}/start`, "POST", { themeId: "DEV01" })).status).toBe(403);
    expect((await start()).status).toBe(409);
    const tokens = await Promise.all(["S01", "S02", "S03"].map(async (suspectId) => {
      const joined = await request(`${path}/join`, "POST", { name: suspectId, suspectId });
      expect(joined.status).toBe(201);
      return (await joined.json<{ playerToken: string }>()).playerToken;
    }));
    const hostSocket = await subscribe(table.code, hostToken);
    const publicSocket = await subscribe(table.code);
    const playerSocket = await subscribe(table.code, tokens[0]);
    const starts = await Promise.all([start(), start()]);
    expect(starts.map(({ status }) => status).sort()).toEqual([200, 409]);
    const deal = await starts.find(({ status }) => status === 200)!.json<PublicSnapshot>();
    expect(Object.keys(deal)).toEqual(["table"]);
    expect(deal.table).toMatchObject({ status: "active", revealedSolution: null, pantryCount: 10 });
    const { scenario } = generateScenarioWithPlan({ themeId: "DEV01" });
    expect(deal.table.opening).toBe(scenario.narrative.opening);
    expect(deal.table.closing).toBeNull();
    expect(hostSocket.messages.at(-1)).toMatchObject({ table: { opening: deal.table.opening, closing: null } });
    expect(hostSocket.messages).toContainEqual({
      type: "case-progress", code: table.code,
      progress: { stage: "timeline", message: "Verified the timeline.", progress: 18, elapsedMs: 4 },
    });
    expect(publicSocket.messages.every((message) => message.type !== "case-progress")).toBe(true);
    expect(playerSocket.messages.every((message) => message.type !== "case-progress")).toBe(true);
    expect(JSON.stringify(deal)).not.toMatch(/"solution"|"inspectorNotes"|"hand"/);
    restart(table.code);
    const restored = await (await request(path)).json<PublicSnapshot>();
    expect(restored.table).toEqual(deal.table);

    // Play through the normal DVD turn boundaries so the closing can surface only
    // after an accusation correctly names all four cards.
    const seats = await Promise.all(tokens.map(async (token) => {
      const { me } = await (await request(path, "GET", undefined, token)).json<PlayerSnapshot>();
      return [me.playerId, token] as const;
    }));
    const byId = new Map(seats);
    let current = restored.table;
    for (let turn = 1; turn <= 3; turn++) {
      const token = byId.get(current.turn!.playerId);
      expect((await request(`${path}/move`, "POST", { turn, roomId: "L01" }, token)).status).toBe(200);
      const { suspectId, itemId, timeId } = scenario.solution;
      const action = await request(`${path}/suggest`, "POST", { turn, cards: { suspectId, itemId, timeId } }, token);
      expect(action.status).toBe(200);
      for (let seat = 1; seat < tokens.length; seat++) await advance(table.code, DISPROOF_STEP_MS);
      current = (await (await request(path)).json<PublicSnapshot>()).table;
    }
    const winner = byId.get(current.turn!.playerId);
    expect((await request(`${path}/move`, "POST", { turn: 4, roomId: EVIDENCE_ROOM }, winner)).status).toBe(200);
    const won = await request(`${path}/accuse`, "POST", { turn: 4, cards: scenario.solution }, winner);
    expect((await won.json<PublicSnapshot>()).table).toMatchObject({
      status: "finished", revealedSolution: scenario.solution, closing: scenario.narrative.closing,
    });
  });

  it("serves a private board only to authenticated participants of an active table", async () => {
    const image = [255, 216, 123, 255, 217];
    const { request } = harness(image);
    const { table, hostToken } = await (await request("", "POST", { rules: { minPlayers: 2 } })).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    const board = `${path}/board`;
    const outsiders = await (await request("", "POST", {})).json<{ hostToken: string }>();
    expect((await request(board, "GET", undefined, hostToken)).status).toBe(404);
    const seat = await (await request(`${path}/join`, "POST", { suspectId: "S01", name: "Alex" })).json<JoinResponse>();
    await request(`${path}/join`, "POST", { suspectId: "S02", name: "Sam" });
    expect((await request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken)).status).toBe(200);
    for (const token of [undefined, outsiders.hostToken, "invalid-token"]) {
      expect((await request(board, "GET", undefined, token)).status).toBe(403);
    }
    for (const token of [hostToken, seat.playerToken]) {
      const response = await request(board, "GET", undefined, token);
      expect(response.status).toBe(200);
      expect(response.headers.get("Content-Type")).toBe("image/jpeg");
      expect(response.headers.get("Cache-Control")).toBe("private, no-store");
      expect([...new Uint8Array(await response.arrayBuffer())]).toEqual(image);
    }
    await request(`${path}/close`, "POST", undefined, hostToken);
    expect((await request(board, "GET", undefined, seat.playerToken)).status).toBe(404);
  });

  it("responds with 404 for an active table with no seeded board", async () => {
    const { request } = harness();
    const { table, hostToken } = await (await request("", "POST", { rules: { minPlayers: 2 } })).json<PublicSnapshot & { hostToken: string }>();
    const path = `/${table.code}`;
    await request(`${path}/join`, "POST", { suspectId: "S01", name: "Alex" });
    await request(`${path}/join`, "POST", { suspectId: "S02", name: "Sam" });
    await request(`${path}/start`, "POST", { themeId: "DEV01" }, hostToken);
    expect((await request(`${path}/board`, "GET", undefined, hostToken)).status).toBe(404);
  });

  it("keeps hands, private notes and actual disproof deliveries scoped to their owners", async () => {
    const { request, subscribe, restart, advance } = harness();
    const created = await request("", "POST", { rules: { itemDeal: "initial", turnMode: "flexible", startingSeat: "first" } });
    expect(created.status).toBe(201);
    const { table: lobby, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${lobby.code}`;
    const seats: JoinResponse[] = [];
    for (const suspectId of ["S02", "S03", "S04"]) {
      const response = await request(`${path}/join`, "POST", { name: suspectId, suspectId });
      expect(response.status).toBe(201);
      seats.push(await response.json<JoinResponse>());
    }
    const [first, second, third] = seats;

    expect((await request(`${path}/deal`, "POST", { solution }, first.playerToken)).status).toBe(403);
    const inspectorText = "private inspector clue supplied by host";
    const deal = await request(`${path}/deal`, "POST", {
      solution, inspectorNotes: [inspectorText], butlerClues: ["A public clue from Ashe"],
    }, hostToken);
    expect(deal.status).toBe(200);
    expect(await deal.text()).not.toContain(inspectorText);
    expect((await request(`${path}/join`, "POST", { name: "late", suspectId: "S05" })).status).toBe(409);
    expect((await request(path, "GET", undefined, "0".repeat(32))).status).toBe(403);
    const outsider = await subscribe(lobby.code, "0".repeat(32));
    expect(outsider.closed).toEqual([1008]);
    expect(outsider.messages).toEqual([]);

    const publicWire = await subscribe(lobby.code);
    const hostWire = await subscribe(lobby.code, hostToken);
    const firstWire = await subscribe(lobby.code, first.playerToken);
    const secondWire = await subscribe(lobby.code, second.playerToken);
    const thirdWire = await subscribe(lobby.code, third.playerToken);
    const own = await (await request(path, "GET", undefined, first.playerToken)).json<PlayerSnapshot>();
    const other = await (await request(path, "GET", undefined, second.playerToken)).json<PlayerSnapshot>();
    expect(own.me.hand).toHaveLength(12);
    expect(other.me.hand).toHaveLength(12);
    expect(own.me.hand.filter((card: string) => other.me.hand.includes(card))).toEqual([]);
    for (const token of [undefined, hostToken]) {
      const response = await request(path, "GET", undefined, token);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      const body = await response.json<PublicSnapshot>();
      expect(Object.keys(body)).toEqual(["table"]);
      expect(Object.keys(body.table.players[0]).sort()).toEqual(["id", "name", "retired", "suspectId"]);
      expect(body.table).not.toHaveProperty("solution");
    }

    const counts = [publicWire, hostWire, secondWire, thirdWire].map(({ messages }) => messages.length);
    const notes = "private scratchpad from player one";
    expect((await request(`${path}/pad`, "PATCH", { notes }, first.playerToken)).status).toBe(200);
    expect(firstWire.messages.at(-1)).toMatchObject({ table: { version: own.table.version }, me: { notes, privateVersion: 1 } });
    expect([publicWire, hostWire, secondWire, thirdWire].map(({ messages }) => messages.length)).toEqual(counts);
    for (const token of [undefined, hostToken, second.playerToken]) {
      expect(await (await request(path, "GET", undefined, token)).text()).not.toContain(notes);
    }
    expect((await request(`${path}/pad`, "PATCH", { notes, playerId: second.me.playerId }, first.playerToken)).status).toBe(400);

    const matching = other.me.hand.find((card) => !card.startsWith("L"))!;
    const cardFields = { S: "suspectId", I: "itemId", L: "locationId", T: "timeId" } as const;
    const category = cardFields[matching[0] as keyof typeof cardFields];
    const roomId = "L01";
    const cards = { ...solution, [category]: matching, locationId: roomId };
    const omitted = (Object.keys(cards) as Array<keyof typeof cards>).find((key) => key !== category)!;
    const suggestionCards: Partial<typeof cards> = { ...cards };
    delete suggestionCards[omitted];

    const moves = await Promise.all([
      request(`${path}/move`, "POST", { roomId, turn: 1 }, first.playerToken),
      request(`${path}/move`, "POST", { roomId, turn: 1 }, first.playerToken),
    ]);
    expect(moves.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(publicWire.messages.at(-1)).toMatchObject({
      event: { type: "move", fromRoomId: EVIDENCE_ROOM, toRoomId: roomId, suspectId: "S02" },
    });
    const suggested = await request(`${path}/suggest`, "POST", { cards: suggestionCards, turn: 1 }, first.playerToken);
    expect(suggested.status).toBe(200);
    const suggestionId = (await suggested.json<PublicSnapshot>()).table.suggestion!.id;
    const step = { suggestionId, index: 0, playerId: second.me.playerId, canDisprove: true };
    for (const wire of [publicWire, hostWire, firstWire, secondWire, thirdWire]) {
      expect(wire.messages.at(-1)).toMatchObject({
        event: { type: "disproof-step", turn: 1, step },
        table: { disproofSteps: [step], currentDisproofStep: step },
      });
    }
    expect(secondWire.messages.at(-1)).toMatchObject({ me: { disproofOptions: [] } });
    const choice = { suggestionId, turn: 1, cardId: matching };
    expect((await request(`${path}/disprove`, "POST", choice, second.playerToken)).status).toBe(409);
    await advance(lobby.code, DISPROOF_STEP_MS - 1);
    expect(secondWire.messages.at(-1)).toMatchObject({ me: { disproofOptions: [] } });
    restart(lobby.code);
    const resumed = await subscribe(lobby.code, second.playerToken);
    expect(resumed.messages.at(-1)).toMatchObject({ table: { disproofSteps: [step], currentDisproofStep: step } });
    await advance(lobby.code, 1);
    expect(secondWire.messages.at(-1)).toMatchObject({ me: { disproofOptions: expect.arrayContaining([matching]) } });
    expect(publicWire.messages.at(-1)).toMatchObject({ table: { disproofSteps: [step], currentDisproofStep: null } });
    expect(thirdWire.messages.at(-1)).toMatchObject({ me: { disproofOptions: [] } });
    const waitingInterruption = await request(`${path}/interruption`, "POST", {
      interruption: { type: "turn_in_card", interruptionCount: 1, message: "Most cards" },
    }, hostToken);
    expect(waitingInterruption.status).toBe(409);
    expect((await request(`${path}/disprove`, "POST", choice, third.playerToken)).status).toBe(403);
    expect((await request(`${path}/disprove`, "POST", choice, second.playerToken)).status).toBe(200);
    expect(firstWire.messages.at(-1)).toMatchObject({ me: { shownCards: [{ suggestionId, cardId: matching }] } });
    for (const wire of [publicWire, hostWire, secondWire, thirdWire]) {
      expect(JSON.stringify(wire.messages)).not.toContain(notes);
      expect(wire.messages.at(-1)).toMatchObject({ table: { suggestion: { status: "disproved" } }, event: null });
      expect(wire.messages.at(-1)).not.toHaveProperty("table.suggestion.cardId");
    }
    expect(publicWire.messages.every((message) => !("me" in message))).toBe(true);
    expect(hostWire.messages.every((message) => !("me" in message))).toBe(true);
    expect(secondWire.messages.at(-1)).toMatchObject({ me: { hand: other.me.hand, notes: "", shownCards: [] } });
    expect(thirdWire.messages.at(-1)).toMatchObject({ me: { notes: "", shownCards: [] } });

    expect((await request(`${path}/end-turn`, "POST", { turn: 1 }, first.playerToken)).status).toBe(200);
    restart(lobby.code);
    const sent = await subscribe(lobby.code, second.playerToken);
    expect(sent.messages.at(-1)).toMatchObject({ me: { pendingSentCards: [{ suggestionId, cardId: matching }] } });
    const received = await subscribe(lobby.code, first.playerToken);
    expect(received.messages.at(-1)).toMatchObject({ me: { pendingShownCards: [{ suggestionId, cardId: matching }] } });
    const unaffected = [publicWire, hostWire, thirdWire].map(({ messages }) => messages.length);
    const acknowledgment = { turn: 1, suggestionId };
    expect((await request(`${path}/ack-shown-card`, "POST", acknowledgment, second.playerToken)).status).toBe(403);
    expect((await request(`${path}/ack-shown-card`, "POST", acknowledgment, first.playerToken)).status).toBe(200);
    expect((await request(`${path}/ack-shown-card`, "POST", acknowledgment, first.playerToken)).status).toBe(200);
    expect(received.messages.at(-1)).toMatchObject({ me: { pendingShownCards: [], returnedCards: [] } });
    expect(sent.messages.at(-1)).toMatchObject({
      me: { pendingSentCards: [], returnedCards: [{ suggestionId, cardId: matching, turn: 1, reason: "acknowledged" }] },
    });
    expect([publicWire, hostWire, thirdWire].map(({ messages }) => messages.length)).toEqual(unaffected);
    expect((await request(`${path}/move`, "POST", { turn: 2, roomId: "L03" }, second.playerToken)).status).toBe(200);
    expect((await request(`${path}/read-inspector-note`, "POST", { turn: 2, noteId: "note1" }, second.playerToken)).status).toBe(200);
    expect(secondWire.messages.at(-1)).toMatchObject({ me: { inspectorNotes: [{ id: "note1", text: inspectorText }] } });
    for (const wire of [publicWire, hostWire, firstWire, thirdWire]) {
      expect(JSON.stringify(wire.messages)).not.toContain(inspectorText);
    }
    expect((await request(`${path}/end-turn`, "POST", { turn: 2 }, second.playerToken)).status).toBe(200);
    expect((await request(`${path}/move`, "POST", { turn: 3, roomId: "L05" }, third.playerToken)).status).toBe(200);
    const summoned = await request(`${path}/summon-butler`, "POST", { turn: 3 }, third.playerToken);
    expect(summoned.status).toBe(200);
    expect(publicWire.messages.at(-1)).toMatchObject({ table: { lastButlerClue: { turn: 3, text: "A public clue from Ashe" } } });

    restart(lobby.code);
    const reloaded = await (await request(path, "GET", undefined, first.playerToken)).json<PlayerSnapshot>();
    expect(reloaded.me).toMatchObject({ notes, hand: own.me.hand, shownCards: [{ suggestionId, cardId: matching }] });
    const recovered = await subscribe(lobby.code, first.playerToken);
    expect(recovered.messages).toMatchObject([{ type: "snapshot", me: reloaded.me }]);
  });

  it("ingests existing Inspector announcements and reveals sealed choices together after reconnect", async () => {
    const { request, subscribe, restart } = harness();
    const created = await request("", "POST", { rules: { startingSeat: "first" } });
    const { table: lobby, hostToken } = await created.json<PublicSnapshot & { hostToken: string }>();
    const path = `/${lobby.code}`;
    const seats: JoinResponse[] = [];
    for (const suspectId of ["S02", "S03", "S04"]) {
      seats.push(await (await request(`${path}/join`, "POST", { suspectId, name: suspectId })).json<JoinResponse>());
    }
    await request(`${path}/deal`, "POST", { solution }, hostToken);
    const board = await subscribe(lobby.code);
    const phones = await Promise.all(seats.map(({ playerToken }) => subscribe(lobby.code, playerToken)));
    const message = "A firm knock interrupts the evening. Each player must turn in one card face up in the Evidence Room. If you have no cards left, you are eliminated.";
    const interruption = { interruption: { type: "turn_in_card", interruptionCount: 2, message, nextAtMinutes: 80 } };
    expect((await request(`${path}/interruption`, "POST", interruption, seats[0].playerToken)).status).toBe(403);
    const started = await request(`${path}/interruption`, "POST", interruption, hostToken);
    expect(started.status).toBe(200);
    const announcement = (await started.json<PublicSnapshot>()).table.turnIn!;
    expect(announcement).toMatchObject({ type: "turn_in_card", scope: "everyone", message, interruptionCount: 2 });
    const cards = phones.map(({ messages }) => (messages.at(-1) as PlayerSnapshot).me.hand[0]);
    const choose = (index: number, cardId = cards[index]) => request(`${path}/choose-turn-in`, "POST", {
      turn: announcement.turn, turnInId: announcement.id, cardId,
    }, seats[index].playerToken);
    expect((await choose(0, cards[1])).status).toBe(409);
    expect((await request(`${path}/move`, "POST", { turn: 1, roomId: "L01" }, seats[0].playerToken)).status).toBe(409);
    const before = board.messages.length;
    expect((await choose(0)).status).toBe(200);
    expect((await request(`${path}/interruption`, "POST", interruption, hostToken)).status).toBe(200);
    expect(board.messages).toHaveLength(before);
    expect(phones[1].messages.at(-1)).toMatchObject({ me: { turnIn: { selectedCardId: null } } });
    restart(lobby.code);
    const reconnect = await subscribe(lobby.code, seats[0].playerToken);
    expect(reconnect.messages.at(-1)).toMatchObject({ me: { turnIn: { selectedCardId: cards[0] } } });
    expect((await choose(1)).status).toBe(200);
    expect((await choose(2)).status).toBe(200);
    expect(board.messages.at(-1)).toMatchObject({ table: { turnIn: null, lastTurnIn: announcement } });
    const reveal = (board.messages.at(-1) as PublicSnapshot).table.publicCardEvents.at(-1);
    expect(reveal).toEqual({
      id: announcement.id, type: "long-game-turn-in", turn: 1,
      cards: cards.map((cardId, index) => ({ cardId, playerId: seats[index].me.playerId })),
    });
    for (const [index, phone] of phones.entries()) {
      const view = (phone.messages.at(-1) as PlayerSnapshot).me;
      expect(view.hand).not.toContain(cards[index]);
      expect(view.autoMarks).toEqual(expect.arrayContaining(cards.map((cardId) => ({ cardId, sources: ["public"] }))));
    }
    expect((await choose(2)).status).toBe(200);
    expect(board.messages).toHaveLength(before + 1);
  });
});
