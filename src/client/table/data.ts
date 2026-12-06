import { ITEMS, LOCATIONS, SUSPECTS, TIMES } from "../../shared/game-elements";
import { itemImageById, locationImageById, suspectImageById, timeImageById } from "../phone/assets";

export const evidenceRoom = "SPECIAL01";
export const categories = [
  { field: "suspectId", pad: "suspects", label: "Who", cards: SUSPECTS },
  { field: "itemId", pad: "items", label: "What", cards: ITEMS },
  { field: "locationId", pad: "locations", label: "Where", cards: LOCATIONS },
  { field: "timeId", pad: "times", label: "When", cards: TIMES },
] as const;

/** Suggestion and accusation order follows the Cluepad: Who, Where, When, What (owner item 56). */
export const pickerOrder = [categories[0], categories[2], categories[3], categories[1]];

/** Hand order (owner item 88): Cluepad order, Suspects, Locations, Times, Items, each in the original card order. */
const handOrder = new Map<string, number>(
  [...SUSPECTS, ...LOCATIONS, ...TIMES, ...ITEMS].map(({ id }, index) => [id, index]));
export function sortHand(ids: readonly string[]): string[] {
  const rank = (id: string) => handOrder.get(id) ?? Number.MAX_SAFE_INTEGER;
  return [...ids].sort((a, b) => rank(a) - rank(b));
}

export const cardNames = Object.fromEntries(
  [...SUSPECTS, ...ITEMS, ...LOCATIONS, ...TIMES, { id: evidenceRoom, name: "Evidence Room" }].map(
    ({ id, name }) => [id, name]
  )
);
export const cardImages = { ...suspectImageById, ...itemImageById, ...locationImageById, ...timeImageById };
export const pawnColors: Record<string, string> = {
  // Card-extracted suspect colors (docs/digital/theme/THEME.md §3.2); ring highlights for
  // Peacock, Plum and Lavender so they stay legible on plum velvet.
  S01: "#d9465b", S02: "#dbb24b", S03: "#ccd0e0", S04: "#4e9a74", S05: "#7a85cf",
  S06: "#c484bc", S07: "#4bafa2", S08: "#6995db", S09: "#d9b0eb", S10: "#dc7049",
};

// Center points from RULES.md §8.3, with room for short labels on compact screens.
export const roomPoints: Record<string, [number, number]> = {
  L09: [21, 19], L01: [47, 19], L02: [72, 19],
  L08: [21, 40], L07: [21, 60], SPECIAL01: [47, 49], L03: [72, 49],
  L06: [21, 80], L05: [47, 78], L04: [72, 78],
  L11: [91, 44], L10: [59, 93],
};

export const walkways: [string, string][] = [
  ["SPECIAL01", "L01"], ["SPECIAL01", "L03"], ["SPECIAL01", "L05"],
  ["SPECIAL01", "L07"], ["SPECIAL01", "L08"], ["L09", "L01"],
  ["L09", "L08"], ["L01", "L02"], ["L01", "L11"], ["L02", "L03"],
  ["L08", "L07"], ["L07", "L06"], ["L03", "L04"], ["L03", "L11"],
  ["L06", "L05"], ["L06", "L10"], ["L05", "L04"], ["L10", "L11"],
];
export const passages: [string, string][] = [["L02", "L06"], ["L09", "L04"]];
