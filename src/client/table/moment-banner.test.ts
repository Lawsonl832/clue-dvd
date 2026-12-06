import { describe, expect, it } from "vitest";
import { momentsOf, needsContinue } from "./MomentBanner";

describe("momentsOf", () => {
  it("shows only the head of the queue and counts the rest", () => {
    const { head, waiting } = momentsOf({ moments: ([
      { id: "a", kind: "inspector", title: "Inspector Brown" },
      { id: "b", kind: "butler", title: "Ashe’s Testimony" }] as unknown) as never });
    expect(head?.id).toBe("a");
    expect(waiting).toBe(1);
  });
  it("is empty without moments (older tables)", () => {
    expect(momentsOf({} as never).head).toBeNull();
    expect(momentsOf(undefined).waiting).toBe(0);
  });
});

describe("needsContinue", () => {
  it("waits only for turn-ins and the location event", () => {
    for (const kicker of ["turn-in"]) expect(needsContinue({ kicker })).toBe(true);
    for (const kicker of ["butler", "suggestion", "inspector", "announcement", "accusation"]) expect(needsContinue({ kicker })).toBe(false);
    expect(needsContinue(null)).toBe(false);
  });
});

it("reads a location turn-in", () => {
  const { head } = momentsOf({ moments: ([{ id: "t", kind: "turn-in", scope: "location", roomId: "L08", playerIds: ["p1"], title: "x", message: "m" }] as unknown) as never });
  expect(head?.location).toEqual({ roomId: "L08", playerIds: ["p1"] });
  expect(needsContinue(head)).toBe(true);
});
