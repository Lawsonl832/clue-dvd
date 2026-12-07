import { useEffect, useState } from "react";
import { cardNames } from "./data";
import { cardHaptic } from "./haptics";

/**
 * Item 163 (owner, Dec 6): Inspector Brown's interruptions must be impossible to miss on every device.
 * When he summons the detectives, each phone and iPad gets a full-screen pop-up with his portrait and his words.
 * The player closes it (to pick a card from the hand); the main screen still owns Continue (item 145).
 */
export function InspectorSummons({ momentId, message, roomId, mine, chosen }: {
  momentId: string; message?: string; roomId?: string;
  /** This player has to turn in a card. */
  mine: boolean;
  /** This player already chose their card. */
  chosen: boolean;
}) {
  const key = `clue-summons-seen:${momentId}`;
  const [open, setOpen] = useState(() => !sessionStorage.getItem(key));
  useEffect(() => { if (open) cardHaptic("turn"); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open || chosen) return null;
  const close = () => { sessionStorage.setItem(key, "1"); setOpen(false); };
  const room = roomId ? cardNames[roomId] ?? "that room" : null;
  const call = mine
    ? "You must turn in a card"
    : room ? `Detectives in the ${room} must turn in a card` : "The detectives must turn in a card";
  return (
    <div className="ins-stage" role="alertdialog" aria-modal="true" aria-labelledby="ins-title" aria-describedby="ins-message">
      <div className="ins-card">
        <p className="ins-kicker">❖ Scotland Yard · Interruption</p>
        <div className="ins-portrait"><img src="/images/ui/Inspector Brown.png" alt="" /></div>
        <h2 id="ins-title" className="ins-title">Inspector Brown</h2>
        <p className="ins-sub">has summoned the detectives</p>
        {message && <blockquote id="ins-message" className="ins-message">“{message}”</blockquote>}
        <p className={`ins-call${mine ? " ins-call-mine" : ""}`}>{call}</p>
        <button type="button" className="phone-button ins-go" onClick={close} autoFocus>
          {mine ? "Choose my card" : "Understood"}
        </button>
        <p className="ins-foot">The main screen continues once everyone has chosen.</p>
      </div>
    </div>
  );
}
