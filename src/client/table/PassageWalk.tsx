import { useEffect, useState } from "react";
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
