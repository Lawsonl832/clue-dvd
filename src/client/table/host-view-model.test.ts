import { describe, expect, it } from "vitest";
import type { MoveEvent } from "../../table/model";
import type { PublicTable } from "./api";
import { buildHostTimeline, formatLiveNarration, momentReadMs } from "./host-view-model";

function makeTable(overrides: Partial<PublicTable> = {}): PublicTable {
  return {
    code: "ABC123",
    status: "active",
    version: 5,
    rules: { minPlayers: 2, maxPlayers: 10, secretPassages: true, wrongAccusation: "surrender" },
    players: [
      { id: "p1", name: "Cleo", suspectId: "S03", retired: false, bot: false },
      { id: "p2", name: "Alice", suspectId: "S01", retired: false, bot: false },
    ],
    positions: { S03: "L08", S01: "L01" },
    evidence: [],
    publicCardEvents: [],
    pantryCount: 10,
    butlerAvailable: true,
    inspectorNoteIds: [],
    itemRooms: [],
    turn: { number: 2, playerId: "p1", phase: "action" },
    ...overrides,
  } as PublicTable;
}

describe("host-view-model", () => {
  it("formats a live one-line narration for a recent room move and secret passage", () => {
    const table = makeTable();
    const walkMove: MoveEvent = {
      type: "move",
      version: 5,
      turn: 2,
      playerId: "p1",
      suspectId: "S03",
      fromRoomId: "SPECIAL01",
      toRoomId: "L08",
      via: "room",
    };
    const walking = formatLiveNarration(table, walkMove);
    expect(walking?.narration).toBe("Mrs. White heads to the Library…");
    expect(walking?.icon).toBe("action");

    const passageMove: MoveEvent = { ...walkMove, via: "secret-passage", toRoomId: "L04" };
    const passage = formatLiveNarration(makeTable({ positions: { S03: "L04", S01: "L01" } }), passageMove);
    expect(passage?.narration).toContain("secret passage");
    expect(passage?.icon).toBe("passage");
  });

  it("groups Case Log entries by turn newest-first and filters without leaking private cards", () => {
    const table = makeTable({
      opening: "A theft at Tudor Mansion.",
      lastButlerClue: { turn: 2, text: "All jewelry was locked away by Midnight." },
      butlerHistory: [{ turn: 2, text: "All jewelry was locked away by Midnight." }],
      suggestion: {
        id: "s1",
        turn: 1,
        playerId: "p1",
        cards: { suspectId: "S01", itemId: "I01", timeId: "T01" },
        status: "disproved",
        responderId: "p2",
        passedPlayerIds: [],
      },
      publicCardEvents: [
        { id: "ev1", turn: 0, type: "deal-leftovers", cards: [{ cardId: "L10", playerId: null }] },
      ],
    });

    const allGroups = buildHostTimeline(table, [], "all");
    expect(allGroups.map((g) => g.turn)).toEqual([2, 1, 0]);
    expect(allGroups[0].entries[0].kind).toBe("butler");

    const sugEntry = allGroups[1].entries[0];
    expect(sugEntry.kind).toBe("suggestion");
    expect(sugEntry.cardIds).toEqual(["S01", "I01", "T01"]);
    expect(sugEntry.disprovedPrivately).toBe(true);
    expect(sugEntry.statusText).toBe("Disproved privately by Alice");

    const suggestionsOnly = buildHostTimeline(table, [], "suggestions");
    expect(suggestionsOnly.flatMap((g) => g.entries).every((e) => e.kind === "suggestion" || e.kind === "accusation")).toBe(true);

    const cluesOnly = buildHostTimeline(table, [], "clues");
    expect(cluesOnly.flatMap((g) => g.entries).every((e) => e.kind === "butler" || e.kind === "inspector" || e.kind === "evidence")).toBe(true);
  });

  it("narrates live paced disproof steps without leaking private cards", () => {
    const baseSuggestion = {
      id: "s-paced",
      turn: 2,
      playerId: "p1",
      cards: { suspectId: "S01", locationId: "L08", timeId: "T01" },
      status: "awaiting-disproof" as const,
      responderId: null,
      passedPlayerIds: ["p2"],
    };
    const passing = formatLiveNarration(makeTable({
      turn: { number: 2, playerId: "p1", phase: "disprove", legalDestinations: [], actions: [] },
      suggestion: baseSuggestion,
      disproofSteps: [{ suggestionId: "s-paced", index: 0, playerId: "p2", canDisprove: false }],
      currentDisproofStep: { suggestionId: "s-paced", index: 0, playerId: "p2", canDisprove: false },
    }), null);
    expect(passing?.phaseLabel).toBe("Checking Table");
    expect(passing?.narration).toBe("Alice cannot disprove…");

    const matching = formatLiveNarration(makeTable({
      turn: { number: 2, playerId: "p1", phase: "disprove", legalDestinations: [], actions: [] },
      suggestion: { ...baseSuggestion, responderId: "p2" },
      disproofSteps: [{ suggestionId: "s-paced", index: 0, playerId: "p2", canDisprove: true }],
      currentDisproofStep: { suggestionId: "s-paced", index: 0, playerId: "p2", canDisprove: true },
    }), null);
    expect(matching?.phaseLabel).toBe("Can Disprove");
    expect(matching?.narration).toContain("Alice can disprove");
  });
});

describe("momentReadMs", () => {
  it("gives every main-screen moment a bounded reading time so it continues by itself", () => {
    expect(momentReadMs({ kind: "inspector", body: "A new note." })).toBe(9000);
    const long = Array.from({ length: 60 }, () => "word").join(" ");
    expect(momentReadMs({ kind: "butler", body: long })).toBe(24000);
    const mid = Array.from({ length: 20 }, () => "word").join(" ");
    expect(momentReadMs({ kind: "butler", body: mid })).toBe(7000 + 20 * 380);
    expect(momentReadMs({ kind: "accusation", body: "Alice was wrong." })).toBeGreaterThanOrEqual(9000);
  });
});
