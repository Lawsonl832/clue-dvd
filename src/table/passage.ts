/**
 * Owner (Dec 7): most trips (70%) pass quietly; peek, dropped evidence and lost each 10%. No Pantry cards from the passage
 * ("found-item" stays in the type for old saves but is never drawn).
 */
export const PASSAGE_OUTCOME_PERCENTAGES = {
  clear: 70,
  peek: 10,
  "dropped-evidence": 10,
  lost: 10,
  "found-item": 0,
} as const;

export type PassageOutcome = keyof typeof PASSAGE_OUTCOME_PERCENTAGES;

const outcomes = Object.entries(PASSAGE_OUTCOME_PERCENTAGES) as [PassageOutcome, number][];

export function passageOutcome(random: number): PassageOutcome {
  let roll = random * 100;
  for (const [outcome, percentage] of outcomes) {
    if (roll < percentage) return outcome;
    roll -= percentage;
  }
  throw new RangeError("Passage draw must be in [0, 1)");
}

export function newPassageSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

// Mulberry32. Persist the state with the table so a restart or a failed
// optimistic write does not change the result of the next accepted command.
export function passageRandom(state: number) {
  const nextState = (state + 0x6d2b79f5) >>> 0;
  let mixed = Math.imul(nextState ^ (nextState >>> 15), nextState | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return { state: nextState, value: ((mixed ^ (mixed >>> 14)) >>> 0) / 0x100000000 };
}
