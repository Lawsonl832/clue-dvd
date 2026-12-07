import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cardNames } from "./data";
import { cardHaptic } from "./haptics";
import { BUTLER_ART, INSPECTOR_ART, pickArt } from "./character-art";
import "./inspector-summons.css";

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
        <div className="ins-portrait"><img src={pickArt(INSPECTOR_ART, momentId)} alt="" /></div>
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

/** Item 184 (owner): the main screen's summons: the phone's design, larger, and the only place Continue lives. */
export function HostInspectorSummons({ momentId, message, roomId, names, continuing, canContinue, onContinue }: {
  momentId: string; message?: string; roomId?: string; names: string[]; continuing: boolean; canContinue: boolean; onContinue: () => void;
}) {
  const room = roomId ? cardNames[roomId] ?? "that room" : null;
  const who = room ? `${new Intl.ListFormat("en").format(names) || "The detectives"} in the ${room} must turn in a card`
    : "Every detective must turn in a card";
  return (
    <div className="ins-stage ins-host" role="dialog" aria-modal="true" aria-labelledby="ins-host-title">
      <div className="ins-card">
        <p className="ins-kicker">❖ Scotland Yard · Interruption</p>
        <div className="ins-portrait"><img src={pickArt(INSPECTOR_ART, momentId)} alt="" /></div>
        <h2 id="ins-host-title" className="ins-title">Inspector Brown</h2>
        <p className="ins-sub">has summoned the detectives</p>
        {message && <blockquote className="ins-message">“{message}”</blockquote>}
        <p className="ins-call ins-call-mine">{who}</p>
        <button type="button" className="phone-button ins-go" onClick={onContinue} disabled={!canContinue || continuing} autoFocus>
          {continuing ? "Continuing…" : "Continue"}
        </button>
        <p className="ins-foot">Detectives choose their card on their phones, then continue here.</p>
      </div>
    </div>
  );
}

/**
 * Items 187/189 (owner): "Inspector Brown would like to see you". A note is good news, not an alarm: it slides in as the
 * clipped memo from the Notes tab, signed by the Inspector, on a calm backdrop.
 */
export function InspectorNote({ id, text, onCluepad, onClose }: { id: string; text: string; onCluepad: () => void; onClose: () => void }) {
  useEffect(() => { cardHaptic("cardReceived"); }, []);
  const number = id.match(/\d+/)?.[0];
  return createPortal(
    <div className="memo-stage" role="dialog" aria-modal="true" aria-labelledby="memo-title">
      <p className="memo-kicker">❖ Only you · Inspector Brown’s file</p>
      <article className="memo-sheet">
        <span className="memo-clip" aria-hidden="true" />
        <span className="memo-stamp" aria-hidden="true"><img src={pickArt(INSPECTOR_ART, `note-${id}`)} alt="" /></span>
        <h2 id="memo-title" className="memo-title">Inspector’s Note {number}</h2>
        <p className="memo-text">{text.replace(/^\s*inspector[’']s note\s*\d*\s*[:.-]\s*/i, "")}</p>
        <p className="memo-sign">— Insp. Brown, Scotland Yard</p>
      </article>
      <p className="memo-foot">Filed in your Notes and the Case File.</p>
      <div className="ins-actions">
        <button type="button" className="phone-button secondary" onClick={onCluepad}>Open Cluepad</button>
        <button type="button" className="phone-button memo-go" onClick={onClose} autoFocus>Noted</button>
      </div>
    </div>, document.body);
}

/** Item 187: the main screen's Inspector announcements (notes available, rooms opening…) in the same design. */
export function HostInspectorNotice({ momentId, eyebrow, title, body, butler }: { momentId: string; eyebrow: string; title: string; body: string; butler?: boolean }) {
  return (
    <div className="ins-stage ins-host" role="status" aria-label={title}>
      <div className="ins-card">
        <p className="ins-kicker">❖ {eyebrow}</p>
        <div className="ins-portrait"><img src={pickArt(butler ? BUTLER_ART : INSPECTOR_ART, momentId)} alt="" /></div>
        <h2 className="ins-title">{title}</h2>
        {body && <blockquote className="ins-message">“{body}”</blockquote>}
      </div>
    </div>
  );
}
