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

/**
 * The two board rooms this game hides a search in (the DVD had two per game). The photo shown is picked per search;
 * matching photo to room can come later, once there are enough questions per room to stay fresh.
 */
export function pickSearchRooms(roomIds: readonly string[], random: () => number = Math.random): string[] {
  return shuffle([...roomIds], random).slice(0, SEARCH_ROOMS_PER_GAME);
}

/**
 * Owner (Dec 6): the developer test case always uses the same photo and the same single question, so the owner can
 * test the feature without seeing the real questions.
 */
export const DEV_SEARCH = { sceneId: "dining-room", questionId: "dining-candles-count" };

/** Owner (Dec 7): each board room shows its own painted photo. */
export const SCENE_FOR_ROOM: Record<string, string> = {
  L01: "hall", L02: "lounge", L03: "dining-room", L04: "kitchen", L05: "ballroom", L06: "conservatory",
  L07: "billiard-room", L08: "library", L09: "study", L10: "rose-garden", L11: "fountain",
};

/** Board rooms that have a photo and checked questions, so they can hold a search. */
export function searchableRoomIds(): string[] {
  return Object.entries(SCENE_FOR_ROOM).filter(([, scene]) => (searchBank[scene]?.length ?? 0) > 0).map(([roomId]) => roomId);
}

export function pickSearchScene(dev: boolean, roomId?: string, random: () => number = Math.random): string {
  if (dev && searchBank[DEV_SEARCH.sceneId]) return DEV_SEARCH.sceneId;
  const own = roomId ? SCENE_FOR_ROOM[roomId] : undefined;
  if (own && searchBank[own]?.length) return own;
  const scenes = searchScenes.filter((scene) => searchBank[scene].length > 0);
  return scenes[Math.floor(random() * scenes.length)];
}

/** A question about the scene that has not been asked this game (any, once they have all been asked). */
export function makeSearch(sceneId: string, asked: readonly string[], random: () => number = Math.random, dev = false): SearchChallenge {
  const bank = searchBank[sceneId];
  const fixed = dev ? bank.filter(({ id }) => id === DEV_SEARCH.questionId) : [];
  const pool = fixed.length ? fixed : dev ? bank.slice(0, 1) : bank;
  const fresh = pool.filter(({ id }) => !asked.includes(id));
  const question: SearchQuestion = (fresh.length ? fresh : pool)[Math.floor(random() * (fresh.length || pool.length))];
  const numeric = question.choices.every((choice) => /^\d+$/.test(choice));
  const yesNo = question.choices.length === 2;
  const choices = numeric ? [...question.choices].sort((a, b) => Number(a) - Number(b))
    : yesNo ? [...question.choices] : shuffle(question.choices, random);
  return { sceneId, questionId: question.id, question: question.q, choices, answer: choices.indexOf(question.answer), box: question.box };
}
