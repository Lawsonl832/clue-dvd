import type { PlayerView } from "./api";
import type { Finals } from "./cluepad-logic";

/** What this detective's Cluepad says: circled cards (kept on this phone) and crossed-out or automatically marked ones. */
export function cluepadGuide(code: string, me: Pick<PlayerView, "playerId" | "eliminations" | "autoMarks">) {
  let finals: Finals = {};
  try { finals = JSON.parse(localStorage.getItem(`clue-table-final:${code}:${me.playerId}`) ?? "null") ?? {}; } catch { /* No circles. */ }
  const circled = new Set(Object.keys(finals).filter((key) => finals[key]).map((key) => key.split(":")[1]));
  const struck = new Set<string>([...Object.values(me.eliminations).flat(), ...me.autoMarks.map(({ cardId }) => cardId)]);
  return { circled, struck };
}
