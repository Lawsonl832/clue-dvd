import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "./passage-walk.css";

/**
 * Item 176 (owner, Dec 6): like the DVD's clip, the main screen walks down into the secret passage, bears right and
 * stops, then the outcome is revealed. Plays once per passage moment, then gets out of the way.
 */
export const PASSAGE_WALK_MS = 6_500;

export function PassageWalk({ id, name }: { id: string; name?: string }) {
  const key = `clue-passage-walk:${id}`;
  const [done, setDone] = useState(() => !!sessionStorage.getItem(key));
  useEffect(() => { sessionStorage.setItem(key, "1"); }, [key]);
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setDone(true), reduced ? 1_200 : PASSAGE_WALK_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (done) return null;
  return (
    <div className="pw-stage" aria-hidden="true">
      <div className="pw-frame"><img src="/images/passage/secret-passage-1600.webp" alt="" draggable={false} /></div>
      <p className="pw-caption">{name ? `${name} takes the secret passage…` : "Into the secret passage…"}</p>
    </div>
  );
}

/**
 * Item 185 (owner): the mover's phone waits on "eyes on the main screen" while the walk-in plays there, so nobody
 * misses the secret passage, then the outcome (a card gained, lost or peeked) shows on the phone.
 */
export function PassageWait({ id }: { id: string }) {
  const key = `clue-passage-wait:${id}`;
  const [done, setDone] = useState(() => !!sessionStorage.getItem(key));
  const [left, setLeft] = useState(Math.ceil(PASSAGE_WALK_MS / 1000));
  useEffect(() => {
    if (done) return;
    sessionStorage.setItem(key, "1");
    const end = Date.now() + PASSAGE_WALK_MS;
    const tick = window.setInterval(() => {
      const remaining = Math.ceil((end - Date.now()) / 1000);
      if (remaining <= 0) { setDone(true); window.clearInterval(tick); } else setLeft(remaining);
    }, 200);
    return () => window.clearInterval(tick);
  }, [done, key]);
  if (done) return null;
  return createPortal(
    <div className="pw-wait" role="dialog" aria-modal="true" aria-label="Secret passage">
      <div className="pw-wait-thumb"><img src="/images/passage/secret-passage-900.webp" alt="" /></div>
      <p className="pw-wait-kicker">❖ Secret passage</p>
      <h2 className="pw-wait-title">Eyes on the main screen</h2>
      <p className="pw-wait-count" aria-live="polite">{left}</p>
      <p className="pw-wait-hint">What waits in the dark shows up there first.</p>
    </div>, document.body);
}
