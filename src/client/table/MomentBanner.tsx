import { useState } from "react";
import { Icon } from "./icons";
import type { PublicTable } from "./api";

/** The head of the server's public pop-up queue, as the phone needs it. */
export type PublicMoment = { id: string; title: string; kicker?: string; location?: { roomId: string; playerIds: string[] } };

/**
 * Only prompts that wait for players (Inspector card turn-ins, including the location event, which is kind "turn-in" with scope "location") show a Continue banner.
 * Everything else (testimony, suggestion results, accusation verdicts, announcements) advances by itself and stays
 * in the Case File, so the phone shows nothing for it (owner item 81).
 */
export const waitingKinds: ReadonlySet<string> = new Set(["turn-in"]);
export const needsContinue = (moment: { kicker?: string } | null | undefined) => !!moment?.kicker && waitingKinds.has(moment.kicker);

function locationOf(moment: unknown): PublicMoment["location"] {
  const { scope, roomId, playerIds } = moment as { scope?: string; roomId?: string; playerIds?: string[] };
  return scope === "location" && roomId ? { roomId, playerIds: playerIds ?? [] } : undefined;
}

/** Reads the server's pop-up queue (table.moments) from a snapshot: show only the head. */
export function momentsOf(table: Pick<PublicTable, "moments"> | null | undefined) {
  const queue = table?.moments ?? [];
  const first = queue[0];
  return {
    head: first ? { id: first.id, title: first.title, kicker: first.kind, location: locationOf(first) } : null as PublicMoment | null,
    waiting: Math.max(0, queue.length - 1),
  };
}

/** Compact banner shown on every phone while a public pop-up is up on the main screen. Any player may continue it for the table. */
export function MomentBanner({ moment, waiting, disabled, onContinue, note }: {
  moment: PublicMoment; waiting: number; note?: string; disabled: boolean; onContinue?: (id: string) => Promise<unknown> | void;
}) {
  const [sending, setSending] = useState(false);
  async function go() {
    setSending(true);
    try { await onContinue?.(moment.id); } finally { setSending(false); }
  }
  return (
    <section className="ui-moment" role="status" aria-label="Main screen announcement">
      <span className="ui-moment-text">
        <small className="ui-kicker"><Icon name="file" size={12} /> Main screen{waiting ? ` · ${waiting} more` : ""}</small>
        <strong>{moment.title}</strong>
        {note && <span className="ui-moment-note">{note}</span>}
      </span>
      {/* Item 145 (owner): the main screen alone continues the Inspector's summons; phones only see it. */}
      {onContinue ? <button type="button" className="phone-button ui-moment-continue" disabled={disabled || sending} onClick={go}>Continue</button>
        : <span className="ui-moment-note ui-moment-wait">Continue on the main screen</span>}
    </section>
  );
}
