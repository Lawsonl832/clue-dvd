import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { MoveEvent } from "../../table/model";
import type { PlayerView, PublicTable } from "./api";
import { Card } from "./Card";
import { cardNames, pawnColors } from "./data";
import { Icon } from "./icons";
import { eventsOf } from "./PublicCards";
import { Sheet } from "./Sheet";
import {
  buildTimeline, emptyMemory, filterTimeline, groupByTurn, loadMemory, remember, saveMemory,
  type TimelineEvent, type TimelineFilter, type TimelineMemory,
} from "./case-file-model";

/** Builds the Case File from the snapshot and keeps this phone's memory of moves, note reads and Ashe's draws. */
export function useTimeline(code: string, table: PublicTable | undefined, me: PlayerView | undefined, move: MoveEvent | null) {
  const playerId = me?.playerId;
  const [memory, setMemory] = useState<TimelineMemory>(emptyMemory);
  const loadedFor = useRef<string | null>(null);
  const previous = useRef<PublicTable | null>(null);

  useLayoutEffect(() => {
    if (!playerId || loadedFor.current === playerId) return;
    loadedFor.current = playerId;
    setMemory(loadMemory(code, playerId));
  }, [code, playerId]);

  useEffect(() => {
    if (!table || !me || loadedFor.current !== me.playerId) return;
    const seen = move ? { turn: move.turn, suspectId: move.suspectId, playerId: move.playerId, from: move.fromRoomId, to: move.toRoomId, via: move.via } : null;
    setMemory((current) => {
      const next = remember(current, table, me, previous.current, seen);
      if (next !== current) saveMemory(code, me.playerId, next);
      return next;
    });
    previous.current = table;
  }, [code, table, me, move]);

  return useMemo(() => (table && me ? buildTimeline(table, me, memory) : []), [table, me, memory]);
}

