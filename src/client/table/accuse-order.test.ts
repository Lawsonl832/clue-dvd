import { describe, expect, it } from "vitest";
import { narrowedNote, orderForAccusation } from "./accuse-order";

const cards = ["a", "b", "c", "d"].map((id) => ({ id, name: id.toUpperCase() }));

describe("orderForAccusation", () => {
  it("puts circled cards first and tucks crossed-out cards away", () => {
    const { visible, hidden } = orderForAccusation(cards, { circled: new Set(["c"]), struck: new Set(["a"]) });
    expect(visible.map(({ id }) => id)).toEqual(["c", "b", "d"]);
    expect(hidden.map(({ id }) => id)).toEqual(["a"]);
  });
  it("never hides a picked or circled card", () => {
    const { hidden } = orderForAccusation(cards, { circled: new Set(["b"]), struck: new Set(["a", "b"]), picked: "a" });
    expect(hidden).toEqual([]);
  });
  it("changes nothing without marks", () => {
    const { visible, hidden } = orderForAccusation(cards, { circled: new Set(), struck: new Set() });
    expect(visible).toEqual(cards);
    expect(hidden).toEqual([]);
  });
  it("words the note", () => {
    expect(narrowedNote(0, false)).toBe("");
    expect(narrowedNote(2, false)).toContain("2 crossed out");
    expect(narrowedNote(2, true)).toBe("Showing every card.");
  });
});
