import { describe, expect, it } from "vitest";
import { searchBank } from "./search-bank";
import { makeSearch, pickSearchRooms, searchScenes } from "./search-room";

describe("search the room", () => {
  it("every question's answer is one of its choices, choices are distinct, and the proof box is inside the picture", () => {
    const ids = new Set<string>();
    for (const scene of searchScenes) {
      for (const question of searchBank[scene]) {
        expect(question.choices).toContain(question.answer);
        expect(new Set(question.choices).size).toBe(question.choices.length);
        expect(ids.has(question.id)).toBe(false);
        ids.add(question.id);
        const [x, y, w, h] = question.box;
        expect(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.001 && y + h <= 1.001).toBe(true);
      }
    }
  });
  it("keeps the right answer at the stored index and never repeats a question while fresh ones remain", () => {
    for (const scene of searchScenes) {
      const asked: string[] = [];
      for (let run = 0; run < searchBank[scene].length; run++) {
        const search = makeSearch(scene, asked);
        const question = searchBank[scene].find(({ id }) => id === search.questionId)!;
        expect(search.choices[search.answer]).toBe(question.answer);
        expect(asked).not.toContain(search.questionId);
        asked.push(search.questionId);
      }
    }
  });
  it("picks two different rooms per game", () => {
    const rooms = pickSearchRooms(["L01", "L02", "L03", "L04"]);
    expect(rooms).toHaveLength(2);
    expect(new Set(rooms).size).toBe(2);
  });
});
