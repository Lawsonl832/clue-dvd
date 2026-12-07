import { Fragment, memo, useEffect, useRef, useState, type CSSProperties } from "react";
import type { PhoneEliminations } from "../../phone/types";
import type { PlayerView, PublicTable } from "./api";
import { cardNames, categories } from "./data";
import { Icon } from "./icons";
import { Medallion } from "./Card";
import "./cluepad.css";
import {
  dotsOf, holdRow, initials, migrateOldPencil, nextCellValue, rowKey, setEliminated, setFinal, setMark, tapRow, tools,
  type Finals, type Group, type Marks, type PadEdit, type Quadrant, type Tool,
} from "./cluepad-logic";

// One continuous sheet in the original's order: Suspects, Locations, Time, Items.
const sections: { group: Group; title: string; groups: { label: string; ids: string[] }[] }[] = [
  { group: "suspects", title: "Suspects", groups: [
    { label: "Men", ids: ["S02", "S04", "S06", "S08", "S10"] },
    { label: "Women", ids: ["S01", "S03", "S05", "S07", "S09"] },
  ] },
  { group: "locations", title: "Locations", groups: [{ label: "", ids: categories[2].cards.map(({ id }) => id) }] },
  { group: "times", title: "Time", groups: [{ label: "", ids: categories[3].cards.map(({ id }) => id) }] },
  { group: "items", title: "Items", groups: [
    { label: "Antiques", ids: ["I01", "I02", "I03"] },
    { label: "Desk Items", ids: ["I05", "I06", "I07", "I08"] },
    { label: "Jewelry", ids: ["I04", "I09", "I10", "I11"] },
  ] },
];
const groupOf = (cardId: string) => sections.find(({ groups }) => groups.some(({ ids }) => ids.includes(cardId)))?.group;
const autoReasons: Record<string, string> = { held: "in your hand", shown: "shown to you", inspected: "inspected", public: "public evidence" };
// Item 161: the rubber stamp a known row wears on the paper.
const stamps: Record<string, string> = { held: "In hand", inspected: "Inspected", public: "Evidence" };

/** The little picture beside each name: the suspect's medallion, or a snip of the card's art. */
function Thumb({ id }: { id: string }) {
  if (id.startsWith("S")) return <Medallion id={id} size={26} className="pad-thumb-medallion" />;
  return <span className="pad-thumb" aria-hidden="true" style={{ backgroundImage: `url(/images/cards/bank/${id}-160.webp)` }} />;
}

function readJson<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) ?? "null") as T | null; }
  catch { return null; }
}
function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Keep the marks for this visit. */ }
}
const sameEliminations = (a: PhoneEliminations, b: PhoneEliminations) =>
  (Object.keys(a) as Group[]).every((group) => a[group].length === b[group].length && a[group].every((id) => b[group].includes(id)));

const Cell = memo(function Cell({ value, tool, label, onMark }: {
  value: string; tool: Tool; label: string; onMark: (quadrant?: Quadrant) => void;
}) {
  const dots = dotsOf(value);
  return (
    <span className={`phone-deduction-cell phone-deduction-cell-button${value ? " marked" : ""}`}>
      {dots.length ? dots.map((dot) => <span key={dot} className={`phone-deduction-dot phone-deduction-dot-${dot}`} />) : value}
      {tool === "dot" ? <span className="phone-deduction-quad">
        {(["tl", "tr", "bl", "br"] as const).map((quad) => (
          <button key={quad} type="button" className="phone-deduction-quad-btn"
            aria-label={`${label}, ${{ tl: "top left", tr: "top right", bl: "bottom left", br: "bottom right" }[quad]} dot`}
            aria-pressed={dots.includes(quad)} onPointerDown={() => onMark(quad)} />
        ))}
      </span> : <button type="button" className="table-cell-hit" aria-label={`${label}${value ? `, ${value}` : ""}`}
        onPointerDown={() => onMark()} />}
    </span>
  );
});

/**
 * The detective's clue pad, ported from the original web phone page.
 * Struck rows (eliminations) save to the table; box marks and circles stay on this phone, as they did before.
 */
