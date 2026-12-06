import type { CSSProperties } from "react";
import {
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  DoorOpen,
  Eye,
  Footprints,
  Gavel,
  Lock,
  MapPin,
  MessageSquare,
  Search,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import type { MoveEvent } from "../../table/model";
import type { PublicCardEvent, PublicTable } from "./api";
import { Card, Medallion } from "./Card";
import { cardNames, pawnColors, pickerOrder } from "./data";
import { PlayingCardFrame, PublicEvidence } from "./PublicCards";
import {
  buildHostTimeline,
  formatLiveNarration,
  type ActionIconKind,
} from "./host-view-model";

function ActionIcon({ kind, size = 15 }: { kind: ActionIconKind; size?: number }) {
  switch (kind) {
    case "move": return <Footprints size={size} />;
    case "passage": return <DoorOpen size={size} />;
    case "action": return <Sparkles size={size} />;
    case "suggestion": return <MessageSquare size={size} />;
    case "disproved": return <ShieldCheck size={size} />;
    case "observation": return <Eye size={size} />;
    case "accusation": return <Gavel size={size} />;
    case "butler": return <Bell size={size} />;
    case "inspector": return <Search size={size} />;
    case "complete": return <CheckCircle2 size={size} />;
  }
}

function SuggestionStage({ table }: { table: PublicTable }) {
  const suggestion = table.suggestion;
  if (!suggestion) return null;
  const turn = table.turn;
  const relevant = suggestion.status === "awaiting-disproof" ||
    !turn ||
    suggestion.turn === turn.number ||
    (suggestion.turn === turn.number - 1 && turn.phase === "move");
  if (!relevant) return null;

  const suggester = table.players.find((p) => p.id === suggestion.playerId);
  const responder = table.players.find((p) => p.id === suggestion.responderId);
  const playerName = (id: string | null) => table.players.find((p) => p.id === id)?.name ?? "A detective";
  const accent = suggester ? (suggester.suspectId === "S01" ? "#f47785" : pawnColors[suggester.suspectId]) : "#f2c230";
  const orderedCards = pickerOrder.flatMap(({ field, label }) => {
    const id = suggestion.cards[field];
    return id ? [{ field, label, id }] : [];
  });
  const steps = (table.disproofSteps ?? []).filter((s) => s.suggestionId === suggestion.id);
  const activeStep = table.currentDisproofStep && table.currentDisproofStep.suggestionId === suggestion.id
    ? table.currentDisproofStep
    : null;

  return (
    <section
      key={suggestion.id}
      className={`host-panel host-suggestion-stage host-suggestion-${suggestion.status}`}
      style={{ "--suspect-color": accent } as CSSProperties}
      aria-label="Latest suggestion"
      data-testid="host-suggestion-stage"
    >
      <div className="host-suggestion-head">
        <div className="host-suggestion-who">
          {suggester && <Medallion id={suggester.suspectId} size={34} />}
          <div>
            <span className="host-eyebrow">{playerName(suggestion.playerId)}’s Suggestion</span>
          </div>
        </div>
        <span className={`host-status-pill host-status-pill-${activeStep?.canDisprove || (suggestion.status === "awaiting-disproof" && responder) ? "undisproved" : suggestion.status}`}>
          {activeStep
            ? (activeStep.canDisprove ? "Can Prove Wrong" : "Checking")
            : suggestion.status === "awaiting-disproof"
              ? (responder ? "Can Prove Wrong" : "Checking")
              : suggestion.status === "disproved"
                ? "Disproved"
                : "Unchallenged"}
        </span>
      </div>

      <div className="host-suggestion-cards">
        {orderedCards.map((card, index) => (
          <PlayingCardFrame
            key={`${suggestion.id}-${card.id}`}
            cardId={card.id}
            sizes="150px"
            className="host-suggestion-card"
            style={{ "--i": index } as CSSProperties}
          />
        ))}
      </div>

      {steps.length > 0 ? (
        <div className="host-disproof-step-pills" data-testid="host-disproof-steps">
          {steps.slice(-4).map((step) => {
            const seat = table.players.find((p) => p.id === step.playerId);
            const lit = activeStep?.index === step.index && activeStep.playerId === step.playerId;
            return (
              <span
                key={`${step.suggestionId}-${step.index}`}
                className={`host-disproof-step-pill${step.canDisprove ? " host-disproof-step-pill-match" : ""}${lit ? " host-disproof-step-pill-lit" : ""}`}
              >
                {seat && <Medallion id={seat.suspectId} size={18} />}
                <span>{playerName(step.playerId)}</span>
                {step.canDisprove ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
              </span>
            );
          })}
        </div>
      ) : suggestion.passedPlayerIds.length > 0 && (
        <div className="host-passed-row">
          <span className="host-passed-label">Passed</span>
          <div className="host-passed-chips">
            {suggestion.passedPlayerIds.slice(0, 4).map((id) => (
              <span key={id} className="host-passed-chip">{playerName(id)}</span>
            ))}
            {suggestion.passedPlayerIds.length > 4 && (
              <span className="host-passed-chip">+{suggestion.passedPlayerIds.length - 4}</span>
            )}
          </div>
        </div>
      )}

      <div className="host-disproof-bar" role="status" data-testid="host-suggestion-status">
        {activeStep ? (
          <>
            {activeStep.canDisprove
              ? <CheckCircle2 size={18} className="host-disproof-step-ok" />
              : <XCircle size={18} className="host-disproof-step-no" />}
            <p className={activeStep.canDisprove ? "host-undisproved-text" : undefined}>
              <strong>{playerName(activeStep.playerId)}</strong>{" "}
              {activeStep.canDisprove ? `can prove ${playerName(suggestion.playerId)} wrong.` : "cannot disprove."}
            </p>
          </>
        ) : suggestion.status === "awaiting-disproof" ? (
          responder ? (
            <>
              <CheckCircle2 size={18} className="host-disproof-step-ok" />
              <p className="host-undisproved-text">
                <strong>{responder.name}</strong> can prove {playerName(suggestion.playerId)} wrong.
              </p>
            </>
          ) : (
            <p>Checking detectives around the table…</p>
          )
        ) : null}
        {!activeStep && suggestion.status === "disproved" && (
          <>
            <span
              key={`flip-${suggestion.id}`}
              className="host-disproof-card host-disproof-card-flipped"
              aria-hidden="true"
              data-testid="host-disproof-flip"
            >
              <span className="host-disproof-card-inner">
                <span className="host-disproof-card-face host-disproof-card-mystery">?</span>
                <span className="host-disproof-card-face host-disproof-card-back">
                  <Card id="back" state="back" size="fill" sizes="48px" label="" />
                </span>
              </span>
            </span>
            <p>
              <strong>{responder?.name ?? "A detective"}</strong> showed a card privately.
            </p>
          </>
        )}
        {!activeStep && suggestion.status === "undisproved" && (
          <p className="host-undisproved-text">No detective could disprove the suggestion.</p>
        )}
      </div>
    </section>
  );
}

export function HostSidebar({
  table,
  latestMove,
  moves,
  orderedPlayers,
  pendingReveals,
  onOpenCaseLog,
  onOpenTurnIn,
}: {
  table: PublicTable;
  latestMove: MoveEvent | null;
  moves: MoveEvent[];
  orderedPlayers: PublicTable["players"];
  pendingReveals: PublicCardEvent[];
  onOpenCaseLog: () => void;
  onOpenTurnIn?: () => void;
}) {
  const nowPlaying = formatLiveNarration(table, latestMove);
  const lockedRooms = table.lockedRooms ?? [];
  const accusation = table.lastAccusation;
  const accuser = table.players.find(({ id }) => id === accusation?.playerId);
  const showAccusation = Boolean(
    accusation && !accusation.correct && table.turn &&
    (accusation.turn === table.turn.number || (accusation.turn + 1 === table.turn.number && table.turn.phase === "move"))
  );
  const timelineGroups = buildHostTimeline(table, moves, "all");
  const totalEvents = timelineGroups.reduce((sum, group) => sum + group.entries.length, 0);
  const latestEvent = timelineGroups[0]?.entries[0];
  const compactRoster = orderedPlayers.length >= 7;
  const threeColRoster = orderedPlayers.length <= 6;
  const hasEvidence = (table.publicCardEvents?.some((e) => e.cards.length > 0) ?? false) || table.evidence.length > 0;

  return (
    <aside className="table-host-sidebar host-sidebar-cinema">
      {nowPlaying && (
        <section
          className="host-panel host-now-playing host-now-playing-compact"
          style={{ "--suspect-color": nowPlaying.accent } as CSSProperties}
          aria-label="Now playing"
          data-testid="host-now-playing"
        >
          <div className="host-np-aura" aria-hidden="true" />
          <div className="host-np-top">
            <div className="host-np-medallion-wrap">
              <Medallion id={nowPlaying.suspectId} size={52} live />
              <span className="host-np-action-badge" aria-hidden="true">
                <ActionIcon kind={nowPlaying.icon} size={12} />
              </span>
            </div>

            <div className="host-np-meta">
              <div className="host-np-eyebrow-row">
                <span className="host-eyebrow">Turn {nowPlaying.turnNumber}</span>
                <span className="host-phase-chip">
                  <ActionIcon kind={nowPlaying.icon} size={11} />
                  {nowPlaying.phaseLabel}
                </span>
              </div>
              <div className="host-np-headline">
                <h2 className="host-np-suspect" style={{ color: nowPlaying.accent }}>
                  {nowPlaying.suspectName}
                </h2>
                <span className="host-room-tag">
                  <MapPin size={12} /> {nowPlaying.roomName}
                </span>
              </div>
              <div className="host-np-sub">
                <span>{nowPlaying.playerName}</span>
                <span className="host-dot-sep" aria-hidden="true">·</span>
                <span key={nowPlaying.narration} className="host-np-inline-status" role="status" data-testid="host-live-narration">
                  {nowPlaying.narration}
                </span>
              </div>
            </div>
          </div>

          {showAccusation && accusation && (
            <div className="host-np-verdict-pill" role="status">
              <Gavel size={14} />
              <span>
                {accuser?.name ?? "The detective"}’s accusation missed
                {accusation.correctCount !== undefined ? ` (${accusation.correctCount} of 4 correct)` : ""}
                {table.turn?.phase === "surrender" && accusation.correctCount !== undefined
                  ? ` · Surrender ${4 - accusation.correctCount} ${accusation.correctCount === 3 ? "card" : "cards"}`
                  : ""}
              </span>
            </div>
          )}
        </section>
      )}

      {table.turnIn && (
        <section
          className="host-panel host-turnin-strip"
          aria-label="Inspector Brown"
          data-testid="host-turnin-strip"
        >
          <div className="host-turnin-head">
            <img src="/images/ui/Inspector Brown.png" alt="" className="host-turnin-avatar" />
            <div className="host-turnin-titles">
              <span className="host-eyebrow">Inspector Brown</span>
              <span className="host-turnin-scope">
                {table.turnIn.roomId ? cardNames[table.turnIn.roomId] : table.turnIn.scope === "most-cards" ? "Most Cards" : "All Detectives"}
              </span>
            </div>
            {onOpenTurnIn && (
              <button type="button" className="host-inline-link" onClick={onOpenTurnIn}>
                Expand
              </button>
            )}
          </div>
          <p className="host-turnin-quote">{table.turnIn.message}</p>
          <p className="host-turnin-status" role="status">
            Detectives are choosing a card on their phones.
          </p>
        </section>
      )}

      <SuggestionStage table={table} />

      {lockedRooms.length > 0 && (
        <section className="host-panel host-locked-pill" aria-label="Locked rooms">
          <Lock size={14} />
          <span>
            <strong>Locked:</strong> {lockedRooms.map((id) => cardNames[id] ?? id).join(", ")}
          </span>
        </section>
      )}

      <section className="host-panel host-roster-panel" aria-label="Turn order">
        <div className="host-panel-head">
          <span className="host-eyebrow">Turn Order</span>
          <span className="host-count-badge">{orderedPlayers.length}</span>
        </div>
        <ul className={`host-roster-grid${threeColRoster ? " host-roster-grid-3" : ""}${compactRoster ? " host-roster-grid-compact" : ""}`}>
          {orderedPlayers.map((seat) => {
            const isTurn = seat.id === table.turn?.playerId;
            const activeStep = table.currentDisproofStep && table.currentDisproofStep.suggestionId === table.suggestion?.id
              ? table.currentDisproofStep
              : null;
            const seatStep = activeStep
              ? (table.disproofSteps ?? []).find((s) => s.suggestionId === activeStep.suggestionId && s.playerId === seat.id)
              : undefined;
            const isSpotlight = activeStep?.playerId === seat.id;
            const accent = seat.suspectId === "S01" ? "#f47785" : pawnColors[seat.suspectId];
            return (
              <li
                key={seat.id}
                className={`host-roster-chip${isTurn ? " host-roster-chip-active" : ""}${isSpotlight ? (activeStep?.canDisprove ? " host-roster-chip-can-disprove" : " host-roster-chip-checking") : ""}${seat.retired ? " host-roster-chip-retired" : ""}`}
                style={{ "--suspect-color": accent } as CSSProperties}
              >
                <Medallion id={seat.suspectId} size={compactRoster ? 26 : 30} live={isSpotlight} />
                <div className="host-roster-info">
                  <strong>{seat.name}</strong>
                  <small>{seat.retired ? "Out of play" : cardNames[table.positions[seat.suspectId]]}</small>
                </div>
                {seatStep ? (
                  seatStep.canDisprove
                    ? <CheckCircle2 size={14} className="host-disproof-step-ok" aria-label="Can disprove" />
                    : <XCircle size={14} className="host-disproof-step-no" aria-label="Cannot disprove" />
                ) : isTurn && <span className="host-roster-pulse" aria-label="Current turn" />}
              </li>
            );
          })}
        </ul>
      </section>

      {!table.suggestion && !table.turnIn && !hasEvidence && table.lastButlerClue && (
        <section className="host-panel host-butler-teaser" aria-label="Ashe’s latest testimony">
          <div className="host-panel-head">
            <span className="host-eyebrow"><Bell size={12} /> Ashe’s Testimony</span>
            <span className="host-count-badge">Turn {table.lastButlerClue.turn}</span>
          </div>
          <p className="host-butler-teaser-quote">“{table.lastButlerClue.text}”</p>
        </section>
      )}

      <PublicEvidence table={table} pending={pendingReveals} />

      <button
        type="button"
        className="host-panel host-caselog-trigger"
        onClick={onOpenCaseLog}
        data-testid="host-caselog-toggle"
      >
        <div className="host-caselog-trigger-left">
          <span className="host-caselog-icon"><BookOpen size={16} /></span>
          <div className="host-caselog-trigger-copy">
            <span className="host-eyebrow">
              Case Log <em className="host-count-inline">{totalEvents}</em>
            </span>
            <small>
              {latestEvent
                // A move's text already names who walked where ("Colonel Mustard Moved: Colonel Mustard walked…").
                ? (latestEvent.kind === "move" || latestEvent.kind === "passage" ? latestEvent.body : `${latestEvent.title}: ${latestEvent.body}`)
                : "Timeline updates as detectives investigate"}
            </small>
          </div>
        </div>
        <ChevronRight size={18} className="host-caselog-chevron" />
      </button>
    </aside>
  );
}
