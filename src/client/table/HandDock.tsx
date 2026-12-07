import { useEffect, useLayoutEffect, useReducer, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { Card } from "./Card";
import { cardNames } from "./data";
import { reduce, rest } from "./hand-gesture";

// Match the CSS pivot at 50% 120%. The farthest corner is at the top
// of the card on the side the rotation leans toward.
function overhang(angle: number, scale: number, cardW: number, cardH: number) {
  const radians = Math.abs(angle) * Math.PI / 180;
  return scale * (Math.sin(radians) * cardH * 1.2 + Math.cos(radians) * cardW / 2) - cardW / 2;
}

/** The printed cards are 640 × 942: the fan shows the whole face, name included (owner item 32). */
const CARD_ASPECT = .68;

type Geometry = { width: number; cardW: number; cardH: number };

function useGeometry(count: number, spread: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [geometry, setGeometry] = useState<Geometry>({ width: 340, cardW: 80, cardH: 111 });
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth;
      // Cards stay legible on a 393 pt phone and short enough for the Duo's 635 pt landscape height.
      const maxWidth = Math.max(54, Math.min(width / (count > 9 ? 4.8 : 4.2), window.innerHeight * .135, 108));
      const rotatedWidth = 1 + 2 * overhang(spread / 2, 1, 1, 1 / CARD_ASPECT);
      const fanWidth = width - 12 - Math.max(0, count - 1) * 9;
      const cardW = Math.floor(Math.min(maxWidth, Math.max(40, fanWidth / rotatedWidth)));
      setGeometry({ width, cardW, cardH: Math.round(cardW / CARD_ASPECT) });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    window.addEventListener("resize", measure);
    return () => { observer.disconnect(); window.removeEventListener("resize", measure); };
  }, [count, spread]);
  return [ref, geometry] as const;
}

/**
 * The private hand, held as a fan along the bottom of every tab. Press and roll a finger across it to lift each card
 * in turn; tap to hold one up. When a suggestion asks for a card, the cards that can answer it rise out of the hand.
 */
/** A full-screen moment for answering a suggestion, styled like the received-card overlay. */
export type DockStage = { eyebrow: string; title: string; detail?: string; note?: string };

function ChoiceStage({ stage, choices, verb, disabled, onChoose }: {
  stage: DockStage; choices: string[]; verb: string; disabled?: boolean; onChoose: (cardId: string, element: HTMLElement) => void;
}) {
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => { setPicked(null); }, [choices.join()]);
  // Space the cards across the stage: large for one or two, smaller as more qualify.
  const many = choices.length > 3;
  return (
    <div className={`table-stage${many ? " table-stage-many" : ""}`} role="dialog" aria-modal="true" aria-labelledby="table-stage-title"
      style={{ "--n": choices.length } as CSSProperties}>
      <p className="table-stage-caption">
        <span>{stage.eyebrow}</span>
        <strong id="table-stage-title">{stage.title}</strong>
      </p>
      {stage.detail && <p className="table-stage-detail">{stage.detail}</p>}
      <div className="table-stage-cards">
        {choices.map((id, index) => (
          <button key={id} type="button" className={`table-stage-card${picked === id ? " picked" : picked ? " passed" : ""}`}
            style={{ "--i": index } as CSSProperties} disabled={disabled || !!picked} aria-label={`${verb} ${cardNames[id]}`}
            onClick={(event) => { setPicked(id); onChoose(id, event.currentTarget); }}>
            <Card id={id} size="fill" sizes="(orientation: landscape) min(30vh, 220px), min(40vw, 260px)" label="" />
          </button>
        ))}
      </div>
      {stage.note && <p className="table-stage-note">{stage.note}</p>}
    </div>
  );
}

export type PushBank = {
  pushed: string[];
  /** How many cards the tray holds. */
  need: number;
  /** Only these cards may be pushed (all of them when absent). */
  allowed?: string[];
  onPush: (cardId: string) => void;
  onReturn: (cardId: string) => void;
  confirm?: { label: string; onConfirm: () => void };
  /** The tray's cards were sent; they can only come back if onReturn still applies (e.g. changing a turn-in). */
  sent?: boolean;
};

