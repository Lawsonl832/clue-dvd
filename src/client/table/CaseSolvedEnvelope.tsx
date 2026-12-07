import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Card, Medallion } from "./Card";
import { cardNames, pickerOrder } from "./data";
import type { PublicTable } from "./api";

/**
 * Item 151 (owner): when the case is solved, no screen gets ahead of the accuser. Everyone keeps playing while the
 * accuser's phone flips their four cards (AccusationReveal stamps at 4600 ms + 4 x 380 ms) and they read "Case Solved".
 * Then EVERY screen plays the same envelope: it lands on the table, opens, and the four answer cards slide out and flip.
 */
export const SOLVED_HOLD_MS = 4_600 + 4 * 380 + 1_500;
const ENVELOPE_MS = 8_200;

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
  // Item 159 (owner): Continue deepens the win screen into a blurred backdrop and lays the solution story over it.
  const [story, setStory] = useState(false);
  // Item 199 (owner): Continue first shows the culprit being arrested, then the story (when there is one).
  const [arrest, setArrest] = useState(false);
  const culprit = solution?.suspectId;
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => setReady(true), reduced ? 0 : ENVELOPE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!solution) return null;
  return (
    <div className={`env-stage${story ? " env-stage-story" : ""}`} role="dialog" aria-modal="true" aria-label="The case is solved">
      <div className="env-backdrop" aria-hidden="true" />
      <p className="env-kicker">❖ Scotland Yard · The Case File</p>
      <div className="env-table">
        <div className="env-envelope" aria-hidden="true">
          <div className="env-flip">
            <div className="env-face env-front"><img src="/images/envelope/envelope-front.webp" alt="" onError={hideBroken} /></div>
            <div className="env-face env-back">
              <img src="/images/envelope/envelope-pocket.webp" alt="" onError={hideBroken} />
              <img className="env-sealed" src="/images/envelope/envelope-back.webp" alt="" onError={hideBroken} />
              <img className="env-flap" src="/images/envelope/envelope-flap.webp" alt="" onError={hideBroken} />
            </div>
          </div>
        </div>
        <p className="env-stamp" aria-hidden="true"><span>Case Solved</span></p>
        <ol className="env-cards">
          {pickerOrder.map(({ field, label }, index) => {
            const id = solution[field as keyof typeof solution] as string;
            return (
              <li key={field} className="env-card" style={{ "--i": index } as CSSProperties}>
                <span className="env-card-flip">
                  <span className="env-card-back"><Card id={id} state="back" size="fill" label="" /></span>
                  <span className="env-card-front"><Card id={id} size="fill" sizes="(min-width: 700px) 200px, 24vw" label={cardNames[id]} /></span>
                </span>
                <span className="env-card-label">{label}</span>
              </li>
            );
          })}
        </ol>
      </div>
      <div className={`env-result${ready ? " env-result-in" : ""}`}>
        {winner && <p className="env-winner"><Medallion id={winner.suspectId} size={56} live /><span>Solved by <em>{winner.name}</em></span></p>}
        <button type="button" className="phone-button" onClick={() => (culprit ? setArrest(true) : table.closing ? setStory(true) : onDone())} disabled={!ready || story || arrest}>Continue</button>
      </div>
      {arrest && !story && culprit && <div className="env-arrest" role="document" aria-label={`${cardNames[culprit]} is arrested`}>
        <span className="env-story-kicker">❖ Scotland Yard · The arrest</span>
        <div className="env-arrest-frame">
          <img src={`/images/arrests/${culprit}-1600.webp`} srcSet={`/images/arrests/${culprit}-900.webp 900w, /images/arrests/${culprit}-1600.webp 1600w`}
            sizes="(min-width: 700px) 1100px, 100vw" alt="" onError={hideBroken} />
        </div>
        <p className="env-arrest-caption"><b>{cardNames[culprit]}</b> is taken into custody.</p>
        {/* Owner (Dec 7): the arrest and what really happened show together. */}
        {table.closing && <p className="env-arrest-story"><span className="env-story-kicker">What really happened</span>{table.closing}</p>}
        <button type="button" className="phone-button" onClick={onDone} autoFocus>Done</button>
      </div>}
      {story && <div className="env-story" role="document" aria-label="What really happened">
        <span className="env-story-kicker">❖ What really happened</span>
        <p>{table.closing}</p>
        <button type="button" className="phone-button" onClick={onDone} autoFocus>Done</button>
      </div>}
    </div>
  );
}
