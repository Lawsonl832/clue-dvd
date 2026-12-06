import type { PlayerView, PublicTable } from "./api";

/** The mover's pending secret-passage choice (API.md, "Secret passage outcomes"). Only the mover ever receives it. */
export type PassageChoice =
  | { id: string; turn: number; outcome: "peek"; targetPlayerIds: string[] }
  | { id: string; turn: number; outcome: "dropped-evidence"; cardIds: string[] };

export function passageChoiceOf(me: PlayerView | undefined | null): PassageChoice | null {
  const choice = (me as { passageChoice?: PassageChoice | null } | undefined)?.passageChoice;
  return choice && (choice.outcome === "peek" || choice.outcome === "dropped-evidence") ? choice : null;
}

/** A peek receipt in the mover's shown-card history: not a disproof, so no acknowledgement and no "can prove you wrong". */
export const isPeekReceipt = (receipt: object) => (receipt as { source?: string }).source === "passage-peek";

type Moment = { id: string; kind?: string; outcome?: string; playerId?: string };

/** The public "lost in the dark" moment for this player, if one is up. The mover gets a private candle moment. */
export function lostInDark(table: Pick<PublicTable, "moments"> | null | undefined, playerId: string | undefined): string | null {
  const moment = ((table?.moments ?? []) as Moment[]).find((entry) => entry.kind === "passage" && entry.outcome === "lost" && entry.playerId === playerId);
  return moment?.id ?? null;
}
