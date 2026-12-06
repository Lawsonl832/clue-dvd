import type { PhoneEliminations } from "../../phone/types";

/**
 * The original web phone clue pad's rules (src/client/phone/PhonePlayerPage.tsx), kept pure so they can be tested.
 * A row key is `<group>:<cardId>`, as in the original, so its saved marks read the same way.
 */
export type Group = keyof PhoneEliminations;
export type Quadrant = "tl" | "tr" | "bl" | "br";
export type Tool = "X" | "/" | "✓" | "?" | "dot";
export type Marks = Record<string, Record<string, string>>;
export type Finals = Record<string, boolean>;
export type PadEdit =
  | { type: "mark"; rowKey: string; seatId: string; previous: string; next: string }
  | { type: "row"; rowKey: string; prevEliminated: boolean; nextEliminated: boolean; prevFinal: boolean; nextFinal: boolean };

export const tools: { tool: Tool; label: string }[] = [
  { tool: "X", label: "X" }, { tool: "/", label: "Slash" }, { tool: "✓", label: "Check" },
  { tool: "?", label: "Question mark" }, { tool: "dot", label: "Corner dots" },
];

export const rowKey = (group: Group, id: string) => `${group}:${id}`;

export function parseRowKey(key: string): [Group, string] {
  const [group, id] = key.split(":");
  return [group as Group, id];
}

export function dotsOf(value: string): Quadrant[] {
  return value.startsWith("dot:") ? value.slice(4).split(",").filter(Boolean) as Quadrant[] : [];
}

/**
 * A box tap. A symbol tool puts its symbol in the box, or clears the box if that symbol is already there.
 * The dot tool toggles one dot in the tapped corner; other corners keep theirs, and a symbol in the box gives way.
 */
export function nextCellValue(current: string, tool: Tool, quadrant?: Quadrant): string {
  if (tool !== "dot") return current === tool ? "" : tool;
  if (!quadrant) return current;
  const dots = dotsOf(current);
  const next = dots.includes(quadrant) ? dots.filter((dot) => dot !== quadrant) : [...dots, quadrant];
  return next.length ? `dot:${next.join(",")}` : "";
}

/** A tap on a name strikes the row (or un-strikes it), and always takes a circle off. */
export function tapRow(key: string, eliminated: boolean, final: boolean): Extract<PadEdit, { type: "row" }> {
  return { type: "row", rowKey: key, prevEliminated: eliminated, nextEliminated: !eliminated, prevFinal: final, nextFinal: false };
}

/** Holding a name circles it as a likely answer (or uncircles it); circling also lifts a strike. */
export function holdRow(key: string, eliminated: boolean, final: boolean): Extract<PadEdit, { type: "row" }> {
  const nextFinal = !final;
  return { type: "row", rowKey: key, prevEliminated: eliminated, nextEliminated: nextFinal ? false : eliminated, prevFinal: final, nextFinal };
}

export function setEliminated(eliminations: PhoneEliminations, key: string, on: boolean): PhoneEliminations {
  const [group, id] = parseRowKey(key);
  const list = eliminations[group] ?? [];
  if (list.includes(id) === on) return eliminations;
  return { ...eliminations, [group]: on ? [...list, id] : list.filter((value) => value !== id) };
}

export function setMark(marks: Marks, key: string, seatId: string, value: string): Marks {
  return { ...marks, [key]: { ...(marks[key] ?? {}), [seatId]: value } };
}

export function setFinal(finals: Finals, key: string, on: boolean): Finals {
  const next = { ...finals };
  if (on) next[key] = true;
  else delete next[key];
  return next;
}

/** Short column headings, as the original drew them: "Miss Scarlet" is MS, "Rusty" is RU. */
export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "--";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/** Earlier table builds kept every mark in one map: `<cardId>:<seatId>` for boxes and `<cardId>` = "○" for a circle. */
export function migrateOldPencil(old: Record<string, string>, groupOf: (cardId: string) => Group | undefined) {
  const marks: Marks = {};
  const finals: Finals = {};
  for (const [key, value] of Object.entries(old)) {
    if (!value) continue;
    const [cardId, seatId] = key.split(":");
    const group = groupOf(cardId);
    if (!group) continue;
    const symbol = value === "•" ? "dot:tl" : value;
    if (!seatId) {
      if (value === "○") finals[rowKey(group, cardId)] = true;
    } else if (["X", "/", "✓", "?"].includes(symbol) || symbol.startsWith("dot:")) {
      marks[rowKey(group, cardId)] = { ...(marks[rowKey(group, cardId)] ?? {}), [seatId]: symbol };
    }
  }
  return { marks, finals };
}
