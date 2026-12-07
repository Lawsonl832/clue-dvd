import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import "./search-room.css";
import { Card } from "./Card";
import { cardNames } from "./data";
import { Icon } from "./icons";
import { Sheet } from "./Sheet";
import { cardHaptic } from "./haptics";

/**
 * Item 172 (owner, Dec 6): "Search the Room". Like the DVD's short clip, the room slides past from left to right for a
 * few moments; then the picture is gone and one question follows. A right answer shows one random card.
 */
const sceneSrc = (sceneId: string, width: 900 | 1600) => `/images/search/${sceneId}-${width}.webp`;

export type PublicSearch = { playerId: string; sceneId: string; countInMs: number; lookMs: number; startsInMs: number };

/** Local clock for the shared search: when the count-in ends and when the room leaves the main screen. */
function useSearchClock(search: Pick<PublicSearch, "countInMs" | "lookMs" | "startsInMs">) {
  const [marks] = useState(() => {
    const showAt = Date.now() + search.startsInMs;
    return { countAt: showAt - search.countInMs, showAt, doneAt: showAt + search.lookMs };
  });
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, []);
  const stage = now < marks.showAt ? "count" as const : now < marks.doneAt ? "look" as const : "done" as const;
  return { stage, count: Math.max(1, Math.ceil((marks.showAt - now) / 1000)), left: Math.max(0, Math.ceil((marks.doneAt - now) / 1000)) };
}

/** The searcher's phone: eyes on the main screen while the room is shown there, then the question. */
export function SearchChallenge({ search, question, choices, disabled, onAnswer }: {
  search: Pick<PublicSearch, "countInMs" | "lookMs" | "startsInMs">; question: string; choices: string[]; disabled: boolean;
  onAnswer: (choice: number) => void;
}) {
  const { stage, count, left } = useSearchClock(search);
  const [picked, setPicked] = useState<number | null>(null);
  return createPortal(
    <div className={`sr-stage sr-${stage}`} role="dialog" aria-modal="true" aria-label="Search the room">
      <p className="sr-kicker"><Icon name="observe" size={14} /> Search the room</p>
      {stage !== "done" ? <>
        <h2 className="sr-title">Eyes on the main screen</h2>
        <p className="sr-count" aria-live="polite">{stage === "count" ? count : left}</p>
        <p className="sr-hint">{stage === "count" ? "Watch closely." : "Remember everything."}</p>
      </> : <>
        <h2 className="sr-title sr-question">{question}</h2>
        <div className="sr-choices">
          {choices.map((choice, index) => <button key={choice} type="button" className={`ui-choice ui-enter${picked === index ? " sr-picked" : ""}`}
            style={{ "--i": index } as CSSProperties} disabled={disabled || picked !== null}
            onClick={() => { setPicked(index); cardHaptic("selection"); onAnswer(index); }}>
            <b>{String.fromCharCode(65 + index)}</b>{choice}</button>)}
        </div>
      </>}
    </div>, document.body);
}

/** The main screen (web host): count in, then the room slides past from left to right. */
export function SearchShowcase({ search, name }: { search: PublicSearch; name: string }) {
  const { stage, count } = useSearchClock(search);
  return (
    <div className={`sr-stage sr-host sr-${stage}`} role="dialog" aria-modal="true" aria-label={`${name} searches the room`}>
      <p className="sr-kicker"><Icon name="observe" size={16} /> {name} searches the room</p>
      {stage === "count" ? <p className="sr-count sr-count-big" key={count}>{count}</p>
        : stage === "look" ? <div className="sr-view" style={{ "--look": `${search.lookMs}ms` } as CSSProperties}>
          <img src={sceneSrc(search.sceneId, 1600)} alt="A room in the manor" draggable={false} />
        </div>
        : <h2 className="sr-title">{name} is answering on their phone…</h2>}
      {stage === "count" && <p className="sr-hint">Everyone watch closely.</p>}
    </div>
  );
}

type SearchResult = { turn: number; sceneId: string; question: string; choices: string[]; choice: number; answer: number; cardId: string | null;
  box?: [number, number, number, number] };

