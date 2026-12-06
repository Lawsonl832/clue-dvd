import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { SuggestionCards } from "../../table/rules";
import { CardImg } from "./card-art";
import { Card } from "./Card";
import { cardNames, pickerOrder as categories } from "./data";
import { narrowedNote, orderForAccusation } from "./accuse-order";
import { useGlideToSubmitOnce } from "./common";

type Field = (typeof categories)[number]["field"];
export type CaseGuess = Partial<Record<Field, string>>;

const accusationKey = (code: string, playerId: string) => `clue-table-accusation:${code}:${playerId}`;

/** The accuser's own guess, kept on this phone so the reveal can show it (the server keeps it private). */
export function rememberAccusation(code: string, playerId: string, turn: number, cards: CaseGuess) {
  try { sessionStorage.setItem(accusationKey(code, playerId), JSON.stringify({ turn, cards })); } catch { /* The reveal shows backs. */ }
}
export function recallAccusation(code: string, playerId: string, turn: number): CaseGuess | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(accusationKey(code, playerId)) ?? "null") as { turn: number; cards: CaseGuess } | null;
    return saved?.turn === turn ? saved.cards : null;
  } catch { return null; }
}

/**
 * Pick a theory from the real cards: a slot per category on top in Cluepad order (Who, Where, When, What), the deck for the
 * open slot below. A suggestion leaves out one category (What, unless the player changes it) and names the room you stand in; `noWhere` makes it a suggestion without a room.
 * An accusation names all four.
 */
