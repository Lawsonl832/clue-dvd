import { useEffect, useLayoutEffect, useRef, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from "react";
import { CardImg } from "./card-art";
import { Card } from "./Card";
import { cardNames, pawnColors } from "./data";
import type { PublicTable } from "./api";

export function returnToPhoneJoin() {
  const url = new URL(window.location.href);
  if (url.searchParams.has("code")) {
    url.searchParams.delete("code");
    window.history.replaceState(window.history.state, "", url);
  }
  window.location.replace("#/phone");
}

/** Hero still behind the top of the phone: only on arrival, waiting and ending moments (THEME.md §7.7). */
export type PhoneStill = "join" | "lobby" | "connect" | "end";

export function PhoneFrame({ children, title = "Detective Notebook", subtitle, suspectId, headerAction, still, yourTurn }: {
  children: ReactNode; title?: string; subtitle?: string; suspectId?: string; headerAction?: ReactNode; still?: PhoneStill;
  /** It is this player's turn: a small gold beacon pulses in the header on every tab (owner item 95). */
  yourTurn?: boolean;
}) {
  useLayoutEffect(() => {
    const classes = [document.body.classList, document.documentElement.classList];
    classes.forEach((element) => element.add("phone-mode"));
    return () => classes.forEach((element) => element.remove("phone-mode"));
  }, []);
  // Publish the fixed header's height so sticky bars below it (tabs, Cluepad bar, disproof ticker) stack under it.
  const shell = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const header = shell.current?.querySelector<HTMLElement>(".phone-header");
    if (!header) return;
    const root = document.documentElement;
    const measure = () => root.style.setProperty("--phone-header-h", `${Math.ceil(header.offsetHeight)}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    // Folding/unfolding a Duo or rotating can change the header without a resize callback reaching us: re-measure
    // on every viewport change and once the fonts land (owner item 109).
    const later = () => requestAnimationFrame(measure);
    window.addEventListener("resize", later);
    window.addEventListener("orientationchange", later);
    window.visualViewport?.addEventListener("resize", later);
    document.addEventListener("visibilitychange", later);
    void document.fonts?.ready.then(later);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", later);
      window.removeEventListener("orientationchange", later);
      window.visualViewport?.removeEventListener("resize", later);
      document.removeEventListener("visibilitychange", later);
      root.style.removeProperty("--phone-header-h");
    };
  }, []);
  const accent = suspectId ? pawnColors[suspectId] : undefined;
  const accentStyle = accent ? {
    "--phone-accent": accent,
    "--phone-accent-rgb": [1, 3, 5].map((index) => parseInt(accent.slice(index, index + 2), 16)).join(", "),
  } as CSSProperties : undefined;
  return (
    <div ref={shell} className="phone-shell phone-shell-player table-phone" style={accentStyle}>
      <div className="phone-top-deco" aria-hidden="true">
        <span className="phone-top-deco-line" /><span className="phone-top-deco-diamond" /><span className="phone-top-deco-line" />
      </div>
      {still && <div className={`phone-still phone-still-${still}`} aria-hidden="true" />}
      <div className="lux-frame phone-fans" aria-hidden="true"><span className="lux-fan tl" /><span className="lux-fan tr" /><span className="lux-fan bl" /><span className="lux-fan br" /></div>
      <div className="phone-top-flare" aria-hidden="true" />
      <div className="table-phone-inner">
        <header className="phone-header" data-has-action={headerAction ? "" : undefined}>
          <h1>{title}</h1>
          {yourTurn && <span className="phone-turn-beacon" role="status" aria-label="It is your turn" title="Your turn"><i aria-hidden="true" /><b>Your turn</b></span>}
          {subtitle && <div className="phone-subtitle">{subtitle}</div>}
          {headerAction}
        </header>
        {children}
      </div>
    </div>
  );
}

export function ArtCard({ id, onClick, selected, disabled }: {
  id: string; onClick?: (event: MouseEvent<HTMLButtonElement>) => void; selected?: boolean; disabled?: boolean;
}) {
  // The card face already carries its printed name, so it is shown whole with no label underneath (owner item 32).
  const name = cardNames[id] ?? id;
  const contents = <Card id={id} size="fill" sizes="(min-width: 700px) 200px, 30vw" label="" />;
  return onClick ? (
    <button type="button" className="table-art-card" onClick={onClick} aria-pressed={selected} disabled={disabled} aria-label={name}>
      {contents}
    </button>
  ) : <div className="table-art-card" role="img" aria-label={name}>{contents}</div>;
}

export function PublicSuggestion({ table, choosing = false }: { table: PublicTable; choosing?: boolean }) {
  const suggestion = table.suggestion;
  if (!suggestion) return null;
  const playerName = (id: string | null) => table.players.find((player) => player.id === id)?.name ?? "A detective";
  return (
    <section className="phone-stack" aria-label="Latest suggestion">
      <h3 className="phone-section-title">{playerName(suggestion.playerId)}’s suggestion</h3>
      <p>{Object.values(suggestion.cards).map((id) => cardNames[id ?? ""]).join(" · ")}</p>
      {suggestion.passedPlayerIds.length > 0 && <p className="phone-subtitle">Passed: {suggestion.passedPlayerIds.map(playerName).join(", ")}</p>}
      {!choosing && <p className="table-status" role="status">
        {suggestion.status === "awaiting-disproof" && `Waiting for ${playerName(suggestion.responderId)} to show a card.`}
        {suggestion.status === "disproved" && `${playerName(suggestion.responderId)} showed a card privately.`}
        {suggestion.status === "disproved" && <span className="table-facedown" key={suggestion.id} aria-hidden="true" />}
        {suggestion.status === "undisproved" && "No detective could disprove the suggestion."}
      </p>}
    </section>
  );
}

export function CaseLog({ table }: { table: PublicTable }) {
  const playerName = (id: string | null | undefined) =>
    table.players.find((player) => player.id === id)?.name ?? "A detective";
  const items: { id: string; turn: number; heading: string; body: string; sub?: string }[] = [];
  for (const item of table.announcements ?? []) {
    const heading = item.type === "unlock_rooms"
      ? "Rooms Unlocked"
      : item.type === "dramatic_event"
        ? "Manor Development"
        : "Inspector Brown";
    items.push({ id: `ann-${item.id}`, turn: item.turn, heading: `Turn ${item.turn} · ${heading}`, body: item.message });
  }
  for (const clue of table.butlerHistory ?? (table.lastButlerClue ? [table.lastButlerClue] : [])) {
    items.push({ id: `butler-${clue.turn}`, turn: clue.turn, heading: `Turn ${clue.turn} · Ashe’s Testimony`, body: clue.text });
  }
  for (const notice of table.turnInHistory ?? (table.lastTurnIn ? [table.lastTurnIn] : [])) {
    items.push({ id: `turnin-${notice.id}`, turn: notice.turn, heading: `Turn ${notice.turn} · Inspector Brown`, body: notice.message });
  }
  for (const acc of table.accusationHistory ?? []) {
    items.push({
      id: `acc-${acc.turn}-${acc.playerId}`,
      turn: acc.turn,
      heading: `Turn ${acc.turn} · ${playerName(acc.playerId)}`,
      body: acc.correct
        ? "Solved the case."
        : `Accusation incorrect${acc.correctCount !== undefined ? ` (${acc.correctCount} of 4 correct)` : ""}.`,
    });
  }
  for (const entry of (table.suggestionHistory ?? []).filter(({ id }) => id !== table.suggestion?.id)) {
    items.push({
      id: `sug-${entry.id}`,
      turn: entry.turn ?? 0,
      heading: `Turn ${entry.turn ?? "?"} · ${playerName(entry.playerId)}`,
      body: Object.values(entry.cards).map((id) => cardNames[id ?? ""]).join(" · "),
      sub: entry.status === "disproved" ? "Disproved privately" : "Undisproved",
    });
  }
  if (!items.length) return null;
  items.sort((a, b) => b.turn - a.turn);
  return (
    <details className="phone-card table-case-log">
      <summary className="phone-section-title">Case Log ({items.length})</summary>
      <ol>
        {items.map((entry) => <li key={entry.id}>
          <strong>{entry.heading}</strong>
          <p>{entry.body}</p>
          {entry.sub && <small>{entry.sub}</small>}
        </li>)}
      </ol>
    </details>
  );
}

/**
 * Item 157 (owner): the accusation's "glide to Seal & accuse", everywhere. The FIRST time a choice becomes complete, if
 * its submit button is off screen (or under the hand dock), smoothly bring it to the middle of the screen. Only once per
 * screen, so going back to change a pick never fights the player.
 */
export function useGlideToSubmitOnce(ready: boolean, target: RefObject<HTMLElement | null>) {
  const done = useRef(false);
  useEffect(() => {
    if (!ready || done.current) return;
    done.current = true;
    const timer = window.setTimeout(() => {
      const element = target.current;
      if (!element) return;
      const box = element.getBoundingClientRect();
      const height = window.visualViewport?.height ?? window.innerHeight;
      const dock = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--dock-space")) || 0;
      if (box.top >= 60 && box.bottom <= height - dock) return;
      const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      element.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [ready, target]);
}
