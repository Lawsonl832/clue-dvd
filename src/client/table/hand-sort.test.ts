import { describe, expect, it } from "vitest";
import { ITEMS, LOCATIONS, SUSPECTS, TIMES } from "../../shared/game-elements";
import { sortHand } from "./data";

describe("sortHand", () => {
  const all = [...SUSPECTS, ...LOCATIONS, ...TIMES, ...ITEMS].map(({ id }) => id);
  it("orders Suspects, Locations, Times, Items, each in original order", () => {
    expect(sortHand([...all].reverse())).toEqual(all);
  });
  it("slots a new card in and does not mutate the input", () => {
    const hand = [ITEMS[0].id, SUSPECTS[3].id, TIMES[1].id];
    const copy = [...hand];
    expect(sortHand(hand)).toEqual([SUSPECTS[3].id, TIMES[1].id, ITEMS[0].id]);
    expect(hand).toEqual(copy);
    expect(sortHand([...hand, LOCATIONS[2].id])).toEqual([SUSPECTS[3].id, LOCATIONS[2].id, TIMES[1].id, ITEMS[0].id]);
  });
});
