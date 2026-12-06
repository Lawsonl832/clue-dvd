import { describe, expect, it } from "vitest";
import { generateScenarioWithPlan } from "../services/scenario-generator";
import {
  advanceCaseClock, advanceDisproof, applyCommand, configureGeneratedCase, DISPROOF_STEP_MS, joinTable, newTable,
  nextCaseAlarm, snapshot,
} from "./model";
import { commandSchema, createSchema, EVIDENCE_ROOM, type CommandInput } from "./rules";

const host = { role: "host" } as const;
const guest = { role: "public" } as const;
const actor = (playerId: string) => ({ role: "player" as const, playerId });
const start = 1_000_000;
const minutes = 60_000;

function setup({ flexible = false, lockedRooms = [] as string[] } = {}) {
  const { scenario } = generateScenarioWithPlan({ themeId: "DEV01" });
  const butlerClues = Array.from({ length: 10 }, (_, index) => `Testimony ${index + 1}`);
  const table = newTable("ABCD23", createSchema.parse({
    rules: { startingSeat: "first", turnMode: flexible ? "flexible" : "dvd" },
  }).rules);
  const players = ["S02", "S03", "S04"].map((suspectId) => joinTable(table, { name: suspectId, suspectId }));
  configureGeneratedCase(table, {
    ...scenario, lockedRooms,
    clues: butlerClues.map((text, index) => ({ ...scenario.clues[0], text, type: "butler", position: index + 1 })),
    dramaticEvents: [{ afterClue: 4, description: "A dramatic entrance.", affectedSuspects: ["S04"] }],
  }, start);
  const deal = commandSchema.parse({
    type: "deal", solution: scenario.solution, butlerClues,
    inspectorNotes: ["A private first note.", "A private second note."],
  });
  applyCommand(table, host, deal, start);
  const send = (index: number, command: CommandInput, now = start) =>
    applyCommand(table, actor(players[index].id), commandSchema.parse(command), now);
  const privateView = (index: number) => {
    const view = snapshot(table, actor(players[index].id));
    if (!("me" in view)) throw new Error("Expected a player snapshot");
    return view.me;
  };
  return { table, players, send, privateView, solution: scenario.solution };
}

