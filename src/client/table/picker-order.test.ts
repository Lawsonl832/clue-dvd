import { describe, expect, it } from "vitest";
import { pickerOrder } from "./data";

describe("suggestion and accusation picker order (owner item 56)", () => {
  it("follows the Cluepad: Who, Where, When, What", () => {
    expect(pickerOrder.map(({ label }) => label)).toEqual(["Who", "Where", "When", "What"]);
    expect(pickerOrder.map(({ field }) => field)).toEqual(["suspectId", "locationId", "timeId", "itemId"]);
  });
});
