import { describe, expect, it } from "vitest";
import type { MoveEvent } from "../../table/model";
import type { PublicTable } from "./api";
import { activeHostMoment, buildHostTimeline, formatLiveNarration, toHostMoment } from "./host-view-model";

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
    expect(matching?.phaseLabel).toBe("Can Prove Wrong");
    expect(matching?.narration).toBe("Alice can prove Cleo wrong.");

    const choosingTable = makeTable({
      turn: { number: 2, playerId: "p1", phase: "disprove", legalDestinations: [], actions: [] },
      suggestion: { ...baseSuggestion, responderId: "p2" },
      disproofSteps: [{ suggestionId: "s-paced", index: 0, playerId: "p2", canDisprove: true }],
      currentDisproofStep: null,
    });
    const choosing = formatLiveNarration(choosingTable, null);
    expect(choosing?.phaseLabel).toBe("Can Prove Wrong");
    expect(choosing?.narration).toBe("Alice can prove Cleo wrong.");
    expect(choosing?.narration.toLowerCase()).not.toContain("choosing");
    expect(choosing?.narration.toLowerCase()).not.toContain("waiting");
    expect(buildHostTimeline(choosingTable, [], "suggestions")[0].entries[0].statusText).toBe("Alice can prove Cleo wrong");
  });
});

