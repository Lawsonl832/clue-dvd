import { useEffect, useRef, useState } from "react";
import { Card } from "./Card";
import { cardNames } from "./data";
import { Icon } from "./icons";

const FALL_MS = 560;
const FLY_MS = 780;

/**
 * Ashe hands the detective an Item (owner item 87): the card sits centred on the screen over its panel. On "Into my hand"
 * the panel falls down and away while the card holds still, then the card flies into its sorted slot in the hand fan.
 */
export function HandedItem({ cardId, onDone, fromPassage = false }: { cardId: string; onDone: () => void; fromPassage?: boolean }) {
  const [phase, setPhase] = useState<"show" | "fall" | "fly">("show");
  const card = useRef<HTMLSpanElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const reduced = useRef(typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches).current;

  useEffect(() => {
    if (phase !== "fall") return;
    const timer = window.setTimeout(() => setPhase("fly"), reduced ? 0 : FALL_MS);
    return () => window.clearTimeout(timer);
  }, [phase, reduced]);

  useEffect(() => {
    if (phase !== "fly") return;
    const element = card.current;
    const target = document.querySelector<HTMLElement>(`.table-dock-card[data-card="${cardId}"]`);
    if (!element || reduced) { done.current(); return; }
    const from = element.getBoundingClientRect();
    let dx = 0, dy = window.innerHeight, scale = .4, angle = 0;
    if (target) {
      const to = target.getBoundingClientRect();
      dx = to.left + to.width / 2 - (from.left + from.width / 2);
      dy = to.top + to.height / 2 - (from.top + from.height / 2);
      scale = target.offsetWidth / from.width;
      // Land at the card's own tilt in the fan, so the hand-off has no straight-then-tilted snap (owner item 123).
      angle = parseFloat(getComputedStyle(target).getPropertyValue("--r")) || 0;
      target.style.opacity = "0"; // the real card takes over where the flight lands
    }
    const flight = element.animate([
      { transform: "none" },
      { transform: `translate(${dx * .5}px, ${dy * .35 - 24}px) scale(${(1 + scale) / 2 + .08}) rotate(${angle * .5}deg)`, offset: .45 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale}) rotate(${angle}deg)` },
    ], { duration: FLY_MS, easing: "cubic-bezier(.45, 0, .2, 1)", fill: "forwards" });
    const finish = () => { if (target) target.style.opacity = ""; done.current(); };
    flight.addEventListener("finish", finish);
    flight.addEventListener("cancel", finish);
    return () => { flight.cancel(); if (target) target.style.opacity = ""; };
  }, [phase, cardId, reduced]);

  const leave = () => setPhase((current) => current === "show" ? "fall" : current);
  return (
    <div className={`ui-handed-layer ui-handed-${phase}`} role="dialog" aria-modal="true" aria-label={fromPassage ? "You found an item in the passage" : "Ashe handed you an item"}
      onKeyDown={(event) => { if (event.key === "Escape") leave(); }}>
      <div className="ui-handed-scrim" aria-hidden="true" onClick={leave} />
      <div className="ui-handed-panel">
        <span className="ui-kicker"><Icon name="lock" size={12} /> Only you · {fromPassage ? "Secret passage" : "Ashe the Butler"}</span>
        <h3 className="ui-sheet-title">{fromPassage ? `You found the ${cardNames[cardId]} in the passage` : `Ashe handed you the ${cardNames[cardId]}`}</h3>
        <span className="ui-handed-gap" aria-hidden="true" />
        <p className="ui-sheet-foot">It joins your hand and is marked on your Cluepad. Nobody else sees it.</p>
        <button type="button" className="phone-button" autoFocus onClick={leave} disabled={phase !== "show"}>Into my hand</button>
      </div>
      <span ref={card} className="ui-handed-card2"><Card id={cardId} size="large" highResolution sizes="(min-width: 700px) 240px, 52vw" label="" /></span>
    </div>
  );
}