/** The tray the pushed cards wait in. Drag a card down out of it, or tap it, to put it back in the hand. */
function PushTray({ bank, cardW, disabled, caption }: { bank: PushBank; cardW: number; disabled?: boolean; caption?: string }) {
  const [pull, setPull] = useState<{ id: string; y: number; dy: number } | null>(null);
  // Item 165 (owner): the tray sits mid-screen, well above the hand, so the cards visibly travel up into it.
  const w = Math.round(Math.max(cardW * 1.05, Math.min(window.innerWidth * .2, 120)));
  const full = bank.pushed.length >= bank.need;
  return (
    <div className={`dock-bank${full ? " dock-bank-full" : ""}${bank.sent ? " dock-bank-sent" : ""}`} style={{ "--bank-w": `${w}px` } as CSSProperties}>
      {caption && <p className="dock-bank-caption" role="status">{caption}</p>}
      <div className="dock-bank-slots">
        {Array.from({ length: bank.need }, (_, index) => {
          const id = bank.pushed[index];
          if (!id) return <span key={`empty-${index}`} className="dock-bank-slot" aria-hidden="true"><span className="dock-bank-arrow">↑</span></span>;
          const dy = pull?.id === id ? pull.dy : 0;
          return (
            <button key={id} type="button" className="dock-bank-slot dock-bank-card" data-card={id}
              aria-label={`Put ${cardNames[id]} back in your hand`} disabled={disabled && !bank.sent}
              style={{ transform: dy ? `translateY(${dy}px) rotate(${dy / 12}deg)` : undefined, transition: pull?.id === id ? "none" : undefined }}
              onPointerDown={(event) => { try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* gone */ } setPull({ id, y: event.clientY, dy: 0 }); }}
              onPointerMove={(event) => {
                if (pull?.id !== id) return;
                const next = Math.max(0, event.clientY - pull.y);
                if (next > 46) { setPull(null); bank.onReturn(id); return; }
                setPull({ ...pull, dy: next });
              }}
              onPointerUp={() => { if (pull?.id === id && pull.dy < 8) bank.onReturn(id); setPull(null); }}
              onPointerCancel={() => setPull(null)}>
              <Card id={id} size="fill" sizes={`${w * 2}px`} label="" />
            </button>
          );
        })}
      </div>
      {bank.sent ? <span className="dock-bank-done">✓ Sent</span>
        : full && bank.confirm && <button type="button" className="phone-button table-dock-confirm dock-bank-confirm" disabled={disabled}
          onClick={bank.confirm.onConfirm}>{bank.confirm.label}</button>}
    </div>
  );
}

