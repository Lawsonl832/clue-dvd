import { describe, expect, it } from "vitest";
import { pawnSpot, placeholderLayout, scanLayout } from "./board-layout";

describe("pawnSpot", () => {
  it("keeps pawns in the drawn rooms above the name band along the bottom", () => {
    const room = placeholderLayout.rooms.L09;
    const labelTop = room.y + room.h / 2 - room.h * 0.25;
    for (const count of [1, 2, 3]) {
      const [, y] = pawnSpot("L09", 0, count, placeholderLayout)!;
      expect(y).toBeLessThan(labelTop - 2.5);
    }
  });

  it("drops Evidence Room pawns below its name, which sits at the top of the tile", () => {
    const room = placeholderLayout.rooms.SPECIAL01;
    const [, y] = pawnSpot("SPECIAL01", 0, 1, placeholderLayout)!;
    expect(y).toBeGreaterThan(room.y);
  });

  it("leaves the real board scan and full-table crowds where they were", () => {
    const scanRoom = scanLayout.rooms.L09;
    expect(pawnSpot("L09", 0, 1, scanLayout)).toEqual([scanRoom.x, scanRoom.y + scanRoom.h * .08]);
    const crowdTop = pawnSpot("SPECIAL01", 0, 10, placeholderLayout)!;
    expect(crowdTop[1]).toBeCloseTo(placeholderLayout.rooms.SPECIAL01.y - Math.min(5.4, Math.max(4.6, 15 * .27)));
  });
});