/** Unread count for the tab badge: events that arrived since the Case File was last open, remembered per seat. */
export function useUnread(code: string, playerId: string | undefined, events: TimelineEvent[], viewing: boolean) {
  const key = playerId ? `clue-table-timeline-read:${code}:${playerId}` : null;
  const [read, setRead] = useState<Set<string> | null>(null);
  useEffect(() => {
    if (!key) return;
    try {
      const saved = localStorage.getItem(key);
      // A first visit counts what is already on the table as read, so a reload never floods the badge.
      setRead(new Set(saved ? JSON.parse(saved) as string[] : events.map(({ key: id }) => id)));
    } catch { setRead(new Set(events.map(({ key: id }) => id))); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useEffect(() => {
    if (!viewing || !read || !key) return;
    if (events.every(({ key: id }) => read.has(id))) return;
    const next = new Set([...read, ...events.map(({ key: id }) => id)]);
    setRead(next);
    try { localStorage.setItem(key, JSON.stringify([...next].slice(-600))); } catch { /* Badge resets next visit. */ }
  }, [viewing, events, read, key]);
  return read ? events.filter(({ key: id, group }) => group !== "moves" && !read.has(id)).length : 0;
}

type CaseView = TimelineFilter | "evidence";
const filters: { id: CaseView; label: string }[] = [
  { id: "all", label: "All" }, { id: "suggestions", label: "Suggestions" }, { id: "clues", label: "Clues" },
  { id: "evidence", label: "Evidence" },
];

/** Item 146 (owner): every face-up Evidence Room card on one screen, grouped Who / Where / When / What. */
const evidenceOrder = ["S", "L", "T", "I"];
function evidenceCards(table: PublicTable | undefined) {
  if (!table) return [];
  const seen = new Set<string>();
  const cards: { cardId: string; owner?: string }[] = [];
  for (const event of eventsOf(table)) for (const { cardId, playerId } of event.cards) {
    if (seen.has(cardId)) continue;
    seen.add(cardId);
    const handed = event.type === "long-game-turn-in" || event.type === "surrender" || event.type === "passage-drop";
    cards.push({ cardId, owner: handed ? table.players.find(({ id }) => id === playerId)?.name : undefined });
  }
  return cards.sort((a, b) => evidenceOrder.indexOf(a.cardId[0]) - evidenceOrder.indexOf(b.cardId[0]) || a.cardId.localeCompare(b.cardId));
}

function EventRow({ event, fresh, onCard, col, above }: { event: TimelineEvent; fresh: boolean; onCard: (cardId: string) => void; col: number; above: boolean }) {
  const color = event.suspectId ? pawnColors[event.suspectId] : undefined;
  // Owner item 108: entries alternate above and below one axis line, each drawn to its marker on the line.
  const style = { ...(color ? { "--who": color } : {}), "--col": col } as CSSProperties;
  return (
    <li className={`tl-event ${above ? "tlh-above" : "tlh-below"} tl-${event.icon}${event.private ? " tl-private" : ""}${fresh ? " ui-enter" : ""}${event.group === "moves" ? " tl-quiet" : ""}`}
      style={style}>
      <span className={`tl-icon${color ? " tl-icon-who" : ""}`}><Icon name={event.icon} size={17} /></span>
      <div className="tl-body">
        <p className="tl-line"><strong>{event.who}</strong> {event.title}</p>
        {event.private && <span className="tl-seal"><Icon name="lock" size={11} /> Only you</span>}
        {event.body && <p className="tl-text">{event.body}</p>}
        {(event.cards?.length || event.faceDown) && <div className="tl-cards">
          {event.cards?.map((id) => <button type="button" key={id} className="tl-card" aria-label={`${cardNames[id] ?? id}: view card`}
            onClick={() => onCard(id)}><Card id={id} size="fill" sizes="64px" label="" /></button>)}
          {Array.from({ length: event.faceDown ?? 0 }, (_, index) => <span key={index} className="tl-card tl-card-back" aria-label="A card shown face down">
            <Card id="back" state="back" size="fill" sizes="64px" label="" /></span>)}
        </div>}
      </div>
    </li>
  );
}

/** The Case File: the same entries as ever, laid out left to right, newest on the right. */
export function CaseFile({ events, currentTurn, table }: { events: TimelineEvent[]; currentTurn?: number; table?: PublicTable }) {
  const [view, setFilter] = useState<CaseView>("all");
  const filter: TimelineFilter = view === "evidence" ? "all" : view;
  const evidence = evidenceCards(table);
  const [zoom, setZoom] = useState<string | null>(null);
  const lastZoom = useRef<string | null>(null);
  if (zoom) lastZoom.current = zoom;
  const zoomed = zoom ?? lastZoom.current;
  const shown = filterTimeline(events, filter);
  const groups = groupByTurn(shown);
  const placed = placeOnAxis(groups);
  const known = useRef<Set<string> | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLOListElement>(null);
  // Stay on the newest events (the right end) until the reader swipes back to look at older ones.
  const pinned = useRef(true);
  const count = (id: CaseView) => id === "evidence" ? evidence.length : id === "all" ? events.filter(({ group }) => group !== "moves").length : filterTimeline(events, id).length;
  const toEnd = (smooth: boolean) => {
    const element = scroller.current;
    if (!element) return;
    const left = element.scrollWidth - element.clientWidth;
    if (smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches) element.scrollTo({ left, behavior: "smooth" });
    else element.scrollLeft = left;
  };
  // Opening or returning to the file (this component mounts with the tab) lands on the newest entry at the right.
  useLayoutEffect(() => { pinned.current = true; toEnd(false); }, [filter]);
  useEffect(() => {
    const element = track.current;
    if (!element) return;
    const keep = () => { if (pinned.current) toEnd(false); };
    const observer = new ResizeObserver(keep);
    observer.observe(element);
    if (scroller.current) observer.observe(scroller.current);
    window.addEventListener("resize", keep);
    return () => { observer.disconnect(); window.removeEventListener("resize", keep); };
  }, [groups.length === 0]);
  const last = shown.at(-1)?.key;
  useEffect(() => { if (known.current && pinned.current) toEnd(true); }, [last]);
  const firstRender = !known.current;
  const fresh = (key: string) => !firstRender && !known.current!.has(key);
  useEffect(() => { known.current = new Set(events.map(({ key }) => key)); });

  return (
    <section className="tl" aria-label="Case File">
      <header className="tl-hero">
        <span className="tl-hero-kicker">❖ Scotland Yard</span>
        <strong>Case File</strong>
        <span className="tl-hero-sub">Everything said and found at Tudor Mansion</span>
      </header>
      <div className="ui-segment tl-filters" role="radiogroup" aria-label="Show"
        style={{ "--count": filters.length, "--index": filters.findIndex(({ id }) => id === view) } as CSSProperties}>
        <span className="ui-segment-thumb" aria-hidden="true" />
        {filters.map(({ id, label }) => <button key={id} type="button" role="radio" aria-checked={view === id}
          className={view === id ? "active" : ""} onClick={() => setFilter(id)}>{label}<small>{count(id)}</small></button>)}
      </div>
      {view === "evidence" ? (evidence.length === 0 ? <div className="tl-empty">
        <Icon name="file" size={34} />
        <p>The Evidence Room is empty. Cards turned face up for everyone appear here.</p>
      </div> : <ul className="tl-evidence" aria-label="Evidence Room, face-up cards">
        {evidence.map(({ cardId, owner }) => <li key={cardId}>
          <button type="button" className="tl-evidence-card" onClick={() => setZoom(cardId)} aria-label={cardNames[cardId] ?? cardId}>
            <Card id={cardId} size="fill" sizes="(min-width: 700px) 160px, 30vw" label="" />
          </button>
          {owner && <small>From {owner}</small>}
        </li>)}
      </ul>) : groups.length === 0 ? <div className="tl-empty">
        <Icon name="file" size={34} />
        <p>{filter === "all" ? "The case file is empty. Moves, suggestions and clues are filed here as they happen."
          : filter === "suggestions" ? "No suggestions yet." : "No clues yet."}</p>
      </div> : <div className="tlh-scroll" ref={scroller} tabIndex={0} role="region" aria-label="Case File timeline, swipe sideways; newest on the right"
        onScroll={(event) => { const el = event.currentTarget; pinned.current = el.scrollWidth - el.scrollLeft - el.clientWidth < 90; }}>
        <ol className="tl-turns tlh-track" ref={track}>
        <li className="tlh-axis" aria-hidden="true" style={{ "--cols": placed.cols } as CSSProperties} />
        {groups.map(({ turn, events: list }, groupIndex) => (
          <li key={`${turn}-${list[0].key}`} className={`tl-turn${turn === currentTurn ? " tl-turn-now" : ""}`}>
            <h3 className="tl-turn-head" style={{ "--col": placed.heads[groupIndex] } as CSSProperties}><span>{turn ? `Turn ${turn}` : "Earlier"}</span>{turn === currentTurn && <em>Now</em>}</h3>
            <ol className="tl-events">{list.map((event) => <EventRow key={event.key} event={event} fresh={fresh(event.key)} onCard={setZoom}
              col={placed.events.get(event.key)!.col} above={placed.events.get(event.key)!.above} />)}</ol>
          </li>
        ))}
        </ol>
      </div>}
      <Sheet open={!!zoom} onClose={() => setZoom(null)} label={zoomed ? cardNames[zoomed] ?? "Card" : "Card"}>
        {zoomed && <figure className="tl-zoom"><Card id={zoomed} size="large" /></figure>}
      </Sheet>
    </section>
  );
}

/** Grid columns along the axis: each turn label takes one column, then its entries, alternating above and below the line. */
function placeOnAxis(groups: { events: TimelineEvent[] }[]) {
  const heads: number[] = [];
  const events = new Map<string, { col: number; above: boolean }>();
  let col = 1, index = 0;
  for (const group of groups) {
    heads.push(col++);
    for (const event of group.events) events.set(event.key, { col: col++, above: index++ % 2 === 0 });
  }
  return { heads, events, cols: col };
}
