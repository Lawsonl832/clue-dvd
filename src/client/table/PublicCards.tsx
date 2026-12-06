import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Clock, Gem, MapPin, User } from "lucide-react";
import type { PublicCardEvent, PublicTable } from "./api";
import { Card } from "./Card";
import { cardNames, pawnColors } from "./data";

export type CardThemeKind = "suspect" | "item" | "location" | "time";

export function cardTheme(cardId: string): {
  kind: CardThemeKind;
  accent: string;
  label: string;
} {
  if (cardId.startsWith("S")) {
    return {
      kind: "suspect",
      accent: pawnColors[cardId] ?? "#f2c230",
      label: "Suspect",
    };
  }
  if (cardId.startsWith("I")) {
    return { kind: "item", accent: "#e0b94f", label: "Item" };
  }
  if (cardId.startsWith("L") || cardId === "SPECIAL01") {
    return { kind: "location", accent: "#56b888", label: "Location" };
  }
  return { kind: "time", accent: "#74b3ee", label: "Time" };
}

export function CardCategoryIcon({ kind, size = 11 }: { kind: CardThemeKind; size?: number }) {
  switch (kind) {
    case "suspect": return <User size={size} />;
    case "item": return <Gem size={size} />;
    case "location": return <MapPin size={size} />;
    case "time": return <Clock size={size} />;
  }
}

export function eventsOf(table: PublicTable): PublicCardEvent[] {
  if (table.publicCardEvents) return table.publicCardEvents;
  return table.evidence.length
    ? [{ id: "evidence", turn: 0, type: "legacy-evidence", cards: table.evidence.map((cardId) => ({ cardId, playerId: null })) }]
    : [];
}

function caption(event: PublicCardEvent, table: PublicTable) {
  const names = [...new Set(event.cards.map(({ playerId }) => table.players.find(({ id }) => id === playerId)?.name).filter(Boolean))];
  if (event.type === "deal-leftovers") return "Left over from the deal";
  if (event.type === "surrender") return `Surrendered by ${names.join(", ") || "a detective"}`;
  if (event.type === "long-game-turn-in") return "Turned in for Inspector Brown";
  if (event.type === "passage-drop") return `Dropped in the secret passage by ${names.join(", ") || "a detective"}`;
  return "In the Evidence Room";
}

/**
 * Full-art physical Clue card rendered at true ~2.5:3.5 playing-card proportions (Item 31 & 32):
 * displays the complete card artwork including its printed title with NO duplicate caption below,
 * framed with suspect/category theme accents, depth, corner category icon, and optional arrival shimmer (Item 30).
 */
