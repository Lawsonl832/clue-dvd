import { useEffect, useRef, type CSSProperties } from "react";
import type { PublicTable } from "./api";
import { Medallion } from "./Card";
import { cardNames, pawnColors } from "./data";
import { cardHaptic } from "./haptics";

type Step = PublicTable["disproofSteps"][number];

/** The detective's whole face in a ring: cropped from the printed card, so the head and shoulders sit centred rather than zoomed in (owner item 93). */
function Face({ id }: { id: string }) {
  // Item 154: the same hand-tuned medallion art as everywhere else (medallion audit, item 147).
  return <span className="dr-face dr-face-medallion"><Medallion id={id} size={48} /></span>;
}

/** Who the step is about, from this phone's point of view. */
function who(table: PublicTable, viewerId: string, playerId: string) {
  if (playerId === viewerId) return "You";
  return table.players.find(({ id }) => id === playerId)?.name ?? "A detective";
}

function stepLine(table: PublicTable, viewerId: string, step: Step) {
  const name = who(table, viewerId, step.playerId);
  return `${name} ${step.canDisprove ? "can disprove" : "cannot disprove"}`;
}

/** The seats still to answer, in order round the table from the suggester. Outcomes are never guessed: only names. */
function pending(table: PublicTable, steps: Step[]) {
  const suggestion = table.suggestion;
  if (!suggestion || suggestion.status !== "awaiting-disproof" || steps.some(({ canDisprove }) => canDisprove)) return [];
  const order = table.turnOrder ?? table.players.map(({ id }) => id);
  const at = order.indexOf(suggestion.playerId);
  const after = [...order.slice(at + 1), ...order.slice(0, at)];
  const asked = new Set(steps.map(({ playerId }) => playerId));
  return after.filter((id) => !asked.has(id) && table.players.some((seat) => seat.id === id));
}

/** A light tap on each new public step, so the round is felt as well as seen. */
function useStepHaptic(step: Step | null | undefined) {
  const last = useRef<string | null>(null);
  useEffect(() => {
    if (!step) return;
    const key = `${step.suggestionId}:${step.index}`;
    if (last.current === key) return;
    const first = last.current === null;
    last.current = key;
    if (!first) cardHaptic(step.canDisprove ? "selection" : "light");
  }, [step]);
}

/**
 * The disproof going round the table in public (owner item 54): each detective in turn, a beat each, "cannot disprove"
 * until the one who can. Every phone shows it; which card is shown stays private.
 */
export function DisproofRound({ table, viewerId }: { table: PublicTable; viewerId: string }) {
  const steps = table.disproofSteps ?? [];
  const current = table.currentDisproofStep;
  useStepHaptic(current);
  if (!table.suggestion || !steps.length) return null;
  const waiting = pending(table, steps);
  const latest = steps.at(-1)!;
  return (
    <div className="dr" aria-label="Who can disprove">
      <p className="dr-caption" role="status" aria-live="polite" key={`${latest.suggestionId}:${latest.index}`}>
        <span className={latest.canDisprove ? "dr-yes" : "dr-no"}>{stepLine(table, viewerId, latest)}</span>
        {current && !latest.canDisprove && <i className="ui-dots" aria-hidden="true"><b /><b /><b /></i>}
      </p>
      <ol className="dr-seats">
        {steps.map((step) => {
          const seat = table.players.find(({ id }) => id === step.playerId);
          return <li key={step.index} className={`dr-seat ${step.canDisprove ? "dr-seat-yes" : "dr-seat-no"}${step === latest ? " dr-seat-now" : ""}`}
            style={{ "--who": seat ? pawnColors[seat.suspectId] : "#f2c230" } as CSSProperties}
            aria-label={stepLine(table, viewerId, step)}>
            <span className="dr-medal">{seat && <Face id={seat.suspectId} />}<b aria-hidden="true">{step.canDisprove ? "✓" : "✕"}</b></span>
            <small>{who(table, viewerId, step.playerId)}</small>
            <em>{step.canDisprove ? "Can disprove" : "Cannot"}</em>
          </li>;
        })}
        {waiting.map((id) => {
          const seat = table.players.find((entry) => entry.id === id)!;
          return <li key={id} className="dr-seat dr-seat-wait" style={{ "--who": pawnColors[seat.suspectId] } as CSSProperties}
            aria-label={`${who(table, viewerId, id)} has not answered yet`}>
            <span className="dr-medal"><Face id={seat.suspectId} /></span>
            <small>{who(table, viewerId, id)}</small>
            <em>{cardNames[seat.suspectId]}</em>
          </li>;
        })}
      </ol>
    </div>
  );
}

/** On the Cluepad and Notes tabs: one line that keeps the round in view while you write. */
export function DisproofTicker({ table, viewerId }: { table: PublicTable; viewerId: string }) {
  const step = table.currentDisproofStep;
  if (!step || !table.suggestion) return null;
  const seat = table.players.find(({ id }) => id === step.playerId);
  const suggester = who(table, viewerId, table.suggestion.playerId);
  return (
    <div className={`dr-ticker ${step.canDisprove ? "dr-yes" : "dr-no"}`} role="status" aria-live="polite" key={`${step.suggestionId}:${step.index}`}
      style={{ "--who": seat ? pawnColors[seat.suspectId] : "#f2c230" } as CSSProperties}>
      {seat && <Medallion id={seat.suspectId} size={30} />}
      <span><small>{suggester === "You" ? "Your suggestion" : `${suggester}’s suggestion`}</small>{stepLine(table, viewerId, step)}</span>
    </div>
  );
}
