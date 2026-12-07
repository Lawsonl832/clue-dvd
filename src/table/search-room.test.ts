import { describe, expect, it } from "vitest";
import { makeSearch, searchQuestions, searchScenes } from "./search-room";

describe("search the room", () => {
  it("every question has an answer among its options for every scene", () => {
    for (const question of searchQuestions) {
      for (const scene of searchScenes) expect(question.options).toContain(question.answers[scene]);
    }
  });
  it("deals four different choices with the right answer at the stored index", () => {
    for (let run = 0; run < 400; run++) {
      const search = makeSearch();
      const question = searchQuestions.find(({ id }) => id === search.questionId)!;
      expect(new Set(search.choices).size).toBe(4);
      expect(search.choices[search.answer]).toBe(question.answers[search.sceneId]);
    }
  });
});
