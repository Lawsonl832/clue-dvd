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
        <p className="sr-hint">{stage === "count" ? "The room appears on the main screen in a moment." : "Remember everything you can. Then one question, here on your phone."}</p>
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

type SearchResult = { turn: number; sceneId: string; question: string; choices: string[]; choice: number; answer: number; cardId: string | null };

/** The result, shown once per search: the card you earned, or the answer you missed. */
export function SearchResultSheet({ code, playerId, result }: { code: string; playerId: string; result: SearchResult | null | undefined }) {
  const key = result ? `clue-search-seen:${code}:${playerId}:${result.turn}` : "";
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!result || sessionStorage.getItem(key)) return;
    setOpen(true);
    cardHaptic(result.cardId ? "cardReceived" : "light");
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!result) return null;
  const close = () => { sessionStorage.setItem(key, "1"); setOpen(false); };
  const right = result.choice === result.answer;
  return (
    <Sheet open={open} onClose={close} label="Search result" tone={right ? "gold" : "private"}>
      <div className="ui-sheet-body sr-result">
        <span className="ui-kicker"><Icon name="lock" size={12} /> Only you · Search the room</span>
        <h3 className="ui-sheet-title">{right ? "Well spotted, detective" : "Not quite"}</h3>
        <p className="sr-result-q">{result.question} <b>{result.choices[result.answer]}</b></p>
        {right && result.cardId ? <>
          <div className="sr-result-card"><Card id={result.cardId} size="fill" sizes="200px" label={cardNames[result.cardId]} /></div>
          <p>{cardNames[result.cardId]} is <b>not</b> part of the solution. It is not in your hand; whose it is, you will have to find out.
            It is marked on your Cluepad.</p>
        </> : right ? <p>Nothing more turned up this time.</p>
          : <p>You answered “{result.choices[result.choice]}”. The room keeps its secrets this turn.</p>}
        <button type="button" className="phone-button" onClick={close}>Close</button>
      </div>
    </Sheet>
  );
}

/**
 * Item 173: the proof. The whole room shows for a moment, then the view zooms in on the part that holds the answer.
 * box = [x, y, w, h] as fractions of the picture.
 */
export function SearchProof({ sceneId, box, question, answer, correct }: {
  sceneId: string; box: [number, number, number, number]; question: string; answer: string; correct: boolean;
}) {
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => { const timer = window.setTimeout(() => setZoomed(true), 900); return () => window.clearTimeout(timer); }, []);
  const [x, y, w, h] = box;
  const scale = Math.min(3.2, Math.max(1, Math.min(1 / w, 1 / h) * 0.85));
  const clamp = (centre: number) => Math.min(1 - 0.5 / scale, Math.max(0.5 / scale, centre));
  const cx = clamp(x + w / 2), cy = clamp(y + h / 2);
  return (
    <figure className={`sr-proof${correct ? " sr-proof-right" : " sr-proof-wrong"}`}>
      <div className="sr-proof-frame">
        <img src={sceneSrc(sceneId, 1600)} alt="" style={{
          transform: zoomed ? `scale(${scale}) translate(${(0.5 - cx) * 100}%, ${(0.5 - cy) * 100}%)` : "none",
        }} />
      </div>
      <figcaption>{question} <b>{answer}</b></figcaption>
    </figure>
  );
}
