import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Medallion } from "./Card";
import { cardNames, pawnColors } from "./data";
import { Icon } from "./icons";
import type { PublicTable } from "./api";
import { useGlideToSubmitOnce } from "./common";

/** Peek: choose whose hand to look into, shown as a lineup of the detectives' medallions. Select, then confirm. */
export function PassagePeekPicker({ table, targetIds, busy, onConfirm }: {
  table: PublicTable; targetIds: string[]; busy?: boolean; onConfirm: (playerId: string) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  const submitRef = useRef<HTMLButtonElement>(null);
  useGlideToSubmitOnce(!!picked, submitRef);
  const seats = targetIds.map((id) => table.players.find((seat) => seat.id === id)).filter((seat) => !!seat);
  const chosen = seats.find((seat) => seat!.id === picked);
  return (
    <div className="pp-layer" role="dialog" aria-modal="true" aria-label="Secret passage: peek at a hand">
      <div className="pp-panel">
        <span className="ui-kicker"><Icon name="lock" size={12} /> Only you · Secret passage</span>
        <h3 className="ui-sheet-title">You overhear a whisper</h3>
        <p className="pp-lead">Whose hand will you peek into? You will see one card, chosen at random.</p>
        <ul className="pp-lineup">
          {seats.map((seat) => (
            <li key={seat!.id}>
              <button type="button" className={`pp-seat${picked === seat!.id ? " picked" : ""}`} aria-pressed={picked === seat!.id}
                style={{ "--who": pawnColors[seat!.suspectId] } as CSSProperties} onClick={() => setPicked(seat!.id)}>
                <Medallion id={seat!.suspectId} size={64} live={picked === seat!.id} />
                <strong>{seat!.name}</strong>
                <small>{cardNames[seat!.suspectId]}</small>
              </button>
            </li>
          ))}
        </ul>
        <button ref={submitRef} type="button" className="phone-button" disabled={!picked || busy} onClick={() => picked && onConfirm(picked)}>
          {chosen ? `Peek at ${chosen.name}\u2019s hand` : "Choose a detective"}
        </button>
      </div>
    </div>
  );
}

/** Lost in the dark: a short, private moment. The candle gutters out and the turn ends on its own. */
export function DarkCandle({ momentKey, onDone }: { momentKey: string; onDone: () => void }) {
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => done.current(), reduced ? 2200 : 3800);
    return () => window.clearTimeout(timer);
  }, [momentKey]);
  return (
    <div className="pp-dark" role="status" aria-label="Lost in the dark" onClick={() => done.current()}>
      <div className="pp-candle" aria-hidden="true"><i className="pp-flame" /><i className="pp-wick" /><i className="pp-wax" /><i className="pp-smoke" /></div>
      <p><span>The candle gutters out</span><strong>Lost in the dark</strong><small>You find your way, but your turn is over.</small></p>
    </div>
  );
}

/**
 * Dropped evidence: after the confirm, the card leaves the hand fan and flies up and away to the Evidence Room.
 * Starts from the card's place in the dock; the server reveals it on the main screen.
 */
export function flyToEvidenceRoom(cardId: string) {
  // Item 164: a card confirmed from the tray flies from the tray; otherwise from the hand.
  const source = document.querySelector<HTMLElement>(`.dock-bank-card[data-card="${cardId}"]`)
    ?? document.querySelector<HTMLElement>(`.table-dock-card[data-card="${cardId}"]`);
  if (!source || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const from = source.getBoundingClientRect();
  const clone = source.cloneNode(true) as HTMLElement;
  Object.assign(clone.style, {
    position: "fixed", left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`,
    margin: "0", transform: "none", zIndex: "90", pointerEvents: "none", transition: "none",
    // Item 164 (owner): keep the card's rounded corners; its radius came from the dock's size variable, lost outside it.
    borderRadius: getComputedStyle(source).borderRadius || "7px", overflow: "hidden",
  });
  clone.style.setProperty("--dock-card-w", `${from.width}px`);
  clone.style.setProperty("--dock-card-h", `${from.height}px`);
  const label = document.createElement("div");
  label.className = "pp-evidence-label";
  label.textContent = "To the Evidence Room";
  document.body.appendChild(clone); document.body.appendChild(label);
  const flight = clone.animate([
    { transform: "none", opacity: 1, offset: 0 },
    { transform: `translate(${window.innerWidth / 2 - from.left - from.width / 2}px, ${-from.top * .55}px) scale(1.5) rotate(-4deg)`, opacity: 1, offset: .5 },
    { transform: `translate(${window.innerWidth / 2 - from.left - from.width / 2}px, ${-from.top - from.height}px) scale(.5) rotate(6deg)`, opacity: 0 },
  ], { duration: 1100, easing: "cubic-bezier(.4, 0, .2, 1)", fill: "forwards" });
  const cleanup = () => { clone.remove(); label.remove(); };
  flight.addEventListener("finish", cleanup);
  flight.addEventListener("cancel", cleanup);
}
