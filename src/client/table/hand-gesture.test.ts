import { describe, expect, it } from "vitest";
import { reduce, rest, type HandGesture, type Press } from "./hand-gesture";

const press = (id = 1, card = "a"): Press => ({ x: 10, y: 10, time: 0, id, card });
const down = (s: HandGesture, id = 1, index = 2, primary = true) => reduce(s, { type: "down", press: press(id), index, primary });

describe("hand gesture", () => {
  it("lifts on press and drops on release", () => {
    let s = down(rest);
    expect(s.active).toBe(2);
    s = reduce(s, { type: "move", id: 1, index: 3 });
    expect(s.active).toBe(3);
    s = reduce(s, { type: "up", id: 1, x: 90, y: 10, time: 100, cardIndex: 3 });
    expect(s).toEqual(rest);
  });
  it("a tap pins a card and a second tap drops it", () => {
    let s = reduce(down(rest), { type: "up", id: 1, x: 11, y: 10, time: 100, cardIndex: 2 });
    expect(s.pinned).toBe(2);
    s = reduce(down(s), { type: "up", id: 1, x: 11, y: 10, time: 100, cardIndex: 2 });
    expect(s.pinned).toBeNull();
  });
  it("a slow press is not a tap", () => {
    const s = reduce(down(rest), { type: "up", id: 1, x: 10, y: 10, time: 2000, cardIndex: 2 });
    expect(s.pinned).toBeNull();
  });
  it.each(["cancel", "interrupt"] as const)("%s clears the lift", (type) => {
    const s = reduce(down(rest), type === "cancel" ? { type, id: 1 } : { type });
    expect(s.active).toBeNull();
    expect(s.press).toBeNull();
  });
  it("ignores another pointer's cancel, move and up", () => {
    const s = down(rest);
    expect(reduce(s, { type: "cancel", id: 9 })).toBe(s);
    expect(reduce(s, { type: "move", id: 9, index: 5 })).toBe(s);
    expect(reduce(s, { type: "up", id: 9, x: 10, y: 10, time: 1, cardIndex: 2 })).toBe(s);
  });
  it("a second finger cancels the lift", () => {
    const s = down(down(rest), 2, 4, false);
    expect(s.active).toBeNull();
    expect(s.press).toBeNull();
  });
  it("a stale press never blocks the next finger", () => {
    const s = down(down(rest, 1, 2), 7, 5);
    expect(s.active).toBe(5);
    expect(s.press?.id).toBe(7);
  });
  it("an overlay mid-drag drops the lift but keeps nothing stuck", () => {
    const s = reduce(down(rest), { type: "interrupt" });
    expect(s).toEqual(rest);
  });
  it("a touch outside, or on the empty fan, drops a pinned card", () => {
    const pinned = reduce(down(rest), { type: "up", id: 1, x: 10, y: 10, time: 50, cardIndex: 2 });
    expect(reduce(pinned, { type: "outside" }).pinned).toBeNull();
    const empty = reduce(down(pinned), { type: "up", id: 1, x: 10, y: 10, time: 50, cardIndex: -1 });
    expect(empty.pinned).toBeNull();
  });
  it("keyboard focus lifts and blur drops; tapCard toggles", () => {
    let s = reduce(rest, { type: "focus", index: 1 });
    expect(s.active).toBe(1);
    s = reduce(s, { type: "interrupt" });
    expect(s.active).toBeNull();
    s = reduce(s, { type: "tapCard", index: 1 });
    expect(s.pinned).toBe(1);
    expect(reduce(s, { type: "tapCard", index: 1 }).pinned).toBeNull();
  });
  it("a sheet opening resets the lift and any pinned card", () => {
    const pinned = reduce(down(rest), { type: "up", id: 1, x: 10, y: 10, time: 50, cardIndex: 2 });
    expect(reduce(down(pinned, 2, 4), { type: "modal" })).toEqual(rest);
  });
});
