/**
 * Item 172 (owner, Dec 6): "Search the Room". The searcher studies a painted room for a few moments (it pans left to
 * right like the DVD's short clip), the picture goes away, and one multiple-choice question about it follows.
 * Any of the scenes with any of the questions, picked at random. A right answer shows one random card that is not in
 * the searcher's hand (never part of the solution, never public evidence), without saying whose it is.
 *
 * Every answer below was checked by eye against the pictures (Dec 6).
 */
/** The main screen counts 3-2-1, then the room slides past; the searcher answers once it has gone. */
export const SEARCH_COUNT_IN_MS = 3_000;
export const SEARCH_LOOK_MS = 9_000;

export const searchScenes = ["hall", "lounge", "dining-room", "kitchen", "ballroom"] as const;
export type SearchScene = typeof searchScenes[number];

type Question = { id: string; text: string; options: string[]; answers: Record<SearchScene, string> };

const numbers = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, index) => String(from + index));

export const searchQuestions: Question[] = [
  {
    id: "lights", text: "How many lamps or wall lights were lit?", options: numbers(0, 7),
    answers: { hall: "2", lounge: "3", "dining-room": "0", kitchen: "2", ballroom: "6" },
  },
  {
    id: "paintings", text: "How many paintings hung on the walls?", options: numbers(0, 4),
    answers: { hall: "2", lounge: "1", "dining-room": "3", kitchen: "0", ballroom: "0" },
  },
  {
    id: "books", text: "How many books could you see?", options: numbers(0, 6),
    answers: { hall: "0", lounge: "4", "dining-room": "0", kitchen: "2", ballroom: "3" },
  },
  {
    id: "teacups", text: "How many teacups were set out?", options: numbers(0, 5),
    answers: { hall: "0", lounge: "2", "dining-room": "0", kitchen: "3", ballroom: "0" },
  },
  {
    id: "vases", text: "How many vases were in the room?", options: numbers(0, 4),
    answers: { hall: "1", lounge: "0", "dining-room": "2", kitchen: "0", ballroom: "2" },
  },
  {
    id: "seat", text: "What colour was the seating?", options: ["Red", "Green", "Blue", "Gold", "Purple", "Brown"],
    answers: { hall: "Red", lounge: "Green", "dining-room": "Blue", kitchen: "Green", ballroom: "Gold" },
  },
  {
    id: "clock", text: "Where was the clock?",
    options: ["Standing on the floor", "On the mantelpiece", "Hanging on the wall", "There was no clock"],
    answers: { hall: "Standing on the floor", lounge: "On the mantelpiece", "dining-room": "There was no clock",
      kitchen: "Hanging on the wall", ballroom: "Hanging on the wall" },
  },
  {
    id: "floor", text: "What covered the floor?",
    options: ["A long striped runner", "A round patterned rug", "Bare wooden boards", "Checkered tiles"],
    answers: { hall: "A long striped runner", lounge: "A round patterned rug", "dining-room": "Bare wooden boards",
      kitchen: "Checkered tiles", ballroom: "Checkered tiles" },
  },
  {
    id: "windows", text: "What about the windows?",
    options: ["Shut, no curtains", "Shut, with curtains", "Open, no curtains", "Open, with curtains"],
    answers: { hall: "Shut, no curtains", lounge: "Shut, with curtains", "dining-room": "Open, with curtains",
      kitchen: "Open, no curtains", ballroom: "Shut, with curtains" },
  },
  {
    id: "fire", text: "Was anything burning?",
    options: ["A fire in the fireplace", "A fire in the stove", "Only candles", "Nothing was burning"],
    answers: { hall: "Nothing was burning", lounge: "A fire in the fireplace", "dining-room": "Only candles",
      kitchen: "A fire in the stove", ballroom: "Nothing was burning" },
  },
];

export type SearchChallenge = { sceneId: SearchScene; questionId: string; question: string; choices: string[]; answer: number };

function shuffle<T>(items: T[], random: () => number) {
  const list = [...items];
  for (let index = list.length - 1; index > 0; index--) {
    const other = Math.floor(random() * (index + 1));
    [list[index], list[other]] = [list[other], list[index]];
  }
  return list;
}

/** A random scene and question, with four choices: the right one and three others. Numbers stay in order. */
export function makeSearch(random: () => number = Math.random): SearchChallenge {
  const sceneId = searchScenes[Math.floor(random() * searchScenes.length)];
  const question = searchQuestions[Math.floor(random() * searchQuestions.length)];
  const correct = question.answers[sceneId];
  const others = shuffle(question.options.filter((option) => option !== correct), random).slice(0, 3);
  const numeric = question.options.every((option) => /^\d+$/.test(option));
  const choices = numeric
    ? [correct, ...others].sort((a, b) => Number(a) - Number(b))
    : shuffle([correct, ...others], random);
  return { sceneId, questionId: question.id, question: question.text, choices, answer: choices.indexOf(correct) };
}