export function Cluepad({ me, table, onSave }: {
  me: PlayerView; table: PublicTable;
  onSave: (pad: { eliminations: PhoneEliminations }) => Promise<boolean>;
}) {
  const base = `${table.code}:${me.playerId}`;
  const [initial] = useState(() => {
    const marks = readJson<Marks>(`clue-table-marks:${base}`);
    const finals = readJson<Finals>(`clue-table-final:${base}`);
    if (marks || finals) return { marks: marks ?? {}, finals: finals ?? {} };
    return migrateOldPencil(readJson<Record<string, string>>(`clue-table-pencil:${base}`) ?? {}, groupOf);
  });
  const [marks, setMarks] = useState<Marks>(initial.marks);
  const [finals, setFinals] = useState<Finals>(initial.finals);
  const [eliminations, setEliminations] = useState<PhoneEliminations>(me.eliminations);
  const [history, setHistory] = useState<PadEdit[]>([]);
  const [tool, setTool] = useState<Tool>("X");
  const [uncircled, setUncircled] = useState<string | null>(null);
  const state = useRef({ marks, finals, eliminations, history });
  state.current = { marks, finals, eliminations, history };
  const unsaved = useRef(false);
  const press = useRef<{ x: number; y: number; timer: number } | null>(null);
  const held = useRef(false);
  const uncircleTimer = useRef(0);

  const seats = table.players.filter(({ id }) => id !== me.playerId);
  const seatName = (playerId: string) => table.players.find(({ id }) => id === playerId)?.name ?? "a detective";
  const automatic = new Map(me.autoMarks.map(({ cardId, sources }) => [cardId, sources]));

  useEffect(() => writeJson(`clue-table-marks:${base}`, marks), [base, marks]);
  useEffect(() => writeJson(`clue-table-final:${base}`, finals), [base, finals]);
  useEffect(() => () => {
    if (press.current) window.clearTimeout(press.current.timer);
    window.clearTimeout(uncircleTimer.current);
  }, []);

  // Take the table's copy unless this phone has strikes still on their way.
  useEffect(() => {
    if (!unsaved.current && !sameEliminations(me.eliminations, state.current.eliminations)) setEliminations(me.eliminations);
  }, [me.eliminations]);

  // Strikes show at once and save in the background; a save that loses a race with another action tries again.
  useEffect(() => {
    if (!unsaved.current) return;
    let stopped = false;
    let tries = 0;
    let timer = 0;
    const attempt = async () => {
      const ok = await onSave({ eliminations });
      if (stopped) return;
      if (ok) unsaved.current = false;
      else timer = window.setTimeout(attempt, Math.min(600 * 2 ** tries++, 6000));
    };
    timer = window.setTimeout(attempt, 200);
    return () => { stopped = true; window.clearTimeout(timer); };
  }, [eliminations]); // eslint-disable-line react-hooks/exhaustive-deps

  function record(edit: PadEdit) {
    setHistory((edits) => [edit, ...edits].slice(0, 80));
  }

  function applyRow(edit: Extract<PadEdit, { type: "row" }>, undo = false) {
    const eliminated = undo ? edit.prevEliminated : edit.nextEliminated;
    const final = undo ? edit.prevFinal : edit.nextFinal;
    if (eliminated !== edit[undo ? "nextEliminated" : "prevEliminated"]) {
      unsaved.current = true;
      setEliminations((current) => setEliminated(current, edit.rowKey, eliminated));
    }
    setFinals((current) => setFinal(current, edit.rowKey, final));
    if (!final && edit[undo ? "nextFinal" : "prevFinal"]) {
      setUncircled(edit.rowKey);
      window.clearTimeout(uncircleTimer.current);
      uncircleTimer.current = window.setTimeout(() => setUncircled(null), 500);
    }
  }

  function markCell(key: string, seatId: string, quadrant?: Quadrant) {
    const previous = state.current.marks[key]?.[seatId] ?? "";
    const next = nextCellValue(previous, tool, quadrant);
    if (next === previous) return;
    record({ type: "mark", rowKey: key, seatId, previous, next });
    setMarks((current) => setMark(current, key, seatId, next));
  }

  function rowState(key: string, id: string, group: Group) {
    return { eliminated: state.current.eliminations[group].includes(id), final: !!state.current.finals[key] };
  }

  function cancelPress() {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  }

  function undo() {
    const [latest] = state.current.history;
    if (!latest) return;
    setHistory((edits) => edits.slice(1));
    if (latest.type === "mark") setMarks((current) => setMark(current, latest.rowKey, latest.seatId, latest.previous));
    else applyRow(latest, true);
  }

  return (
    <div className="phone-deduction-sheet table-cluepad-sheet">
      {/* The mark bar rides at the top of the page as you scroll (owner item 66). */}
      <div className="phone-deduction-toolbar table-cluepad-toolbar" role="group" aria-label="Clue pad marks">
        <button type="button" className="phone-deduction-tool" onPointerDown={undo} disabled={!history.length}>
          <span className="phone-deduction-tool-symbol">Undo</span>
        </button>
        {tools.map(({ tool: option, label }) => (
          <button key={option} type="button" aria-label={label} aria-pressed={tool === option}
            className={`phone-deduction-tool${tool === option ? " active" : ""}`} onClick={() => setTool(option)}>
            <span className="phone-deduction-tool-symbol">{option}</span>
          </button>
        ))}
      </div>
      <div className={`phone-deduction-paper table-cluepad${seats.length > 6 ? " table-cluepad-crowd" : ""}`}
        style={{ "--deduction-cols": Math.max(seats.length, 1) } as CSSProperties}>
        <div className="phone-deduction-left">
          {sections.map(({ group, title, groups }, index) => <section className="phone-deduction-section" key={group} aria-label={title}>
            <div className="phone-deduction-title-row pad-title-row">
              <h3>{title}</h3>
              <span className="pad-open">{(() => {
                const ids = groups.flatMap((entry) => entry.ids);
                const open = ids.filter((id) => !automatic.has(id) && !eliminations[group].includes(id)).length;
                return `${open} of ${ids.length} open`;
              })()}</span>
            </div>
            {index === 0 && <p className="phone-deduction-hint pad-hint">Tap a name to cross it off · hold it to circle your suspect</p>}
            <div className="phone-deduction-table">
              <div className="phone-deduction-header">
                <span className="phone-deduction-row-label" />
                <span className="phone-deduction-cells">
                  {seats.map(({ id, suspectId, name }) => <span key={id} className="phone-deduction-header-cell" title={name}>
                    <Medallion id={suspectId} size={seats.length > 6 ? 17 : 22} className="pad-seat" />
                    <small>{initials(cardNames[suspectId] || name)}</small>
                  </span>)}
                </span>
              </div>
              {groups.map(({ label, ids }, groupIndex) => <Fragment key={label || group}>
                {groupIndex > 0 && <div className="phone-deduction-divider" />}
                {label && <div className="phone-deduction-group-label">{label}</div>}
                {ids.map((id) => {
                  const key = rowKey(group, id);
                  const auto = automatic.get(id);
                  const struck = !!auto || eliminations[group].includes(id);
                  const final = !auto && !!finals[key];
                  const reason = auto?.map((source) => autoReasons[source]).filter(Boolean).join(", ");
                  // A card someone showed you after your suggestion: its own ink and a small seen mark (owner item 49).
                  const shownBy = auto?.includes("shown") && !auto.includes("held")
                    ? me.shownCards.filter(({ cardId }) => cardId === id).map(({ responderId }) => seatName(responderId)).at(-1) ?? "a detective"
                    : null;
                  return <div key={id}
                    className={`phone-deduction-row${struck ? " marked eliminated" : ""}${final ? " final" : ""}${uncircled === key ? " uncircled" : ""}${auto ? " table-row-known" : ""}${shownBy ? " table-row-shown" : ""}`}>
                    <button type="button" className="phone-deduction-row-label-btn" aria-pressed={struck}
                      aria-label={reason ? `${cardNames[id]}, ${shownBy ? `shown to you by ${shownBy}` : reason}` : undefined}
                      onPointerDown={(event) => {
                        if (auto || event.button !== 0) return;
                        held.current = false;
                        cancelPress();
                        press.current = { x: event.clientX, y: event.clientY, timer: window.setTimeout(() => {
                          press.current = null;
                          held.current = true;
                          const { eliminated, final } = rowState(key, id, group);
                          const edit = holdRow(key, eliminated, final);
                          record(edit);
                          applyRow(edit);
                        }, 450) };
                      }}
                      onPointerMove={(event) => {
                        const start = press.current;
                        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) cancelPress();
                      }}
                      onPointerUp={cancelPress} onPointerLeave={cancelPress} onPointerCancel={cancelPress}
                      onContextMenu={(event) => event.preventDefault()}
                      onClick={() => {
                        if (held.current) { held.current = false; return; }
                        if (auto) return;
                        const { eliminated, final } = rowState(key, id, group);
                        const edit = tapRow(key, eliminated, final);
                        record(edit);
                        applyRow(edit);
                      }}><Thumb id={id} /><span className="pad-name">{cardNames[id]}</span>{auto && !shownBy && (() => {
                        const stamp = auto.map((source) => stamps[source]).find(Boolean);
                        return stamp ? <span className="pad-stamp" aria-hidden="true">{stamp}</span> : null;
                      })()}{shownBy && <span className="table-row-shown-mark" title={`Shown to you by ${shownBy}`}>
                        <Icon name="observe" size={11} /><small>{shownBy}</small></span>}</button>
                    <span className="phone-deduction-cells">
                      {seats.map(({ id: seatId, name }) => <Cell key={seatId} value={marks[key]?.[seatId] ?? ""} tool={tool}
                        label={`${cardNames[id]}, ${name}`} onMark={(quadrant) => markCell(key, seatId, quadrant)} />)}
                    </span>
                  </div>;
                })}
              </Fragment>)}
            </div>
          </section>)}
        </div>
      </div>
    </div>
  );
}