describe("activeHostMoment", () => {
  it("projects the head of the server moment queue one at a time and clears when inactive", () => {
    const table = makeTable({
      moments: [
        { expiresAt: 8_000, durationMs: 8_000, id: "butler-2", kind: "butler", turn: 2, title: "Ashe’s Testimony", message: "The cabinet was locked." },
        { expiresAt: null, durationMs: 8_000, id: "ann-a1", kind: "announcement", turn: 2, title: "Manor Development", message: "Thunder rolled.", announcementType: "dramatic_event" },
      ],
      clockPaused: true,
    });

    const first = activeHostMoment(table);
    expect(first.queuedCount).toBe(2);
    expect(first.moment?.id).toBe("butler-2");
    expect(first.moment?.kind).toBe("butler");
    expect(["/images/ui/Butler Clue.png", "/images/ui/Butler Image.png", "/images/ui/Butler Image 2.png"]).toContain(first.moment?.art);
    expect(first.moment?.tone).toBe("gold");

    const second = activeHostMoment(makeTable({
      moments: [table.moments[1]],
      clockPaused: true,
    }));
    expect(second.queuedCount).toBe(1);
    expect(second.moment?.id).toBe("ann-a1");
    expect(second.moment?.tone).toBe("violet");

    expect(activeHostMoment(makeTable({ status: "finished", moments: table.moments }))).toEqual({
      moment: undefined,
      queuedCount: 0,
    });
  });

  it("maps turn-in and incorrect accusation server moments with scope and verdict details", () => {
    const table = makeTable();
    const turnIn = toHostMoment({
      id: "turnin-1",
      kind: "turn-in",
      turn: 4,
      title: "Inspector Brown",
      message: "Turn in one card.",
      turnInId: "t1",
      scope: "most-cards",
    }, table);
    expect(turnIn.scopeLabel).toBe("Most Cards");
    expect(turnIn.art).toBe("/images/ui/Inspector Calling.png");
    expect(turnIn.footerNote).toContain("phones");

    const accusation = toHostMoment({
      id: "acc-4-p2",
      kind: "accusation",
      turn: 4,
      title: "Accusation Incorrect",
      message: "Alice missed.",
      playerId: "p2",
      suspectId: "S01",
      correctCount: 1,
      surrenderCount: 3,
    }, table);
    expect(accusation.tone).toBe("alert");
    expect(accusation.suspectId).toBe("S01");
    expect(accusation.playerName).toBe("Alice");
    expect(accusation.correctCount).toBe(1);
    expect(accusation.surrenderCount).toBe(3);
  });

  it("maps every secret passage outcome without leaking private card identities", () => {
    const table = makeTable({
      players: [
        { id: "p1", name: "Mustard", suspectId: "S02", retired: false, bot: false },
        { id: "p2", name: "Green", suspectId: "S04", retired: false, bot: false },
      ],
      positions: { S02: "L04", S04: "L01" },
    });

    const clear = toHostMoment({
      id: "passage-2",
      kind: "passage",
      outcome: "clear",
      turn: 2,
      title: "Secret Passage",
      message: "Mustard found a clear passage.",
      playerId: "p1",
      expiresAt: 10_000,
      durationMs: 8_000,
    }, table);
    expect(clear.kind).toBe("passage");
    expect(clear.passageOutcome).toBe("clear");
    expect(clear.title).toBe("Clear Passage");
    expect(clear.tone).toBe("gold");
    expect(clear.suspectId).toBe("S02");
    expect(clear.expiresAt).toBe(10_000);
    expect(clear.durationMs).toBe(8_000);

    const peek = toHostMoment({
      id: "passage-3",
      kind: "passage",
      outcome: "peek",
      turn: 3,
      title: "Secret Passage",
      message: "Mustard peeked at one of Green’s cards.",
      playerId: "p1",
      targetPlayerId: "p2",
      expiresAt: 12_000,
      durationMs: 8_000,
    }, table);
    expect(peek.title).toBe("Secret Peek");
    expect(peek.tone).toBe("violet");
    expect(peek.suspectId).toBe("S02");
    expect(peek.playerName).toBe("Mustard");
    expect(peek.targetSuspectId).toBe("S04");
    expect(peek.targetPlayerName).toBe("Green");
    expect(peek.footerNote).toContain("private");

    const emptyPeek = toHostMoment({
      id: "passage-4",
      kind: "passage",
      outcome: "peek",
      turn: 4,
      title: "Secret Passage",
      message: "Mustard found no detective with a card to peek at.",
      playerId: "p1",
    }, table);
    expect(emptyPeek.title).toBe("Empty Shadows");
    expect(emptyPeek.targetSuspectId).toBeUndefined();

    const dropped = toHostMoment({
      id: "passage-5",
      kind: "passage",
      outcome: "dropped-evidence",
      turn: 5,
      title: "Secret Passage",
      message: "Mustard dropped evidence and must turn in one card.",
      playerId: "p1",
    }, table);
    expect(dropped.title).toBe("Dropped Evidence");
    expect(dropped.tone).toBe("alert");
    expect(dropped.scopeLabel).toBe("Leave 1 Card Behind");

    const found = toHostMoment({
      id: "passage-6",
      kind: "passage",
      outcome: "found-item",
      turn: 6,
      title: "Secret Passage",
      message: "Mustard found an item in the passage.",
      playerId: "p1",
    }, table);
    expect(found.title).toBe("Found in the Passage");
    expect(found.tone).toBe("gold");
    expect(found.scopeLabel).toBe("Butler’s Pantry");

    const lost = toHostMoment({
      id: "passage-7",
      kind: "passage",
      outcome: "lost",
      turn: 7,
      title: "Secret Passage",
      message: "Mustard got lost in the dark and their turn ended.",
      playerId: "p1",
    }, table);
    expect(lost.title).toBe("Lost in the Dark");
    expect(lost.leadQuote).toContain("candle");
    expect(lost.scopeLabel).toBe("Turn Ended");
  });

  it("includes passage-drop public card events in the Case Log timeline", () => {
    const table = makeTable({
      players: [
        { id: "p1", name: "Mustard", suspectId: "S02", retired: false, bot: false },
      ],
      positions: { S02: "L04" },
      evidence: ["I01"],
      publicCardEvents: [
        { id: "drop-1", turn: 5, type: "passage-drop", cards: [{ cardId: "I01", playerId: "p1" }] },
      ],
    });
    const groups = buildHostTimeline(table, [], "clues");
    expect(groups).toHaveLength(1);
    expect(groups[0].entries[0].subtitle).toBe("Dropped in the secret passage by Mustard");
    expect(groups[0].entries[0].cardIds).toEqual(["I01"]);
  });
});