export function HandDock({ cards, choices = [], prompt = "Choose which card to show", verb = "Show", note, noteAction, away = [], returning, onChoose, disabled, hidden, stage, selected, confirm, push }: {
  cards: string[];
  prompt?: string;
  verb?: string;
  note?: string;
  choices?: string[];
  away?: string[];
  returning?: string | null;
  onChoose?: (cardId: string, element: HTMLElement) => void;
  disabled?: boolean;
  hidden?: boolean;
  /** Show the choice as a full-screen stage over everything instead of raising cards out of the fan. */
  stage?: DockStage;
  /** A card picked but not yet sent: it stays raised and glowing until the player confirms (owner item 57). */
  selected?: string | null;
  confirm?: { label: string; onConfirm: () => void };
  /** A small action beside the note (e.g. "Put back"). */
  noteAction?: { label: string; onClick: () => void };
  /**
   * Item 156 (owner): roll a finger along the hand, then slide the card under it up and out of the dock to give it up.
   * Item 164: pushed cards wait in a small tray above the hand until confirmed; pull one down (or tap it) to take it back.
   */
  push?: PushBank;
}) {
  const count = cards.length;
  const spread = count > 1 ? Math.min(count * 4.5, 40) : 0;
  const [fanRef, { width, cardW, cardH }] = useGeometry(count, spread);
  const [gesture, dispatch] = useReducer(reduce, rest);
  const { active, pinned } = gesture;
  const [drag, setDrag] = useState(0);
  const activeRef = useRef(active);
  activeRef.current = active;
  const pushedAway = push?.pushed ?? [];
  away = [...away, ...pushedAway];
  const press = useRef(gesture.press);
  press.current = gesture.press;
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const dock = useRef<HTMLDivElement>(null);
  // Cards that arrive after the hand first showed rise into their slot (owner item 88).
  const known = useRef<Set<string> | null>(null);
  const fresh = known.current ? cards.filter((id) => !known.current!.has(id)) : [];
  useEffect(() => { known.current = new Set(cards); });
  // Keep the page's last lines scrollable above the dock, whatever its height.
  useLayoutEffect(() => {
    const element = dock.current;
    if (!element) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--dock-space", `${Math.ceil(element.offsetHeight + 12)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => { observer.disconnect(); root.style.removeProperty("--dock-space"); };
  });
  const staged = !!stage && choices.length > 0 && !!onChoose;
  const choosing = !staged && choices.length > 0 && !!onChoose;
  // A few answering cards leave the fan side by side; when most of the hand qualifies the fan itself is the choice.
  const lineUp = choices.length <= 4;
  const edge = (angle: number, scale: number) => overhang(angle, scale, cardW, cardH) + 6;
  const inset = edge(spread / 2, 1);
  const step = count > 1 ? Math.max(0, Math.min(cardW * .68, (width - cardW - 2 * inset) / (count - 1))) : 0;

  // 84: whatever interrupts a touch (cancel, lost capture, a second finger, a sheet or overlay opening, a tab switch,
  // backgrounding), the lift state returns to rest. See hand-gesture.ts.
  useEffect(() => {
    const reset = () => dispatch({ type: "interrupt" });
    const hiddenReset = () => { if (document.visibilityState !== "visible") reset(); };
    window.addEventListener("blur", reset);
    window.addEventListener("pagehide", reset);
    window.addEventListener("touchcancel", reset);
    window.addEventListener("pointercancel", reset);
    document.addEventListener("visibilitychange", hiddenReset);
    return () => {
      window.removeEventListener("blur", reset);
      window.removeEventListener("pagehide", reset);
      window.removeEventListener("touchcancel", reset);
      window.removeEventListener("pointercancel", reset);
      document.removeEventListener("visibilitychange", hiddenReset);
    };
  }, []);
  // A sheet or full-screen moment opening over the hand ends any lift (FEEDBACK 91), however the card got raised.
  useEffect(() => {
    let open = !!document.querySelector('[aria-modal="true"]');
    const observer = new MutationObserver(() => {
      const now = !!document.querySelector('[aria-modal="true"]');
      if (now && !open) dispatch({ type: "modal" });
      open = now;
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  // A held-up card drops back when the player touches anywhere outside the hand.
  useEffect(() => {
    if (pinned === null) return;
    const outside = (event: Event) => { if (!dock.current?.contains(event.target as Node)) dispatch({ type: "outside" }); };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [pinned]);
  // An overlay, stage or new choice taking over mid-drag ends the gesture; so does the hand changing under the finger.
  useEffect(() => { dispatch({ type: "interrupt" }); }, [staged, choosing, count, disabled, hidden]);
  useEffect(() => { dispatch({ type: "unpin" }); }, [choosing, count]);
  useEffect(() => {
    if (pinned !== null && (away.includes(cards[pinned]) || cards[pinned] === returning)) dispatch({ type: "unpin" });
  }, [away, cards, pinned, returning]);

  const centerX = (index: number) => width / 2 + (index - (count - 1) / 2) * step;
  const indexAt = (clientX: number) => {
    const box = fanRef.current?.getBoundingClientRect();
    if (!box || !count) return null;
    const x = clientX - box.left;
    let best: number | null = null;
    for (let index = 0; index < count; index++) {
      if (away.includes(cards[index])) continue;
      if (best === null || Math.abs(centerX(index) - x) < Math.abs(centerX(best) - x)) best = index;
    }
    return best;
  };

  function choose(index: number) {
    const id = cards[index];
    const element = buttons.current[index];
    if (choosing && !disabled && choices.includes(id) && element) onChoose?.(id, element);
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const card = (event.target as HTMLElement).closest<HTMLElement>(".table-dock-card")?.dataset.card;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* the pointer is already gone */ }
    dispatch({
      type: "down", primary: event.isPrimary, index: card ? cards.indexOf(card) : indexAt(event.clientX),
      press: { x: event.clientX, y: event.clientY, time: event.timeStamp, id: event.pointerId, card },
    });
  }
  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (press.current?.id !== event.pointerId) return;
    // Mouse released without an up event: end the gesture.
    if (event.pointerType === "mouse" && event.buttons === 0) { dispatch({ type: "cancel", id: event.pointerId }); return; }
    if (push) {  // pushing only stages the card; sending waits until the end, so a busy moment never blocks the gesture
      const rise = Math.max(0, (press.current?.y ?? event.clientY) - event.clientY);
      const index = activeRef.current;
      const pushable = index !== null && !away.includes(cards[index]) && (!push.allowed || push.allowed.includes(cards[index]))
        && push.pushed.length < push.need && !push.sent;
      if (rise > cardH * .85 && pushable) {
        // Pushed out of the hand: the card leaves the dock and the gesture ends.
        setDrag(0);
        dispatch({ type: "cancel", id: event.pointerId });
        push.onPush(cards[index]);
        return;
      }
      setDrag(rise);
      // While sliding up, the finger stays on the chosen card instead of rolling to its neighbours.
      if (rise > 14) return;
    }
    dispatch({ type: "move", id: event.pointerId, index: indexAt(event.clientX) });
  }
  function onPointerUp(event: PointerEvent<HTMLDivElement>) {
    setDrag(0);
    const start = press.current;
    if (!start || start.id !== event.pointerId) return;
    const index = start.card ? cards.indexOf(start.card) : -1;
    const tap = Math.hypot(event.clientX - start.x, event.clientY - start.y) < 12 && event.timeStamp - start.time < 650;
    if (tap && index >= 0 && choosing && choices.includes(cards[index])) {
      dispatch({ type: "cancel", id: event.pointerId });
      choose(index);
      return;
    }
    dispatch({ type: "up", id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp, cardIndex: index });
  }

  if (hidden || !count) return null;
  const fallback = choices.map((id) => (
    <button key={id} type="button" className="table-link" disabled={disabled}
      onClick={() => { const index = cards.indexOf(id); if (index >= 0) choose(index); }}>
      {verb} {cardNames[id]}
    </button>
  ));
  const selectedIndex = selected && choosing ? cards.indexOf(selected) : -1;
  const raised = active ?? pinned ?? (selectedIndex >= 0 ? selectedIndex : null);

  return (<>
    {staged && <ChoiceStage stage={stage!} choices={choices} verb={verb} disabled={disabled} onChoose={(id, element) => {
      const index = cards.indexOf(id);
      if (index >= 0) onChoose?.(id, element);
    }} />}
    <div ref={dock} className={`table-dock${choosing ? " table-dock-choosing" : ""}${staged ? " table-dock-staged" : ""}`} role="region" aria-label="Your hand"
      style={{ "--dock-card-w": `${cardW}px`, "--dock-card-h": `${cardH}px` } as CSSProperties}>
      {choosing && <div className="table-dock-prompt" role="status">
        <strong>{prompt}</strong>
        {confirm && <button type="button" className="phone-button table-dock-confirm" disabled={disabled}
          onClick={confirm.onConfirm}>{confirm.label}</button>}
        {lineUp ? <span className="table-dock-fallback">{fallback}</span> : <details className="table-dock-list">
          <summary className="table-link">Choose from a list</summary>
          <span className="table-dock-fallback">{fallback}</span>
        </details>}
      </div>}
      {note && !choosing && !push && <p className={`table-dock-note${push ? " table-dock-note-push" : ""}`} role="status">{note}
        {noteAction && <button type="button" className="table-link table-dock-note-action" onClick={noteAction.onClick}>{noteAction.label}</button>}</p>}
      {/* Item 183: the tray lives on top of the page (it floats mid-screen), never under the notebook's cards. */}
      {push && createPortal(<PushTray bank={push} cardW={cardW} disabled={disabled} caption={note} />, document.body)}
      <div className="table-dock-fan" ref={fanRef} onPointerDown={onPointerDown} onPointerMove={onPointerMove}
        onPointerUp={onPointerUp} onPointerCancel={(event) => { setDrag(0); dispatch({ type: "cancel", id: event.pointerId }); }}
        onLostPointerCapture={(event) => { setDrag(0); dispatch({ type: "cancel", id: event.pointerId }); }}>
        {cards.map((id, index) => {
          const u = count > 1 ? (index - (count - 1) / 2) / ((count - 1) / 2) : 0;
          const choice = choosing && choices.includes(id);
          const up = raised === index;
          const distance = raised === null ? 0 : index - raised;
          // Neighbours lean away from a lifted card so its face is clear.
          const nudge = raised === null || distance === 0 ? 0 : Math.sign(distance) * cardW * .3 / Math.abs(distance) ** .7;
          const lift = (up ? cardH * (choosing ? .56 : .72) + (push && active === index ? drag : 0) : choice ? cardH * (lineUp ? .5 : .12) : 0);
          // Cards that can answer a suggestion leave the fan and line up above it, side by side.
          const slot = choices.indexOf(id);
          const x = choice && lineUp ? width * (slot + 1) / (choices.length + 1) - cardW / 2 : centerX(index) - cardW / 2 + nudge;
          const scale = up ? (choosing ? 1.16 : 1.42) : choice ? 1.08 : 1;
          const angle = up || (choice && lineUp) ? 0 : u * spread / 2;
          const expansion = edge(angle, scale);
          const style = {
            "--x": `${Math.max(expansion, Math.min(x, width - cardW - expansion))}px`,
            "--y": `${(choice && lineUp ? 0 : u * u * cardH * .12) - lift}px`,
            "--r": `${angle}deg`,
            "--s": scale,
            zIndex: up ? 60 : choice ? 30 + index : index + 1,
          } as CSSProperties;
          return (
            <button key={id} type="button" ref={(element) => { buttons.current[index] = element; }}
              className={`table-dock-card${push && active === index && drag > 0 ? " table-dock-card-dragging" : ""}${fresh.includes(id) ? " table-dock-card-new" : ""}${up ? " table-dock-card-up" : ""}${selected === id && choosing ? " table-dock-card-selected" : ""}${choice ? " table-dock-card-choice" : ""}${(choosing && !choice) || (push?.allowed && !push.allowed.includes(id)) ? " table-dock-card-muted" : ""}${away.includes(id) ? " table-dock-card-away" : ""}${returning === id ? " table-dock-card-returning" : ""}`}
              style={style} data-card={id}
              aria-label={choice ? `${verb} ${cardNames[id]}` : cardNames[id]}
              aria-hidden={away.includes(id) || undefined}
              tabIndex={away.includes(id) ? -1 : undefined}
              aria-disabled={choosing && (!choice || disabled) ? true : undefined}
              onFocus={(event) => { if (event.currentTarget.matches(":focus-visible")) dispatch({ type: "focus", index }); }} onBlur={() => dispatch({ type: "interrupt" })}
              onClick={(event) => {
                // Pointer presses are handled on the fan; this path is for the keyboard and switch control.
                if (event.detail !== 0) return;
                if (choice) choose(index);
                else dispatch({ type: "tapCard", index });
              }}>
              <Card id={id} size="fill" sizes={`${Math.round(cardW * (choosing ? 1.9 : 1.45))}px`} label="" />
            </button>
          );
        })}
      </div>
    </div>
  </>);
}
