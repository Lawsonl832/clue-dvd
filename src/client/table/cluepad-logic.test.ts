import { describe, expect, it } from "vitest";
import { holdRow, initials, migrateOldPencil, nextCellValue, setEliminated, setFinal, tapRow } from "./cluepad-logic";

describe("clue pad boxes (the original phone rules)", () => {
  it("a symbol tool fills a box, and the same symbol again clears it", () => {
    expect(nextCellValue("", "X")).toBe("X");
    expect(nextCellValue("X", "X")).toBe("");
    expect(nextCellValue("X", "?")).toBe("?");
  });

  it("the dot tool toggles one dot per tapped corner", () => {
    let value = nextCellValue("", "dot", "tl");
    expect(value).toBe("dot:tl");
    value = nextCellValue(value, "dot", "br");
    expect(value).toBe("dot:tl,br");
    value = nextCellValue(value, "dot", "tl");
    expect(value).toBe("dot:br");
    expect(nextCellValue(value, "dot", "br")).toBe("");
    expect(nextCellValue("X", "dot", "tr")).toBe("dot:tr");
    expect(nextCellValue("X", "dot")).toBe("X");
  });
});

describe("clue pad rows", () => {
  it("a tap strikes or unstrikes and always lifts a circle", () => {
    expect(tapRow("items:I01", false, true)).toMatchObject({ nextEliminated: true, nextFinal: false });
    expect(tapRow("items:I01", true, false)).toMatchObject({ nextEliminated: false, nextFinal: false });
  });

  it("a hold circles (lifting a strike) or uncircles", () => {
    expect(holdRow("items:I01", true, false)).toMatchObject({ nextEliminated: false, nextFinal: true });
    expect(holdRow("items:I01", false, true)).toMatchObject({ nextEliminated: false, nextFinal: false });
  });

  it("updates eliminations and circles without touching other rows", () => {
    const empty = { suspects: [], items: ["I02"], locations: [], times: [] };
    expect(setEliminated(empty, "items:I01", true).items).toEqual(["I02", "I01"]);
    expect(setEliminated(empty, "items:I02", false).items).toEqual([]);
    expect(setEliminated(empty, "items:I02", true)).toBe(empty);
    expect(setFinal({ "times:T01": true }, "times:T01", false)).toEqual({});
  });
});

it("column headings match the original initials", () => {
  expect(initials("Miss Scarlet")).toBe("MS");
  expect(initials("Mrs. Meadow-Brook")).toBe("MM");
  expect(initials("Rusty")).toBe("RU");
});

it("keeps marks saved by the earlier table clue pad", () => {
  const groupOf = (id: string) => (id.startsWith("S") ? "suspects" as const : undefined);
  expect(migrateOldPencil({ S01: "○", "S02:p1": "X", "S03:p2": "•", "S04:p1": "", "Z1:p1": "X" }, groupOf)).toEqual({
    marks: { "suspects:S02": { p1: "X" }, "suspects:S03": { p2: "dot:tl" } },
    finals: { "suspects:S01": true },
  });
});