export function CardPicker({ mode, room, noWhere = false, hand, disabled, onSubmit, onCancel, guide }: {
  mode: "suggest" | "accuse"; room: string; noWhere?: boolean; hand: string[]; disabled: boolean;
  /** The detective's Cluepad: circled cards lead an accusation and crossed-out ones tuck behind "Show all". */
  guide?: { circled: ReadonlySet<string>; struck: ReadonlySet<string> };
  onSubmit: (cards: SuggestionCards) => void; onCancel?: () => void;
}) {
  const accusing = mode === "accuse";
  const roomLocked = !accusing && !noWhere;
  const [left, setLeft] = useState<Field | null>(accusing ? null : noWhere ? "locationId" : "itemId");
  const [picks, setPicks] = useState<CaseGuess>(roomLocked ? { locationId: room } : {});
  const included = categories.filter(({ field }) => field !== left);
  const choosable = included.filter(({ field }) => !(roomLocked && field === "locationId"));
  const [open, setOpen] = useState<Field>(choosable[0].field);
  const [confirming, setConfirming] = useState(false);
  const [showAll, setShowAll] = useState(false);
  // "Seal this accusation?" opens at the foot of a long picker; bring it and its buttons into view.
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (confirming) confirmRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [confirming]);
  const openCategory = categories.find(({ field }) => field === open && field !== left
    && !(roomLocked && field === "locationId")) ?? choosable.find(({ field }) => !picks[field]) ?? choosable[0];
  const complete = included.every(({ field }) => picks[field]);
  const chosen = included.map(({ field }) => picks[field]!).filter(Boolean);
  // Item 157: the first time the theory is complete, glide the Submit/Accuse button into view if it is off screen.
  const submitRef = useRef<HTMLButtonElement>(null);
  useGlideToSubmitOnce(complete, submitRef);

  const narrowed = accusing && guide ? orderForAccusation(openCategory.cards, { ...guide, picked: picks[openCategory.field] }) : null;
  const shown = narrowed ? (showAll ? [...narrowed.visible, ...narrowed.hidden] : narrowed.visible) : openCategory.cards;

  function pick(field: Field, id: string) {
    const next = { ...picks, [field]: id };
    setPicks(next);
    const after = choosable.find(({ field: other }) => other !== field && !next[other]);
    if (after) window.setTimeout(() => setOpen(after.field), 260);
  }

  function leaveOut(field: Field) {
    if (noWhere) return;
    setLeft(field);
    const firstOpen = categories.find(({ field: other }) => other !== field && !(roomLocked && other === "locationId") && !picks[other]);
    if (firstOpen) setOpen(firstOpen.field);
  }

  function submit() {
    if (!complete || disabled) return;
    if (accusing && !confirming) { setConfirming(true); return; }
    onSubmit(Object.fromEntries(included.map(({ field }) => [field, picks[field]])) as SuggestionCards);
  }

  return (
    <section className={`table-picker table-picker-${mode}`} aria-label={accusing ? "Accusation" : "Suggestion"}>
      <header className="table-picker-head">
        <span className="table-picker-kicker">{accusing ? "The Evidence Room" : noWhere ? "Suggestion · no room" : `Suggestion · ${cardNames[room]}`}</span>
        <h3>{accusing ? "Make your accusation" : "Make a suggestion"}</h3>
        {/* Owner item 118: Back lives top-left, Submit top-right; the bottom row is gone. */}
        {!confirming && onCancel && <button type="button" className="table-picker-back" onClick={onCancel}>‹ Back</button>}
        {/* Owner item 114: submit from the top too, without scrolling past the card rows. */}
        {!confirming && <button ref={submitRef} type="button" className={`table-picker-quick${complete ? " ready" : ""}`} disabled={!complete || disabled}
          onClick={submit} aria-label={accusing ? "Accuse" : "Submit suggestion"}>{accusing ? "Accuse" : "Submit"}</button>}
        <p>{accusing ? "Name who stole what, from where, and when. A wrong guess costs you cards."
          : noWhere ? "Name three: who, when and what."
            : "Your room is named for you. Pick who and when; tap Add back on What to name an item instead."}</p>
      </header>

      <div className="table-picker-slots" role="tablist" aria-label="Your theory">
        {categories.map(({ field, label }) => {
          const out = field === left;
          const locked = roomLocked && field === "locationId";
          const id = picks[field];
          return (
            <div key={field} className={`table-picker-slot${out ? " out" : ""}${id && !out ? " filled" : ""}${openCategory.field === field && !out ? " open" : ""}`}>
              <button type="button" role="tab" aria-selected={openCategory.field === field && !out}
                aria-label={`${label}: ${out ? "left out" : id ? cardNames[id] : "not chosen"}`}
                disabled={locked} onClick={() => { if (out) { if (!noWhere) setLeft(null); } else setOpen(field); }}>
                <span className="table-picker-slot-label">{label}</span>
                <span className="table-picker-slot-card">
                  {id && !out ? <Card key={id} id={id} size="fill" sizes="(min-width: 700px) 110px, 22vw" label="" /> : <i aria-hidden="true">{out ? "—" : "?"}</i>}
                </span>
                <span className="table-picker-slot-name" aria-hidden={id && !out ? true : undefined}>{id && !out ? "\u00a0" : out ? "Left out" : locked ? cardNames[room] : "Choose"}</span>
              </button>
              {!accusing && !noWhere && <button type="button" className="table-picker-leave" aria-pressed={out}
                onClick={() => (out ? setLeft(null) : leaveOut(field))}>{out ? "Add back" : "Leave out"}</button>}
            </div>
          );
        })}
      </div>

      {left !== null || accusing ? <div className="table-picker-deck" role="tabpanel" aria-label={`${openCategory.label} cards`} key={openCategory.field}>
        {shown.map(({ id, name }, index) => (
          <button key={id} type="button" style={{ animationDelay: `${index * 22}ms` }}
            className={`table-picker-card${picks[openCategory.field] === id ? " chosen" : ""}`}
            aria-pressed={picks[openCategory.field] === id} aria-label={name} onClick={() => pick(openCategory.field, id)}>
            <Card id={id} size="fill" sizes="(min-width: 700px) 140px, 24vw" label="" />
            {hand.includes(id) && <em>Yours</em>}
            {guide?.circled.has(id) && <b className="table-picker-circled" aria-label="Circled on your Cluepad">Circled</b>}
            {showAll && guide?.struck.has(id) && !guide.circled.has(id) && <b className="table-picker-crossed" aria-label="Crossed out on your Cluepad">Crossed out</b>}
          </button>
        ))}
        {narrowed && narrowed.hidden.length > 0 && <div className="table-picker-narrow">
          <small role="status">{narrowedNote(narrowed.hidden.length, showAll)}</small>
          <button type="button" className="phone-button secondary" aria-pressed={showAll} onClick={() => setShowAll(!showAll)}>
            {showAll ? "Back to my Cluepad view" : `Show all ${openCategory.cards.length}`}</button>
        </div>}
      </div> : <p className="table-picker-hint" role="status">Choose a category to leave out.</p>}

      {confirming && complete && <div ref={confirmRef} className="table-picker-confirm" role="alertdialog" aria-label="Seal your accusation">
        <p>Seal this accusation?</p>
        <div className="table-picker-fan">{chosen.map((id, index) => <CardImg key={id} id={id} alt={cardNames[id]} sizes="76px"
          style={{ "--i": index - (chosen.length - 1) / 2 } as CSSProperties} />)}</div>
        <div className="table-picker-actions">
          <button type="button" className="phone-button secondary" onClick={() => setConfirming(false)}>Not yet</button>
          <button type="button" className="phone-button table-picker-seal" disabled={disabled} onClick={submit}>Seal &amp; accuse</button>
        </div>
      </div>}

    </section>
  );
}