export function PlayingCardFrame({
  cardId,
  owner,
  sizes = "160px",
  shimmer = false,
  compact = false,
  className = "",
  style,
}: {
  cardId: string;
  owner?: string;
  sizes?: string;
  shimmer?: boolean;
  compact?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const theme = cardTheme(cardId);
  const name = cardNames[cardId] ?? cardId;
  return (
    <figure
      className={`host-playing-card host-card-kind-${theme.kind}${shimmer ? " host-card-shimmer" : ""}${compact ? " host-playing-card-compact" : ""}${className ? ` ${className}` : ""}`}
      style={{ "--card-accent": theme.accent, ...style } as CSSProperties}
      aria-label={owner ? `${name}, from ${owner}` : name}
    >
      <div className="host-playing-card-frame">
        <div className="host-playing-card-inner-art">
          <Card id={cardId} size="fill" sizes={sizes} label="" />
        </div>
        <span className="host-card-corner-badge" aria-hidden="true" title={theme.label}>
          <CardCategoryIcon kind={theme.kind} size={compact ? 9 : 11} />
        </span>
        {shimmer && (
          <span className="host-card-sheen-clip" aria-hidden="true">
            <span className="host-card-sheen" />
          </span>
        )}
      </div>
      {owner && <small className="host-playing-card-owner">{owner}</small>}
    </figure>
  );
}

function FlippingPublicCard({
  cardId,
  owner,
  style,
  sizes = "220px",
}: {
  cardId: string;
  owner?: string;
  style?: CSSProperties;
  sizes?: string;
}) {
  const theme = cardTheme(cardId);
  const name = cardNames[cardId] ?? cardId;
  return (
    <figure
      className={`table-public-card host-reveal-card host-card-kind-${theme.kind}`}
      style={{ "--card-accent": theme.accent, ...style } as CSSProperties}
      aria-label={owner ? `${name}, from ${owner}` : name}
    >
      <div className="table-public-card-inner host-reveal-card-inner">
        <div className="table-public-face host-reveal-front">
          <div className="host-playing-card-inner-art">
            <Card id={cardId} size="fill" sizes={sizes} label="" />
          </div>
          <span className="host-card-corner-badge" aria-hidden="true">
            <CardCategoryIcon kind={theme.kind} size={12} />
          </span>
        </div>
        <div className="table-public-face table-public-back">
          <Card id="back" state="back" size="fill" sizes={sizes} label="" />
        </div>
      </div>
      {owner && <small className="host-playing-card-owner">{owner}</small>}
    </figure>
  );
}

function computeEvidenceLayout(count: number, availW: number, availH: number) {
  const ratio = 640 / 942;
  const maxRows = count <= 3 ? 1 : count <= 10 ? 2 : count <= 24 ? 3 : 4;
  const safeW = Math.max(120, availW);
  const safeH = Math.max(48, availH);
  let best = {
    cols: Math.max(1, count),
    cardW: Math.max(28, Math.min(Math.floor(safeH * ratio), Math.floor(safeW / Math.max(1, count)))),
    gap: 8,
  };
  let bestArea = 0;
  for (let rows = 1; rows <= maxRows; rows += 1) {
    const cols = Math.ceil(count / rows);
    const gap = cols > 9 ? 6 : cols > 5 ? 8 : 12;
    const maxW = Math.floor((safeW - gap * Math.max(0, cols - 1)) / cols);
    const maxH = Math.floor((safeH - gap * Math.max(0, rows - 1)) / rows);
    if (maxW < 24 || maxH < 36) continue;
    const cardW = Math.min(maxW, Math.floor(maxH * ratio));
    const cardH = Math.min(maxH, Math.floor(cardW / ratio));
    const area = cardW * cardH;
    if (area > bestArea) {
      bestArea = area;
      best = { cols, cardW, gap };
    }
  }
  return best;
}

/**
 * Dynamic Evidence Room card band inside the wide command sidebar that ALWAYS displays EVERY face-up card
 * (1–38) at maximum true ~2.5:3.5 card proportions with full uncropped Card Bank art, category themes,
 * arrival shimmer, and zero vertical clipping (Items 19, 30, 31, 32, 38).
 */
export function PublicEvidence({ table, pending }: { table: PublicTable; pending: PublicCardEvent[] }) {
  const events = eventsOf(table).filter((event) => !pending.some(({ id }) => event.id === id));
  const cards = events.flatMap((event) =>
    event.cards.map((entry, idx) => ({
      key: `${event.id}-${entry.cardId}-${idx}`,
      cardId: entry.cardId,
      owner: (event.type === "long-game-turn-in" || event.type === "surrender" || event.type === "passage-drop")
        ? table.players.find(({ id }) => id === entry.playerId)?.name
        : undefined,
    }))
  );
  const seenKeys = useRef<Set<string> | null>(null);
  const [freshKeys, setFreshKeys] = useState<Set<string>>(new Set());
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<{ w: number; h: number }>({ w: 0, h: 0 });

  useEffect(() => {
    const el = gridRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cards.length]);

  useEffect(() => {
    const keys = cards.map((c) => c.key);
    if (seenKeys.current === null) {
      seenKeys.current = new Set(keys);
      return;
    }
    const newlyAdded = keys.filter((k) => !seenKeys.current!.has(k));
    if (!newlyAdded.length) return;
    newlyAdded.forEach((k) => seenKeys.current!.add(k));
    setFreshKeys((prev) => new Set([...prev, ...newlyAdded]));
    const timer = window.setTimeout(() => {
      setFreshKeys((prev) => {
        const next = new Set(prev);
        newlyAdded.forEach((k) => next.delete(k));
        return next;
      });
    }, 1800);
    return () => window.clearTimeout(timer);
  }, [cards.map((c) => c.key).join("|")]);

  if (!cards.length) {
    return (
      <section
        className="host-panel host-evidence-band host-evidence-band-empty"
        aria-label="Public evidence"
        data-testid="public-evidence-strip"
      >
        <div className="table-public-heading">
          <h2 className="host-eyebrow">Evidence Room · Face Up</h2>
          <span className="table-public-count">0 cards</span>
        </div>
        <p className="host-evidence-empty-hint">Face-up cards revealed to the table will appear here.</p>
      </section>
    );
  }

  const fallbackCols = cards.length <= 4
    ? cards.length
    : cards.length <= 8
      ? Math.ceil(cards.length / 2)
      : cards.length <= 18
        ? Math.ceil(cards.length / 3)
        : Math.ceil(cards.length / 4);
  const fit = box.w > 40 && box.h > 40
    ? computeEvidenceLayout(cards.length, box.w - 14, box.h - 18)
    : null;
  const cols = fit ? fit.cols : fallbackCols;
  const cardW = fit ? fit.cardW : undefined;
  const gap = fit ? fit.gap : undefined;
  const densityClass = cards.length <= 4
    ? "host-evidence-hero"
    : cards.length <= 8
      ? "host-evidence-medium"
      : "host-evidence-dense";
  const gridStyle: CSSProperties = {
    "--evidence-cols": cols,
    ...(cardW ? { "--evidence-card-w": `${cardW}px` } : {}),
    ...(gap ? { "--evidence-gap": `${gap}px` } : {}),
  } as CSSProperties;

  return (
    <section
      className={`host-panel host-evidence-band ${densityClass}`}
      aria-label="Public evidence"
      data-testid="public-evidence-strip"
    >
      <div className="table-public-heading">
        <h2 className="host-eyebrow">Evidence Room · Face Up</h2>
        <span className="table-public-count">{cards.length} {cards.length === 1 ? "card" : "cards"}</span>
      </div>
      <div
        ref={gridRef}
        className="host-evidence-band-grid"
        style={gridStyle}
      >
        {cards.map(({ key, cardId }) => (
          <PlayingCardFrame
            key={key}
            cardId={cardId}
            sizes={cardW ? `${Math.max(120, Math.round(cardW * 2))}px` : (cards.length <= 4 ? "240px" : "160px")}
            shimmer={freshKeys.has(key)}
            compact={(cardW !== undefined && cardW < 78) || cards.length > 8}
          />
        ))}
      </div>
    </section>
  );
}

export function usePublicReveals(table: PublicTable | undefined) {
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<PublicCardEvent[]>([]);
  const events = useMemo(() => table ? eventsOf(table) : [], [table?.publicCardEvents, table?.evidence]);

  // Update the evidence preview and animation together before paint.
  useLayoutEffect(() => {
    if (!table) return;
    const first = seen.current === null;
    const known = seen.current ??= new Set();
    const fresh = events.filter(({ id }) => !known.has(id));
    fresh.forEach(({ id }) => known.add(id));
    if (!first && fresh.length) setQueue((current) => [...current, ...fresh]);
  }, [events, table]);

  const dismiss = useCallback((id: string) => setQueue((current) => current.filter((event) => event.id !== id)), []);
  return { queue, dismiss };
}

/** A new public reveal plays once over the board, after movement is complete. */
export function PublicReveal({ table, showing, blocked, dismiss }: {
  table: PublicTable;
  showing?: PublicCardEvent;
  blocked: boolean;
  dismiss: (id: string) => void;
}) {
  useEffect(() => {
    if (!showing || blocked) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => dismiss(showing.id), reduced ? 3500 : 5200);
    return () => window.clearTimeout(timer);
  }, [showing, blocked, dismiss]);

  if (!showing || blocked) return null;
  const owner = (playerId: string | null) => table.players.find(({ id }) => id === playerId)?.name;
  return (
    <div key={showing.id} className="table-public-reveal" onClick={() => dismiss(showing.id)}
      role="status" aria-live="polite" data-testid="public-reveal">
      <p className="table-cutscene-eyebrow">Now face up for everyone</p>
      <strong className="table-public-reveal-title">{caption(showing, table)}</strong>
      <div className="table-cutscene-divider" aria-hidden="true"><i /><b /><i /></div>
      <div className="table-public-reveal-row">
        {showing.cards.map(({ cardId, playerId }, index) => (
          <FlippingPublicCard key={cardId} cardId={cardId} owner={owner(playerId)}
            style={{ "--i": index, "--n": showing.cards.length } as CSSProperties} />
        ))}
      </div>
    </div>
  );
}

/** Inspector Brown's turn-in call, in the existing wording, while players choose on their phones. */
export function TurnInCall({ table }: { table: PublicTable }) {
  const call = table.turnIn;
  if (!call || table.status !== "active") return null;
  return (
    <section className="phone-card phone-stack table-inspector-call" aria-label="Inspector Brown">
      <div className="table-inspector-head">
        <img src="/images/ui/Inspector Brown.png" alt="" />
        <h2 className="phone-section-title">Inspector Brown</h2>
      </div>
      <p>{call.message}</p>
      <p className="table-status" role="status">
        Detectives are choosing a card on their phones.
      </p>
    </section>
  );
}