describe("original game parity", () => {
  it("offers Who/When/What, a private Butler draw, and an optional accusation on Evidence Room arrival", () => {
    const { table, send, privateView, players, solution } = setup();
    for (let turn = 1; turn <= 3; turn++) {
      send(turn - 1, { type: "move", turn, roomId: "L01" });
      send(turn - 1, { type: "summon-butler", turn });
    }
    send(0, { type: "move", turn: 4, roomId: EVIDENCE_ROOM });
    const before = snapshot(table, guest).table;
    expect(before.turn?.actions).toEqual(["suggest", "accuse", "summon-butler"]);
    const { suspectId, itemId, locationId, timeId } = solution;
    expect(() => send(0, { type: "suggest", turn: 4, cards: { suspectId, itemId, locationId } })).toThrow("occupied room");
    send(0, { type: "suggest", turn: 4, cards: { suspectId, itemId, timeId } });
    advanceDisproof(table, start + DISPROOF_STEP_MS);
    advanceDisproof(table, start + 2 * DISPROOF_STEP_MS);
    expect(table.suggestion).toMatchObject({ status: "undisproved", cards: { suspectId, itemId, timeId } });
    expect(table.turn).toMatchObject({ number: 5, playerId: players[1].id });
    send(1, { type: "move", turn: 5, roomId: EVIDENCE_ROOM });
    const pantryTop = table.pantry.at(-1);
    send(1, { type: "summon-butler", turn: 5 });
    expect(privateView(1).lastButlerDraw).toEqual({ turn: 5, cardId: pantryTop });
    expect(privateView(0).lastButlerDraw?.turn).toBe(1);
    for (const audience of [host, guest]) {
      const view = snapshot(table, audience);
      expect(view).not.toHaveProperty("me");
      expect(JSON.stringify(view)).not.toContain(`"${pantryTop}"`);
      expect(view.table.butlerHistory).toHaveLength(4);
    }
    expect(snapshot(table, host).table.announcements).toContainEqual(expect.objectContaining({
      type: "dramatic_event", message: "A dramatic entrance.", turn: 5,
    }));
  });

  it("unlocks the private notes at five and seven of ten testimonies and keeps each first read private", () => {
    const { table, send, privateView } = setup({ flexible: true });
    const summon = () => {
      const turn = table.turn!.number;
      const index = (turn - 1) % 3;
      send(index, { type: "summon-butler", turn });
      send(index, { type: "end-turn", turn });
    };
    for (let count = 0; count < 4; count++) summon();
    expect(snapshot(table, host).table.inspectorNoteIds).toEqual([]);
    expect(() => send(1, { type: "read-inspector-note", turn: 5, noteId: "note1" })).toThrow("unavailable");
    summon();
    expect(snapshot(table, host).table.inspectorNoteIds).toEqual(["note1"]);
    summon();
    expect(snapshot(table, host).table.inspectorNoteIds).toEqual(["note1"]);
    summon();
    expect(snapshot(table, host).table.inspectorNoteIds).toEqual(["note1", "note2"]);
    send(1, { type: "read-inspector-note", turn: 8, noteId: "note1" });
    expect(privateView(1).inspectorNotes).toEqual([{ id: "note1", text: "A private first note." }]);
    expect(privateView(1).unreadInspectorNoteIds).toEqual(["note2"]);
    expect(privateView(0).inspectorNotes).toEqual([]);
    expect(JSON.stringify(snapshot(table, host))).not.toContain("A private");
    expect(table.turn?.phase).toBe("complete");
    send(1, { type: "end-turn", turn: 8 });
    send(2, { type: "end-turn", turn: 9 });
    send(0, { type: "end-turn", turn: 10 });
    expect(() => send(1, { type: "read-inspector-note", turn: 11, noteId: "note1" })).toThrow("unavailable");
    expect(privateView(1).inspectorNotes).toHaveLength(1);
    expect(snapshot(table, host).table.announcements.filter(({ type }) => type === "inspector_note_available")).toHaveLength(2);
  });

  it.each(["testimony", "turns", "time"])("unlocks scenario rooms from the %s threshold exactly once", (threshold) => {
    const { table, players, send } = setup({ flexible: true, lockedRooms: ["L01", "L06"] });
    expect(snapshot(table, host).table.lockedRooms).toEqual(["L01", "L06"]);
    expect(snapshot(table, host).table.turn?.legalDestinations).not.toContainEqual({ roomId: "L01", via: "room" });
    expect(() => send(0, { type: "move", turn: 1, roomId: "L01" })).toThrow("unavailable");
    players[0].roomId = "L02";
    expect(() => send(0, { type: "move", turn: 1, roomId: "L06", via: "secret-passage" })).toThrow("unavailable");
    if (threshold === "time") {
      expect(nextCaseAlarm(table, start)).toBe(start + 22 * minutes);
      expect(advanceCaseClock(table, start + 22 * minutes - 1)).toBe(false);
      expect(advanceCaseClock(table, start + 22 * minutes)).toBe(true);
    } else {
      const count = threshold === "testimony" ? 8 : 10;
      for (let turn = 1; turn <= count; turn++) {
        const index = (turn - 1) % 3;
        if (threshold === "testimony") send(index, { type: "summon-butler", turn });
        send(index, { type: "end-turn", turn });
        if (turn < count) expect(snapshot(table, host).table.lockedRooms).toHaveLength(2);
      }
    }
    expect(snapshot(table, host).table.lockedRooms).toEqual([]);
    expect(advanceCaseClock(table, start + 22 * minutes)).toBe(false);
    expect(snapshot(table, host).table.announcements.filter(({ type }) => type === "unlock_rooms")).toEqual([
      expect.objectContaining({ roomIds: ["L01", "L06"], message: expect.stringContaining("Hall, Conservatory") }),
    ]);
  });

  it("holds a timed interruption for the end of the turn and excludes sealed choices and pause time", () => {
    const { table, players, send, privateView, solution } = setup();
    const deadline = start + 60 * minutes;
    expect(nextCaseAlarm(table, start)).toBe(deadline);
    const early = commandSchema.parse({ type: "interruption", interruption: {
      type: "turn_in_card", message: "Turn in a card", interruptionCount: 1, nextAtMinutes: 70,
    } });
    expect(() => applyCommand(table, host, early, deadline - 1)).toThrow("not due");
    send(0, { type: "move", turn: 1, roomId: "L01" });
    expect(advanceCaseClock(table, deadline)).toBe(false);
    expect(nextCaseAlarm(table, deadline)).toBeNull();
    const { suspectId, itemId, timeId } = solution;
    send(0, { type: "suggest", turn: 1, cards: { suspectId, itemId, timeId } }, deadline);
    expect(table.lastTurnIn).toBeUndefined();
    advanceDisproof(table, deadline + DISPROOF_STEP_MS);
    const resolvedAt = deadline + 2 * DISPROOF_STEP_MS;
    advanceDisproof(table, resolvedAt);
    expect(advanceCaseClock(table, resolvedAt)).toBe(true);
    const announcement = table.lastTurnIn!;
    expect(announcement).toMatchObject({ turn: 2, scope: "most-cards", interruptionCount: 1 });
    expect(snapshot(table, host).table.nextInterruptionAt).toBeNull();
    expect(() => send(1, { type: "move", turn: 2, roomId: "L01" }, resolvedAt)).toThrow("interruption");
    for (let index = 0; index < players.length; index++) {
      const cardId = players[index].hand[0];
      send(index, { type: "choose-turn-in", turn: 2, turnInId: announcement.id, cardId }, resolvedAt + 3 * minutes);
      if (index < players.length - 1) {
        expect(privateView(index).turnIn?.selectedCardId).toBe(cardId);
        expect(snapshot(table, host).table.evidence).not.toContain(cardId);
      }
    }
    expect(snapshot(table, host).table.nextInterruptionAt).toBe(start + 73 * minutes);
    expect(snapshot(table, guest).table.turnInHistory).toEqual([announcement]);
    expect(snapshot(table, guest).table.turn).toMatchObject({ number: 2, phase: "move" });
    expect(advanceCaseClock(table, start + 73 * minutes)).toBe(true);
    expect(table.lastTurnIn).toMatchObject({ interruptionCount: 2, scope: "everyone" });
  });

  it("accepts any held cards for a generated-case penalty and retires a player who cannot pay", () => {
    const { table, players, send, privateView, solution } = setup({ flexible: true });
    const nonItem = players[0].hand[0];
    expect(nonItem).not.toMatch(/^I/);
    const item = table.pantry.pop()!;
    players[0].hand.push(item);
    const suspectId = solution.suspectId === "S10" ? "S09" : "S10";
    const timeId = solution.timeId === "T10" ? "T09" : "T10";
    const guess = { ...solution, suspectId, timeId };
    send(0, { type: "accuse", turn: 1, cards: guess });
    expect(privateView(0)).toMatchObject({
      surrenderOptions: players[0].hand, surrenderCount: 2, lastAccusation: { correctCount: 2, cards: guess },
    });
    expect(privateView(1)).toMatchObject({ surrenderOptions: [], lastAccusation: null });
    expect(snapshot(table, guest).table.lastAccusation).not.toHaveProperty("cards");
    expect(() => send(0, { type: "surrender", turn: 1, cardIds: [nonItem] })).toThrow("Choose");
    expect(() => send(0, { type: "surrender", turn: 1, cardIds: [nonItem, solution.itemId] })).toThrow("Choose");
    send(0, { type: "surrender", turn: 1, cardIds: [nonItem, item] });
    expect(table.evidence).toEqual(expect.arrayContaining([nonItem, item]));
    expect(players[0].retired).toBe(false);
    players[1].hand = players[1].hand.slice(0, 1);
    const lastCard = players[1].hand[0];
    send(1, { type: "accuse", turn: 2, cards: guess });
    expect(players[1].retired).toBe(true);
    expect(players[1].hand).toEqual([]);
    expect(table.evidence).toContain(lastCard);
    expect(snapshot(table, guest).table.accusationHistory).toEqual([
      { correct: false, correctCount: 2, playerId: players[0].id, turn: 1 },
      { correct: false, correctCount: 2, playerId: players[1].id, turn: 2 },
    ]);
  });
});
