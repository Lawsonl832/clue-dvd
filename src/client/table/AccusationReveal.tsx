import { useEffect, useRef, useState, type CSSProperties } from "react";
import { CardImg } from "./card-art";
import { recallAccusation } from "./CardPicker";
import { cardNames, categories } from "./data";
import { cardHaptic } from "./haptics";

type Result = { turn: number; correct: boolean; correctCount: number; cards?: Partial<Record<string, string>> };

/**
 * The accuser's reveal: the four sealed cards turn over, Inspector Brown checks the case file, four seals light
 * for the number right (never which ones: that stays private), and a verdict stamp lands. Plays once per accusation.
 */
export function useAccusationReveal(code: string, playerId: string | undefined, result: Result | null | undefined, pending?: Result | null) {
  const replayed = useRef<number | null>(null);
  const seen = useRef<number | null | undefined>(undefined);
  const [showing, setShowing] = useState<Result | null>(null);
  useEffect(() => {
    if (!playerId) return;
    const turn = result?.turn ?? null;
    if (seen.current === undefined) { seen.current = turn; return; }
    if (turn !== null && turn !== seen.current && result) setShowing(result);
    seen.current = turn;
  }, [playerId, result]);
  // A verdict the server still holds for this player (not yet acknowledged) plays again after a reload or reconnect.
  useEffect(() => {
    if (!pending || replayed.current === pending.turn) return;
    replayed.current = pending.turn;
    setShowing(pending);
  }, [pending]);
  const guess = showing?.cards ?? (showing && playerId ? recallAccusation(code, playerId, showing.turn) : null);
  return { reveal: showing, guess, close: () => setShowing(null) };
}

export function AccusationReveal({ result, guess, onClose }: {
  result: Result; guess: Partial<Record<string, string>> | null; onClose: () => void;
}) {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const times = reduced ? [0, 0, 0, 0] : [500, 2300, 3300 + result.correctCount * 380, 4600 + result.correctCount * 380];
    const timers = times.map((delay, index) => window.setTimeout(() => {
      setStage(index + 1);
      if (index === 3) cardHaptic(result.correct ? "cardReceived" : "cardSent");
    }, delay));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [result]);

  return (
    <div className={`table-reveal table-reveal-stage-${stage}${result.correct ? " table-reveal-solved" : " table-reveal-wrong"}`}
      role="dialog" aria-modal="true" aria-label="Accusation result" onClick={() => stage < 4 && setStage(4)}>
      <div className="table-reveal-inner">
        <p className="table-reveal-kicker">The Accusation</p>
        <div className="table-reveal-cards">
          {categories.map(({ field, label }, index) => {
            const id = guess?.[field];
            return <figure key={field} className="table-reveal-card" style={{ "--i": index } as CSSProperties}>
              <div className="table-reveal-flip">
                <CardImg className="table-reveal-back" id="back" sizes="min(24vw, 140px)" />
                <CardImg className="table-reveal-face" id={id ?? "back"} alt={id ? cardNames[id] : ""} sizes="min(24vw, 140px)" />
              </div>
              <figcaption>{label}</figcaption>
            </figure>;
          })}
        </div>
        <div className="table-reveal-inspector">
          <CardImg id="inspector" sizes="54px" />
          <p>{stage < 3 ? "Inspector Brown opens the case file…" : `${result.correctCount} of 4 correct`}</p>
        </div>
        <div className="table-reveal-seals" aria-hidden="true">
          {[0, 1, 2, 3].map((index) => <span key={index} style={{ "--i": index } as CSSProperties}
            className={index < result.correctCount ? "lit" : "dark"} />)}
        </div>
        <p className="table-reveal-stamp" role="status">{stage >= 4 && (result.correct ? "Case Solved" : "Wrong Accusation")}</p>
        {stage >= 4 && <p className="table-reveal-after">
          {result.correct ? "You cracked the case. The solution is revealed to every detective."
            : "The Inspector never says which ones. Pay the penalty, then the case goes on."}
        </p>}
        {stage >= 4 && <button type="button" className="phone-button" onClick={onClose} autoFocus>
          {result.correct ? "See the Solution" : "Continue"}</button>}
      </div>
    </div>
  );
}
