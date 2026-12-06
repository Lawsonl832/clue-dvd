import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Card } from "./Card";
import { cardNames, pickerOrder } from "./data";
import type { PublicTable } from "./api";

/**
 * Item 151 (owner): when the case is solved, no screen gets ahead of the accuser. Everyone keeps playing while the
 * accuser's phone flips their four cards (AccusationReveal stamps at 4600 ms + 4 x 380 ms) and they read "Case Solved".
 * Then EVERY screen plays the same envelope: it lands on the table, opens, and the four answer cards slide out and flip.
 */
export const SOLVED_HOLD_MS = 4_600 + 4 * 380 + 1_500;
const ENVELOPE_MS = 7_400;

const hideBroken = (event: { currentTarget: HTMLImageElement }) => { event.currentTarget.style.visibility = "hidden"; };

export type SolvedStage = "none" | "live" | "envelope" | "done";

const seenKey = (code: string) => `clue-solved-seen:${code}`;

/** Where this screen is in the solved sequence. "live" keeps the normal game on screen during the accuser's reveal. */
export function useSolvedStage(code: string, table: PublicTable | undefined): [SolvedStage, () => void] {
  const solved = table?.status === "finished" && !!table.winnerPlayerId && !!table.revealedSolution;
  const sawLive = useRef(false);
  const [stage, setStage] = useState<SolvedStage>("none");
  if (table?.status === "active") sawLive.current = true;
  useEffect(() => {
    if (!solved) { setStage("none"); return; }
    if (sessionStorage.getItem(seenKey(code))) { setStage("done"); return; }
    if (!sawLive.current) { setStage("envelope"); return; }
    setStage("live");
    const timer = window.setTimeout(() => setStage("envelope"), SOLVED_HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [solved, code]);
  const finish = () => { sessionStorage.setItem(seenKey(code), "1"); setStage("done"); };
  return [stage, finish];
}

export function CaseSolvedEnvelope({ table, onDone }: { table: PublicTable; onDone: () => void }) {
  const solution = table.revealedSolution;
  const winner = table.players.find(({ id }) => id === table.winnerPlayerId);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setReady(true), reduced ? 0 : ENVELOPE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!solution) return null;
  return (
    <div className="env-stage" role="dialog" aria-modal="true" aria-label="The case is solved">
      <p className="env-kicker">❖ Scotland Yard · The Case File</p>
      <div className="env-table">
        <div className="env-envelope" aria-hidden="true">
          <div className="env-flip">
            <div className="env-face env-front"><img src="/images/envelope/envelope-front.webp" alt="" onError={hideBroken} /></div>
            <div className="env-face env-back">
              <img src="/images/envelope/envelope-pocket.webp" alt="" onError={hideBroken} />
              <img className="env-flap" src="/images/envelope/envelope-flap.webp" alt="" onError={hideBroken} />
            </div>
          </div>
        </div>
        <ol className="env-cards">
          {pickerOrder.map(({ field, label }, index) => {
            const id = solution[field as keyof typeof solution] as string;
            return (
              <li key={field} className="env-card" style={{ "--i": index } as CSSProperties}>
                <span className="env-card-label">{label}</span>
                <span className="env-card-flip">
                  <span className="env-card-back"><Card id={id} state="back" size="fill" label="" /></span>
                  <span className="env-card-front"><Card id={id} size="fill" sizes="(min-width: 700px) 180px, 24vw" label={cardNames[id]} /></span>
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className={`env-result${ready ? " env-result-in" : ""}`}>
        <strong>Case Solved</strong>
        {winner && <span>by <em>{winner.name}</em></span>}
        <button type="button" className="phone-button" onClick={onDone} disabled={!ready}>Continue</button>
      </div>
    </div>
  );
}
