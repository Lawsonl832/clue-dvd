import { describe, expect, it } from "vitest";
import { applyCommand, joinTable, newTable, type Table } from "./model";
import { commandSchema, createSchema } from "./rules";
import { SCENE_FOR_ROOM } from "./search-room";

const solution = { suspectId: "S01", itemId: "I01", locationId: "L01", timeId: "T01" };
const host = { role: "host" } as const;
const apply = (table: Table, audience: Parameters<typeof applyCommand>[1], command: unknown) =>
  applyCommand(table, audience, commandSchema.parse(command));

/** A flexible two-player game; the searcher is moved straight into a search room each time. */
function game() {
  const table = newTable("SRCH23", createSchema.parse({ rules: { turnMode: "flexible", startingSeat: "first" } }).rules);
  const searcher = joinTable(table, { name: "Paige", suspectId: "S02" });
  joinTable(table, { name: "Watcher", suspectId: "S03" });
  apply(table, host, { type: "deal", solution });
  return { table, searcher };
}

/** Run one search in the given room for the searcher's current turn and answer right (or wrong). */
function search(table: Table, playerId: string, roomId: string, right: boolean) {
  const me = table.players.find(({ id }) => id === playerId)!;
  me.roomId = roomId;
  const turn = table.turn!.number;
  apply(table, { role: "player", playerId }, { type: "search-room", turn });
  const answer = table.search!.answer;
  const choice = right ? answer : (answer + 1) % table.search!.choices.length;
  apply(table, { role: "player", playerId }, { type: "answer-observation", turn, choice });
  return me.lastSearch!;
}

/** Hand the turn back to the searcher (the other player just ends their turn). */
function backTo(table: Table, playerId: string) {
  do {
    const other = table.turn!.playerId;
    apply(table, { role: "player", playerId: other }, { type: "end-turn", turn: table.turn!.number });
  } while (table.turn!.playerId !== playerId);
}

describe("Search the Room rules (owner, Dec 6)", () => {
  it("never gives your own card, never the solution, and never repeats the first clue", () => {
    for (let run = 0; run < 60; run++) {
      const { table, searcher } = game();
      const [roomA, roomB] = table.searchRooms!;
      const first = search(table, searcher.id, roomA, true);
      backTo(table, searcher.id);
      const second = search(table, searcher.id, roomB, true);
      const me = table.players.find(({ id }) => id === searcher.id)!;
      for (const clue of [first.cardId, second.cardId]) {
        expect(clue).toBeTruthy();
        expect(me.hand).not.toContain(clue);
        expect(Object.values(solution)).not.toContain(clue);
      }
      expect(second.cardId).not.toBe(first.cardId);
    }
  });

  it("allows at most two clues per player: each room closes once answered right", () => {
    const { table, searcher } = game();
    const [roomA, roomB] = table.searchRooms!;
    // Wrong answers do not close a room.
    expect(search(table, searcher.id, roomA, false).cardId).toBeNull();
    backTo(table, searcher.id);
    expect(search(table, searcher.id, roomA, true).cardId).toBeTruthy();
    backTo(table, searcher.id);
    expect(search(table, searcher.id, roomB, true).cardId).toBeTruthy();
    backTo(table, searcher.id);
    for (const roomId of [roomA, roomB]) {
      table.players.find(({ id }) => id === searcher.id)!.roomId = roomId;
      expect(() => apply(table, { role: "player", playerId: searcher.id }, { type: "search-room", turn: table.turn!.number }))
        .toThrow();
    }
    const clues = (table.players.find(({ id }) => id === searcher.id)!.observations ?? []).filter(({ cardId }) => cardId);
    expect(clues).toHaveLength(2);
  });

  it("shows each search room's own photo (owner, Dec 7)", () => {
    for (let run = 0; run < 30; run++) {
      const { table, searcher } = game();
      for (const roomId of table.searchRooms!) {
        table.players.find(({ id }) => id === searcher.id)!.roomId = roomId;
        apply(table, { role: "player", playerId: searcher.id }, { type: "search-room", turn: table.turn!.number });
        expect(table.search!.sceneId).toBe(SCENE_FOR_ROOM[roomId]);
        apply(table, { role: "player", playerId: searcher.id }, { type: "answer-observation", turn: table.turn!.number, choice: (table.search!.answer + 1) % table.search!.choices.length });
        backTo(table, searcher.id);
      }
    }
  });
});
