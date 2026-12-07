import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Card as CardFace } from "./Card";
import { cardNames, categories, pawnColors } from "./data";
import { cardHaptic } from "./haptics";

export type Transfer = {
  id: string; cardId: string; direction: "sent" | "received"; name: string; suspectId: string; turn?: number;
  /** A secret-passage peek: the card is shown privately, nobody proves anything wrong, and no acknowledgement is sent. */
  kind?: "peek" | "peeked";
};

// Long enough to read "You can prove … wrong" before the card leaves (owner item 48); the responder always taps to send, even with one matching card (item 98).
const SENT_MS = 2600;
const REVEAL_MS = 2900;
const RETURN_MS = 650;
const lifted = new Map<string, DOMRect>();

/** The responder's choice starts the lift at once; the flight takes off from the same spot when the server confirms. */
export function liftCard(cardId: string, element: HTMLElement) {
  element.classList.add("table-art-card-lifting");
  lifted.set(cardId, element.getBoundingClientRect());
}

function originOf(cardId: string) {
  const rect = lifted.get(cardId) ?? document.querySelector(`.table-dock-card[data-card="${cardId}"]`)?.getBoundingClientRect();
  lifted.delete(cardId);
  return rect;
}

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function categoryOf(cardId: string) {
  return categories.find(({ cards }) => cards.some(({ id }) => id === cardId))?.label ?? "Card";
}

function Card({ id, highResolution = false }: { id: string; highResolution?: boolean }) {
  return (
    <div className="table-flight-card">
      <div className="table-flight-inner">
        <div className="table-flight-face table-flight-front">
          <CardFace id={id} size="fill" highResolution={highResolution} sizes="min(58vw, 46vh, 300px)" />
        </div>
        <div className="table-flight-face table-flight-back" />
      </div>
    </div>
  );
}

/**
 * Only the two private phones render a transfer: the responder's card leaves to the right, arrives on the suggester's
 * phone from the left, and goes back out to the left when they tap All done. Everyone else sees a face-down card at most.
 */
export function CardTransfer({ transfer, onDone, onAcknowledge, acknowledgementDisabled, settled = false }: {
  transfer: Transfer; onDone: () => void; onAcknowledge?: () => Promise<boolean> | void;
  acknowledgementDisabled?: boolean; settled?: boolean;
}) {
  const reduced = useRef(reducedMotion()).current;
  const sent = transfer.direction === "sent";
  const [stage, setStage] = useState<"flight" | "revealed" | "leaving">(settled ? "revealed" : "flight");
  const [returnFailed, setReturnFailed] = useState(false);
  const origin = useRef(sent ? originOf(transfer.cardId) : undefined);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    document.querySelectorAll(".table-art-card-lifting").forEach((element) => element.classList.remove("table-art-card-lifting"));
    if (settled) return;
    // Haptics land on the physical moments: lift-off on the sender, the flip reveal on the receiver.
    const haptic = window.setTimeout(() => cardHaptic(sent ? "cardSent" : "cardReceived"), reduced ? 0 : sent ? 900 : 1050);
    const next = window.setTimeout(() => sent ? onDoneRef.current() : setStage("revealed"), reduced ? (sent ? 1400 : 900) : sent ? SENT_MS : REVEAL_MS);
    return () => { window.clearTimeout(haptic); window.clearTimeout(next); };
  }, [sent, reduced, settled]);

  useEffect(() => {
    if (stage !== "leaving") return;
    const timer = window.setTimeout(() => onDoneRef.current(), reduced ? 0 : RETURN_MS);
    return () => window.clearTimeout(timer);
  }, [stage, reduced]);

  if (sent) {
    const rect = origin.current;
    const start = rect ? {
      "--from-x": `${rect.left + rect.width / 2}px`, "--from-y": `${rect.top + rect.height / 2}px`, "--from-w": `${rect.width}px`,
    } : {};
    return (
      <div className={`table-flight table-flight-sent${reduced ? " table-flight-reduced" : ""}`} style={start as CSSProperties}
        role="status" aria-label={`${cardNames[transfer.cardId]} shown privately to ${transfer.name}`} data-testid="card-flight-sent">
        <Card id={transfer.cardId} />
        <p className="table-flight-caption table-flight-caption-sent">
          {transfer.kind === "peeked" ? <>
            <span>Secret passage</span>
            <strong>{transfer.name} peeks at one of your cards</strong>
          </> : <>
            <span>You can prove</span>
            <strong>{cardNames[transfer.suspectId] ?? transfer.name} wrong</strong>
          </>}
          <small>Showing {cardNames[transfer.cardId]} privately to {transfer.name}</small>
        </p>
      </div>
    );
  }

  const done = async () => {
    if (stage !== "revealed" || acknowledgementDisabled) return;
    const result = await onAcknowledge?.();
    if (result === false) {
      setReturnFailed(true);
      return;
    }
    setStage("leaving");
  };

  return (
    <div className={`table-flight table-flight-received table-flight-${stage}${settled && stage !== "leaving" ? " table-flight-settled" : ""}${reduced ? " table-flight-reduced" : ""}`}
      role="dialog" aria-modal="true" aria-label="A card is shown to you" data-testid="card-flight-received"
      onClick={() => { if (stage === "flight") setStage("revealed"); }}>
      <p className="table-flight-caption">
        {transfer.kind === "peek" ? <>
          <span>Secret passage</span>
          <strong>You peeked at {transfer.name}’s hand</strong>
        </> : <>
          <span>{transfer.name}</span>
          <strong className="table-flight-prove">{/* Owner item 119: the name in its suspect colour, the rest glowing gold. */}
            <em style={{ "--who": pawnColors[transfer.suspectId] ?? "#ffdf84" } as CSSProperties}>{cardNames[transfer.suspectId] ?? transfer.name}</em>
            {" "}<b>can prove you wrong</b></strong>
        </>}
      </p>
      <Card id={transfer.cardId} highResolution />
      <div className="table-flight-pad" aria-hidden="true">
        <span>{categoryOf(transfer.cardId)}</span>
        <strong>{cardNames[transfer.cardId]}</strong>
        <b className="table-flight-stamp">✓<small>Shown</small></b>
      </div>
      <p className="table-flight-note" role="status">{cardNames[transfer.cardId]} is marked on your Cluepad.</p>
      {returnFailed && <p className="table-flight-note" role="alert">Could not return the card. Try again.</p>}
      <button type="button" className="phone-button table-flight-done" onClick={(event) => { event.stopPropagation(); void done(); }}
        disabled={stage !== "revealed" || acknowledgementDisabled}>All done</button>
    </div>
  );
}
