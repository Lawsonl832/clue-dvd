import { describe, expect, it } from "vitest";
import type { PlayerView, PublicTable } from "./api";
import { buildTimeline, emptyMemory, filterTimeline, groupByTurn, remember } from "./case-file-model";

const players = [
  { id: "p1", name: "Alice", suspectId: "S01", retired: false },
  { id: "p2", name: "Ben", suspectId: "S04", retired: false },
  { id: "p3", name: "Cora", suspectId: "S05", retired: false },
];
const table = (extra: Partial<PublicTable> = {}) => ({
  code: "T", status: "active", players, positions: { S01: "L01", S04: "L02", S05: "L03" },
  turn: { number: 3, playerId: "p1", phase: "action", legalDestinations: [] },
  publicCardEvents: [], announcements: [], turnInHistory: [], butlerHistory: [{ turn: 1, text: "I saw nothing at Dusk." }],
  accusationHistory: [{ playerId: "p2", turn: 2, correct: false, correctCount: 2 }],
  suggestion: null,
  suggestionHistory: [
    { id: "s1", turn: 1, playerId: "p2", cards: { suspectId: "S01", locationId: "L02", timeId: "T01" }, status: "disproved", responderId: "p3", passedPlayerIds: [] },
    { id: "s2", turn: 2, playerId: "p1", cards: { suspectId: "S04", locationId: "L01", timeId: "T02" }, status: "disproved", responderId: "p2", passedPlayerIds: ["p3"] },
    { id: "s3", turn: 3, playerId: "p3", cards: { suspectId: "S04", locationId: "L03", timeId: "T03" }, status: "disproved", responderId: "p1", passedPlayerIds: [] },
  ],
  ...extra,
}) as unknown as PublicTable;
const me = {
  playerId: "p1", hand: ["T03"], shownCards: [{ suggestionId: "s2", responderId: "p2", cardId: "S04", turn: 2 }],
  sentCards: [{ suggestionId: "s3", playerId: "p3", cardId: "T03" }], observations: [{ turn: 3, roomId: "L01", cardId: "I02" }],
  inspectorNotes: [{ id: "note1", text: "The Study stayed locked." }], lastButlerDraw: null,
} as unknown as PlayerView;

describe("Case File timeline", () => {
  it("files every event by turn, oldest first, with private cards only from this player's own view", () => {
    const events = buildTimeline(table(), me, emptyMemory());
    expect(events.map(({ turn }) => turn)).toEqual([...events.map(({ turn }) => turn)].sort((a, b) => a - b));
    const s1 = events.find(({ key }) => key === "dis-s1")!;
    expect(s1).toMatchObject({ who: "Cora", title: "showed Ben a card", faceDown: 1 });
    expect(s1.cards).toBeUndefined();
    expect(s1.private).toBeFalsy();
    expect(events.find(({ key }) => key === "dis-s2")).toMatchObject({ private: true, who: "Ben", title: "showed you", cards: ["S04"] });
    expect(events.find(({ key }) => key === "dis-s3")).toMatchObject({ private: true, who: "You", title: "showed Cora", cards: ["T03"] });
    expect(events.find(({ key }) => key === "sug-s2")?.body).toBe("Cora could not disprove.");
    expect(events.find(({ key }) => key.startsWith("obs-"))).toMatchObject({ private: true, cards: ["I02"] });
    expect(events.find(({ key }) => key.startsWith("acc-"))).toMatchObject({ who: "Ben", body: "2 of 4 correct." });
    const privateCards = events.filter((event) => event.private).flatMap(({ cards = [] }) => cards);
    expect(privateCards.sort()).toEqual(["I02", "S04", "T03"]);
  });

  it("filters and groups", () => {
    const events = buildTimeline(table(), me, emptyMemory());
    expect(filterTimeline(events, "suggestions").every(({ group }) => group === "suggestions")).toBe(true);
    expect(filterTimeline(events, "clues").map(({ icon }) => icon)).toEqual(expect.arrayContaining(["butler", "note", "observe"]));
    expect(groupByTurn(events).map(({ turn }) => turn)).toEqual([1, 2, 3]);
  });

  it("remembers moves from socket events and changed positions once, and when notes were read", () => {
    const before = table();
    const after = table({ positions: { S01: "L01", S04: "L09", S05: "L03" } } as Partial<PublicTable>);
    let memory = remember(emptyMemory(), before, me, null, null);
    expect(memory.notes).toEqual({ note1: 3 });
    memory = remember(memory, after, me, before, { turn: 3, suspectId: "S04", playerId: "p2", from: "L02", to: "L09" });
    memory = remember(memory, after, me, before, null);
    expect(memory.moves).toHaveLength(1);
    const unchanged = remember(memory, after, me, after, null);
    expect(unchanged).toBe(memory);
    expect(buildTimeline(after, me, memory).find(({ icon }) => icon === "move")).toMatchObject({ who: "Ben", title: "moved to Study" });
  });
});