/** The result, shown once per search: the card you earned, or the answer you missed. */
export function SearchResultSheet({ code, playerId, result }: { code: string; playerId: string; result: SearchResult | null | undefined }) {
  const key = result ? `clue-search-seen:${code}:${playerId}:${result.turn}` : "";
  // Item 179 (owner): proof first; the earned card follows as its own moment once the proof is dismissed.
  const [stage, setStage] = useState<"none" | "proof" | "card">("none");
  useEffect(() => {
    if (!result || sessionStorage.getItem(key)) return;
    setStage("proof");
    cardHaptic("light");
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!result) return null;
  const right = result.choice === result.answer;
  const finish = () => { sessionStorage.setItem(key, "1"); setStage("none"); };
  const afterProof = () => { if (right && result.cardId) setStage("card"); else finish(); };
  return <>
    <Sheet open={stage === "proof"} onClose={afterProof} label="Search result" tone={right ? "gold" : "private"}>
      <div className="ui-sheet-body sr-result">
        <span className="ui-kicker"><Icon name="lock" size={12} /> Only you · Search the room</span>
        <h3 className="ui-sheet-title">{right ? "Well spotted, detective" : "Not quite"}</h3>
        {result.box && <SearchProof sceneId={result.sceneId} box={result.box} correct={right} />}
        {!right && <p>The room keeps its secrets this turn.</p>}
        <button type="button" className="phone-button" onClick={afterProof}>{right && result.cardId ? "Reveal the clue" : "Close"}</button>
      </div>
    </Sheet>
    {stage === "card" && result.cardId && <SearchCardReveal cardId={result.cardId} onDone={finish} />}
  </>;
}

/** Item 179: the earned card drifts in face down, turns over, and on dismissal rises back up into the ether. */
function SearchCardReveal({ cardId, onDone }: { cardId: string; onDone: () => void }) {
  const [phase, setPhase] = useState<"in" | "face" | "out">("in");
  useEffect(() => {
    const timer = window.setTimeout(() => { setPhase("face"); cardHaptic("cardReceived"); }, 1100);
    return () => window.clearTimeout(timer);
  }, []);
  const leave = () => { setPhase("out"); window.setTimeout(onDone, 750); };
  return createPortal(
    <div className={`sr-reveal sr-reveal-${phase}`} role="dialog" aria-modal="true" aria-label={`Clue: ${cardNames[cardId]}`}>
      <p className="sr-kicker"><Icon name="observe" size={14} /> A valuable clue</p>
      <div className="sr-reveal-card">
        <span className="sr-reveal-flip">
          <span className="sr-reveal-back"><Card id={cardId} state="back" size="fill" label="" /></span>
          <span className="sr-reveal-front"><Card id={cardId} size="fill" sizes="260px" label={cardNames[cardId]} /></span>
        </span>
      </div>
      <p className="sr-reveal-text">{phase === "in" ? "\u00a0" : <><b>{cardNames[cardId]}</b> is not part of the solution. Marked on your Cluepad.</>}</p>
      <button type="button" className="phone-button" onClick={leave} disabled={phase !== "face"}>Done</button>
    </div>, document.body);
}

/**
 * Item 175 (owner): the proof, on the searcher's phone only. A tight crop of just the part of the room that holds the
 * answer (box = [x, y, w, h] as fractions of the picture), so little else of the room is seen again.
 */
export function SearchProof({ sceneId, box, correct }: { sceneId: string; box: [number, number, number, number]; correct: boolean }) {
  const [x, y, w, h] = box;
  const pos = (start: number, size: number) => (size >= 1 ? 0 : (start / (1 - size)) * 100);
  return (
    <figure className={`sr-proof${correct ? " sr-proof-right" : " sr-proof-wrong"}`}>
      <div className="sr-proof-frame" style={{
        aspectRatio: `${(w * 16) / (h * 9)}`,
        width: `min(100%, 340px, calc(46dvh * ${(w * 16) / (h * 9)}))`,
        backgroundImage: `url(${sceneSrc(sceneId, 1600)})`,
        backgroundSize: `${100 / w}% ${100 / h}%`,
        backgroundPosition: `${pos(x, w)}% ${pos(y, h)}%`,
      }} />
    </figure>
  );
}
