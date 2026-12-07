/**
 * Items 172/173 (owner, Dec 6): "Search the Room". The main screen counts in, then one painted room slides past from
 * left to right for 10 seconds (like the DVD's short clip). The picture goes away and the searcher answers one
 * multiple-choice question on their phone. Everyone then sees whether they were right, with the main screen zoomed in
 * on the part of the picture that holds the answer.
 *
 * Each game picks two rooms. A player may search a room until they get it right; after that only the other room is
 * left for them. No question is asked twice in a game unless the room's questions run out. A right answer shows one
 * random card that is not in the searcher's hand, not in the solution and not public evidence.
 */
import { searchBank, type SearchQuestion } from "./search-bank";

export const SEARCH_COUNT_IN_MS = 3_000;
export const SEARCH_LOOK_MS = 10_000;
export const SEARCH_ROOMS_PER_GAME = 2;

export const searchScenes = Object.keys(searchBank);

export type SearchChallenge = {
  sceneId: string; questionId: string; question: string; choices: string[]; answer: number; box: [number, number, number, number];
};

function shuffle<T>(items: T[], random: () => number) {
  const list = [...items];
  for (let index = list.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [list[index], list[other]] = [list[other], list[index]];
  }
  return list;
}

/** The two rooms this game uses. */
export function pickSearchRooms(random: () => number = Math.random): string[] {
  return shuffle(searchScenes.filter((scene) => searchBank[scene].length > 0), random).slice(0, SEARCH_ROOMS_PER_GAME);
}

/** A question about the scene that has not been asked this game (any, once they have all been asked). */
export function makeSearch(sceneId: string, asked: readonly string[], random: () => number = Math.random): SearchChallenge {
  const pool = searchBank[sceneId];
  const fresh = pool.filter(({ id }) => !asked.includes(id));
  const question: SearchQuestion = (fresh.length ? fresh : pool)[Math.floor(random() * (fresh.length || pool.length))];
  const numeric = question.choices.every((choice) => /^\d+$/.test(choice));
  const yesNo = question.choices.length === 2;
  const choices = numeric ? [...question.choices].sort((a, b) => Number(a) - Number(b))
    : yesNo ? [...question.choices] : shuffle(question.choices, random);
  return { sceneId, questionId: question.id, question: question.q, choices, answer: choices.indexOf(question.answer), box: question.box };
}
