import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { allCardIds } from "./card-art";
import { Card, Medallion } from "./Card";
import type { CommandInput, SuggestionCards } from "../../table/rules";
import type { PlayerView, PublicTable } from "./api";
import { Board } from "./Board";
import { DisproofRound } from "./DisproofRound";
import { CardPicker, rememberAccusation } from "./CardPicker";
import { ArtCard } from "./common";
import { cardNames, evidenceRoom, pawnColors, pickerOrder, sortHand } from "./data";
import { Icon, type IconName } from "./icons";
import { Sheet } from "./Sheet";
import { cluepadGuide } from "./cluepad-guide";
import { Cluepad } from "./Cluepad";

function Observation({ challenge, disabled, onAnswer }: {
  challenge: NonNullable<PlayerView["observation"]>; disabled: boolean; onAnswer: (choice: number) => void;
}) {
  const [ready, setReady] = useState(false);
  return (
    <Sheet open label="Inspector’s observation challenge" tone="gold">
      <div className="ui-sheet-body turn-observe">
        <span className="ui-kicker"><Icon name="observe" size={14} /> Observation challenge</span>
        {ready ? <>
          <h3 className="ui-sheet-title">{challenge.question}</h3>
          <div className="turn-observe-choices">
            {challenge.choices.map((choice, index) => <button key={choice} type="button" className="ui-choice ui-enter"
              style={{ "--i": index } as CSSProperties} disabled={disabled} onClick={() => onAnswer(index)}>
              <b>{String.fromCharCode(65 + index)}</b>{choice}</button>)}
          </div>
        </> : <>
          <h3 className="ui-sheet-title">Study the scene</h3>
          <p className="turn-observe-scene">{challenge.scene}</p>
          <button type="button" className="phone-button" onClick={() => setReady(true)}>I’m ready · Ask the question</button>
        </>}
      </div>
    </Sheet>
  );
}

const listFormat = new Intl.ListFormat("en", { type: "conjunction" });

function Surrender({ me, disabled, onPay }: { me: PlayerView; disabled: boolean; onPay: (cards: string[]) => void }) {
  const [chosen, setChosen] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);
  // The question opens below the hand grid; bring it (and its buttons) into view above the dock.
  const confirmRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (confirming) confirmRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }); }, [confirming]);
  const unit = me.surrenderCount === 1 ? "card" : "cards";
  return (
    <section className="phone-stack turn-panel ui-enter" aria-label="Accusation penalty">
      <span className="ui-kicker"><Icon name="turnIn" size={14} /> Accusation penalty</span>
      <h3 className="turn-panel-title">Surrender {me.surrenderCount} {unit}</h3>
      <p>Choose {me.surrenderCount} {unit} from your hand to turn face up in the Evidence Room.</p>
      <div className="table-card-grid table-card-grid-hand">
        {sortHand(me.hand).map((id) => <ArtCard key={id} id={id} selected={chosen.includes(id)}
          disabled={disabled || (!chosen.includes(id) && chosen.length === me.surrenderCount)}
          onClick={() => { setConfirming(false); setChosen((cards) => cards.includes(id) ? cards.filter((card) => card !== id) : [...cards, id]); }} />)}
      </div>
      {/* Select, then confirm (owner item 57): the chosen cards are shown back before anything is sent. */}
      {confirming && chosen.length === me.surrenderCount ? <div ref={confirmRef} className="turn-confirm ui-enter" role="alertdialog" aria-label="Confirm surrender">
        <p>Turn {listFormat.format(chosen.map((id) => cardNames[id]))} face up for everyone?</p>
        <div className="turn-confirm-cards">{chosen.map((id) => <Card key={id} id={id} size="small" state="selected" />)}</div>
        <div className="table-picker-actions">
          <button type="button" className="phone-button secondary" onClick={() => setConfirming(false)}>Not yet</button>
          <button type="button" className="phone-button" disabled={disabled} onClick={() => onPay(chosen)}>Confirm</button>
        </div>
      </div> : <button className="phone-button" type="button" disabled={disabled || chosen.length !== me.surrenderCount}
        onClick={() => setConfirming(true)}>Surrender Selected {unit}</button>}
    </section>
  );
}

/** A rich, tappable action: icon, title, one-line hint. */
function ActionTile({ icon, title, hint, tone, index, disabled, onClick, wide, locked }: {
  icon: IconName; title: string; hint: string; tone?: "gold" | "red" | "quiet"; index: number; disabled?: boolean; onClick: () => void; wide?: boolean; locked?: boolean;
}) {
  return (
    <button type="button" className={`turn-tile ui-enter${tone ? ` turn-tile-${tone}` : ""}${wide ? " turn-tile-wide" : ""}${locked ? " turn-tile-locked" : ""}`}
      style={{ "--i": index } as CSSProperties} disabled={disabled} aria-disabled={locked || undefined} onClick={onClick}>
      <span className="turn-tile-icon"><Icon name={locked ? "lock" : icon} size={22} /></span>
      <span className="turn-tile-text"><strong>{title}</strong><small>{hint}</small></span>
      <span className="turn-tile-chevron" aria-hidden="true">›</span>
    </button>
  );
}

function Portrait({ suspectId, size = 64, live }: { suspectId: string; size?: number; live?: boolean }) {
  return (
    <Medallion id={suspectId} size={size} live={live} />
  );
}

const phaseSteps = ["Move", "Investigate", "End"] as const;
function phaseIndex(phase: string) {
  return phase === "move" ? 0 : phase === "complete" ? 2 : 1;
}

/** What the active detective is doing right now, in words, for everyone who is waiting. */
function activity(table: PublicTable, viewerId: string) {
  const turn = table.turn;
  if (!turn) return "Waiting for the case to begin";
  const room = cardNames[table.positions[table.players.find(({ id }) => id === turn.playerId)?.suspectId ?? ""]] ?? "the manor";
  const name = (id: string | null | undefined) => id === viewerId ? "you" : table.players.find((seat) => seat.id === id)?.name ?? "a detective";
  if (table.turnIn) return "Inspector Brown is collecting cards";
  switch (turn.phase) {
    case "move": return "is choosing where to go";
    case "action": return `is in the ${room}, deciding what to do`;
    case "disprove": return "made a suggestion"; // no waiting or choosing text while a card is picked (owner item 98)
    case "observation": return `is examining the item in the ${room}`;
    case "surrender": return "is surrendering cards after a wrong accusation";
    case "complete": return "is wrapping up the turn";
    default: return "is thinking";
  }
}

function Waiting({ table, me }: { table: PublicTable; me: PlayerView }) {
  const turn = table.turn;
  const active = table.players.find(({ id }) => id === turn?.playerId);
  const order = (table.turnOrder ?? table.players.map(({ id }) => id))
    .map((id) => table.players.find((seat) => seat.id === id)!).filter((seat) => seat && !seat.retired);
  const at = order.findIndex(({ id }) => id === turn?.playerId);
  const mine = order.findIndex(({ id }) => id === me.playerId);
  const until = at < 0 || mine < 0 ? null : (mine - at + order.length) % order.length;
  const rotated = at < 0 ? order : [...order.slice(at), ...order.slice(0, at)];
  return (
    <div className="turn-waiting" style={{ "--who": active ? pawnColors[active.suspectId] : "#f2c230" } as CSSProperties}>
      {active && <Portrait suspectId={active.suspectId} size={72} live />}
      <div className="turn-waiting-text">
        <span className="ui-kicker">{turn ? `Turn ${turn.number}` : "Investigation"}</span>
        <h2>{active ? `${active.name}’s turn` : "Investigation"}</h2>
        <p className="turn-activity" aria-live="polite"><span>{active && !table.turnIn ? `${active.name} ` : ""}{activity(table, me.playerId)}</span><i className="ui-dots" aria-hidden="true"><b /><b /><b /></i></p>
      </div>
      <ol className="turn-queue" aria-label="Turn order">
        {rotated.map((seat, index) => <li key={seat.id} className={`${index === 0 ? "now" : ""}${seat.id === me.playerId ? " me" : ""}`}
          style={{ "--who": pawnColors[seat.suspectId] } as CSSProperties} title={seat.name}>
          <Medallion id={seat.suspectId} size={36} />
          <small>{seat.id === me.playerId ? "You" : seat.name}</small>
        </li>)}
      </ol>
      {until !== null && until > 0 && <p className="turn-upnext">{until === 1 ? "You’re up next" : `You’re up in ${until} turns`}</p>}
    </div>
  );
}

function SuggestionStrip({ table, me, suggesterName }: { table: PublicTable; me: PlayerView; suggesterName?: string }) {
  const suggestion = table.suggestion;
  if (!suggestion) return null;
  const name = (id: string | null) => id === me.playerId ? "You" : table.players.find((seat) => seat.id === id)?.name ?? "A detective";
  const cards = Object.values(suggestion.cards).filter((id): id is string => !!id);
  const choosing = me.disproofOptions.length > 0;
  const steps = table.disproofSteps ?? [];
  // While the round is still going, the round itself is the status (owner item 54).
  const going = suggestion.status === "awaiting-disproof" && (!!table.currentDisproofStep || !suggestion.responderId);
  const status = choosing ? `You can prove ${suggesterName ?? "them"} wrong — choose a card below.`
    : going ? null
    : suggestion.status === "awaiting-disproof" ? `${name(suggestion.responderId)} can prove ${suggestion.playerId === me.playerId ? "you" : name(suggestion.playerId)} wrong`
      : suggestion.status === "disproved" ? `${name(suggestion.responderId)} showed a card privately`
        : "No detective could disprove it";
  return (
    <section className={`turn-suggestion ui-enter turn-suggestion-${suggestion.status}`} aria-label="Latest suggestion">
      <header><Icon name="suggest" size={16} /><span><strong>{name(suggestion.playerId)}</strong> {suggestion.playerId === me.playerId ? "suggest" : "suggests"}</span></header>
      <div className="turn-suggestion-cards">
        {cards.map((id, index) => <Card key={id} id={id} size="small" className="turn-mini-card ui-enter" style={{ "--i": index } as CSSProperties} />)}
      </div>
      {steps.length > 0 ? <DisproofRound table={table} viewerId={me.playerId} />
        : suggestion.passedPlayerIds.length > 0 && <p className="turn-passed">{suggestion.passedPlayerIds.map(name).join(", ")} could not disprove</p>}
      {status && <p className="turn-suggestion-status" role="status">
        {suggestion.status === "awaiting-disproof" && !choosing && <i className="ui-dots" aria-hidden="true"><b /><b /><b /></i>}
        {status}
        {suggestion.status === "disproved" && !choosing && <span className="table-facedown" key={suggestion.id} aria-hidden="true" />}
      </p>}
    </section>
  );
}


/** The case at a glance: how much of each category this detective has ruled out on the Cluepad (owner item 67). */
function CaseGlance({ me }: { me: PlayerView }) {
  const known = new Set(me.autoMarks.map(({ cardId }) => cardId));
  return (
    <section className="turn-glance ui-enter" aria-label="Your case at a glance">
      <span className="ui-kicker"><Icon name="note" size={13} /> Your case so far</span>
      <ul>
        {pickerOrder.map(({ field, pad, label, cards }, index) => {
          const out = new Set([...me.eliminations[pad], ...cards.filter(({ id }) => known.has(id)).map(({ id }) => id)]);
          const left = cards.filter(({ id }) => !out.has(id));
          const solved = left.length === 1;
          return <li key={field} className={solved ? "solved" : ""} style={{ "--i": index, "--done": out.size / cards.length } as CSSProperties}>
            <span className="turn-glance-label">{label}</span>
            <span className="turn-glance-bar" aria-hidden="true"><i /></span>
            <span className="turn-glance-count">{solved ? left[0].name : `${left.length} of ${cards.length} left`}</span>
            {solved && <Card id={left[0].id} size="tiny" sizes="48px" className="turn-glance-card" />}
          </li>;
        })}
      </ul>
    </section>
  );
}

export function TurnActions({ me, table, disabled, command, suggesterName, scanUrl }: {
  me: PlayerView; table: PublicTable; disabled: boolean; command: (input: CommandInput) => Promise<boolean>; suggesterName?: string; scanUrl?: string;
}) {
  const [picking, setPicking] = useState<"suggest" | "accuse" | null>(null);
  const [padOpen, setPadOpen] = useState(false);
  // Summoning the Butler or reading a new Inspector note spends the turn: ask first, in the game's voice.
  const [confirm, setConfirm] = useState<{ title: string; line: string; go: () => void } | null>(null);
  const lastConfirm = useRef(confirm);
  if (confirm) lastConfirm.current = confirm;
  const turn = table.turn;
  const own = table.players.find(({ id }) => id === me.playerId)!;
  const room = table.positions[own.suspectId];
  const isMine = turn?.playerId === me.playerId;
  const latest = me.observations.at(-1);
  const inEvidenceRoom = room === evidenceRoom;
  // The server lists legal actions in turn.actions (API.md, original web-game parity); older servers do not,
  // and then only accuse in the Evidence Room and suggest elsewhere.
  const actions = (turn as (typeof turn & { actions?: string[] }) | null)?.actions;
  const can = (action: string) => actions ? actions.includes(action)
    : inEvidenceRoom ? action === "accuse" : action !== "accuse";
  const choosingAction = !!turn && isMine && !table.turnIn && (turn.phase === "action" || (turn.phase === "move" && table.rules.turnMode === "flexible"));
  const canEnd = !!turn && isMine && !table.turnIn && (turn.phase === "complete" || (turn.phase === "move" && turn.legalDestinations.length === 0)
    || (table.rules.turnMode === "flexible" && (turn.phase === "action" || turn.phase === "move")));
  const endTurn = () => { if (turn) void command({ type: "end-turn", turn: turn.number }); };
  // The picker only belongs to the action phase. Once a suggestion is sent the suggester watches the paced round
  // (owner item 54) here on the Turn tab, so a sent picker must not keep hiding the strip and the glance.
  const pickerOpen = !!picking && choosingAction;
  const recentButler = table.lastButlerClue && turn && table.lastButlerClue.turn === turn.number ? table.lastButlerClue : null;

  let tile = 0;
  // Inspector's Note 2 shows in the grid, greyed out, until it unlocks (owner item 101).
  const noteLocked = !table.inspectorNoteIds.includes("note2") && !me.inspectorNotes.some((note) => note.id === "note2");
  const unread = table.inspectorNoteIds.filter((id) => !me.inspectorNotes.some((note) => note.id === id));
  // Half-width tiles pair up; a lone last one stretches across so the grid never ends with a hole.
  const halfTiles = (can("summon-butler") && table.butlerAvailable ? 1 : 0) + (can("look-at-item") && table.itemRooms.includes(room) ? 1 : 0)
    + (can("read-inspector-note") ? unread.length + (noteLocked ? 1 : 0) : 0);
  let half = 0;
  const wideIfLast = () => ++half === halfTiles && halfTiles % 2 === 1;

  return (
    <section className="table-turn turn" aria-label="Turn actions">
      {isMine && turn ? <header className="turn-hero turn-hero-mine" style={{ "--who": pawnColors[own.suspectId] } as CSSProperties}>
        {allCardIds.includes(room) && <Card id={room} size="tiny" sizes="64px" className="turn-hero-room" label="" />}
        <Portrait suspectId={own.suspectId} size={58} />
        <div className="turn-hero-text">
          <span className="ui-kicker">Turn {turn.number}</span>
          <h2>Your turn</h2>
          <p><Icon name="door" size={14} /> {cardNames[room]}</p>
        </div>
        <ol className="turn-steps" aria-label="Turn progress">
          {phaseSteps.map((step, index) => <li key={step} className={index < phaseIndex(turn.phase) ? "done" : index === phaseIndex(turn.phase) ? "now" : ""}>{step}</li>)}
        </ol>
      </header> : <Waiting table={table} me={me} />}

      {!isMine && <p className="turn-you-are"><Icon name="door" size={14} /> You are in the <strong>{cardNames[room]}</strong></p>}

      {me.lastAccusation && <p className="turn-notice" role="status">
        <Icon name="accuse" size={15} /> Your accusation: {me.lastAccusation.correctCount} of 4 correct.{own.retired && " You are out of the investigation."}
      </p>}

      {turn && isMine && turn.phase === "move" && !table.turnIn && <div className="table-phone-turn turn-panel ui-enter">
        <p className="turn-panel-lead">{turn.legalDestinations.length ? "Tap a glowing room on the map, or pick one below." : "All exits are locked. End your turn to continue."}</p>
        <Board table={table} scanUrl={scanUrl} options={turn.legalDestinations} disabled={disabled}
          onPick={({ roomId, via }) => { void command({ type: "move", turn: turn.number, roomId, via }); }} />
        <div className="table-move-list" aria-label="Legal destinations">
          {turn.legalDestinations.map(({ roomId, via }, index) => (
            <button className={`turn-room ui-enter${via === "secret-passage" ? " turn-room-passage" : ""}`}
              style={{ "--i": index } as CSSProperties} key={`${roomId}/${via}`} disabled={disabled} type="button"
              onClick={() => { void command({ type: "move", turn: turn.number, roomId, via }); }}>
              <span className="turn-room-art">{allCardIds.includes(roomId) ? <Card id={roomId} size="fill" sizes="48px" label="" /> : <Icon name="file" size={24} />}</span>
              <span className="turn-room-text"><strong>{cardNames[roomId]}</strong>
                <small>{via === "secret-passage" ? <><Icon name="passage" size={12} /> Secret passage</> : roomId === evidenceRoom ? "Accuse or suggest" : "Walk there"}</small></span>
            </button>
          ))}
        </div>
      </div>}

      {choosingAction && (picking ? <Takeover><div className="turn-picker turn-takeover ui-enter">
        <button type="button" className="turn-takeover-pad" onClick={() => setPadOpen(true)}><Icon name="file" size={14} /> Cluepad</button>
        <CardPicker key={picking} mode={picking} room={room} noWhere={picking === "suggest" && inEvidenceRoom}
          hand={me.hand} disabled={disabled} onCancel={() => setPicking(null)}
          guide={picking === "accuse" ? cluepadGuide(table.code, me) : undefined}
          onSubmit={(cards) => {
            if (picking === "accuse") {
              rememberAccusation(table.code, me.playerId, turn!.number, cards);
              void command({ type: "accuse", turn: turn!.number, cards: cards as Required<SuggestionCards> })
                .then((ok) => { if (ok) setPicking(null); });
            } else void command({ type: "suggest", turn: turn!.number, cards }).then((ok) => { if (ok) setPicking(null); });
          }} />
      <Sheet open={padOpen && !!picking} onClose={() => setPadOpen(false)} label="Cluepad" full>
        <div className="turn-takeover-padbar"><button type="button" className="table-picker-back" onClick={() => setPadOpen(false)}>‹ Back</button>
          <strong>Cluepad</strong></div>
        <Cluepad me={me} table={table} onSave={(pad) => command({ type: "pad", ...pad })} />
      </Sheet>
        </div></Takeover> :
        <div className="turn-tiles table-action-chooser" aria-label="Choose an action">
          {inEvidenceRoom && <p className="turn-panel-lead turn-tiles-lead">You stand in the Evidence Room. What will you do?</p>}
          {can("suggest") && <ActionTile icon="suggest" tone="gold" index={tile++} wide
            title={inEvidenceRoom ? "Make a Suggestion" : "Make a Suggestion"}
            hint={inEvidenceRoom ? "Name who, when and what · no room" : `Who stole what from the ${cardNames[room]}, and when?`}
            onClick={() => setPicking("suggest")} />}
          {can("summon-butler") && table.butlerAvailable && <ActionTile icon="butler" index={tile++} wide={wideIfLast()} disabled={disabled}
            title="Summon the Butler" hint="Ashe testifies to the whole table"
            onClick={() => setConfirm({ title: "Summon the Butler?", line: "Ashe will testify to the whole table.",
              go: () => { void command({ type: "summon-butler", turn: turn!.number }); } })} />}
          {can("look-at-item") && table.itemRooms.includes(room) && <ActionTile icon="observe" index={tile++} wide={wideIfLast()} disabled={disabled}
            title="Look at the Item" hint="Examine what was left in this room"
            onClick={() => { void command({ type: "look-at-item", turn: turn!.number }); }} />}
          {can("read-inspector-note") && unread.map((id) => <ActionTile key={id} icon="note" index={tile++} wide={wideIfLast()} disabled={disabled}
            title={`Inspector’s Note ${id.at(-1)}`} hint="Read it privately · only you see it"
            onClick={() => setConfirm({ title: `Read Inspector’s Note ${id.at(-1)}?`, line: "Inspector Brown will show it to you alone.",
              go: () => { void command({ type: "read-inspector-note", turn: turn!.number, noteId: id as "note1" | "note2" }); } })} />)}
          {can("read-inspector-note") && noteLocked && <ActionTile icon="note" index={tile++} locked disabled onClick={() => {}}
            title="Inspector’s Note 2" hint="Not available yet" />}
          {can("accuse") && <ActionTile icon="accuse" tone="red" index={tile++} wide title="Make an Accusation"
            hint="Name all four. A wrong guess costs you cards" onClick={() => setPicking("accuse")} />}
          {canEnd && <ActionTile icon="end" tone="quiet" index={tile++} wide disabled={disabled} title="End Turn" hint="Pass to the next detective" onClick={endTurn} />}
        </div>)}

      <Sheet open={!!confirm} onClose={() => setConfirm(null)} label="Confirm action" tone="gold">
        {lastConfirm.current && <div className="ui-sheet-body turn-spend" role="alertdialog" aria-label={lastConfirm.current.title}>
          <span className="ui-kicker"><Icon name="end" size={14} /> This uses your turn</span>
          <h3 className="ui-sheet-title">{lastConfirm.current.title}</h3>
          <p>{lastConfirm.current.line} You will not be able to make a suggestion or accusation afterward this turn.</p>
          <div className="table-picker-actions">
            <button type="button" className="phone-button secondary" onClick={() => setConfirm(null)}>Not yet</button>
            <button type="button" className="phone-button" disabled={disabled} onClick={() => { const { go } = lastConfirm.current!; setConfirm(null); go(); }}>Yes, use my turn</button>
          </div>
        </div>}
      </Sheet>
      {turn && isMine && turn.phase === "observation" && me.observation && <Observation challenge={me.observation}
        disabled={disabled} onAnswer={(choice) => { void command({ type: "answer-observation", turn: turn.number, choice }); }} />}
      {turn && isMine && turn.phase === "surrender" && <Surrender me={me} disabled={disabled}
        onPay={(cardIds) => { void command({ type: "surrender", turn: turn.number, cardIds }); }} />}
      {canEnd && !choosingAction && <div className="turn-tiles">
        <ActionTile icon="end" tone="gold" index={0} wide disabled={disabled} title="End Turn" hint="Pass to the next detective" onClick={endTurn} />
      </div>}

      {turn && table.suggestion && me.disproofOptions.length > 0 && (
        <section className="table-disprove-call turn-panel ui-enter" aria-label="Disprove suggestion">
          <span className="ui-kicker"><Icon name="disprove" size={14} /> Your move</span>
          <h3 className="turn-panel-title">You can prove {suggesterName ?? "them"} wrong</h3>
          <p>The cards that answer the suggestion are raised in your hand. Choose which card to show; only {suggesterName ?? "the suggester"} will see it.</p>
        </section>
      )}
      {!pickerOpen && <SuggestionStrip table={table} me={me} suggesterName={suggesterName} />}
      {recentButler && !pickerOpen && <section className="turn-clue ui-enter" aria-label="Ashe’s testimony">
        <span className="ui-kicker"><Icon name="butler" size={14} /> Ashe testifies</span>
        <blockquote>{recentButler.text}</blockquote>
      </section>}
      {!pickerOpen && !(turn && isMine && turn.phase === "move") && <CaseGlance me={me} />}
      {latest && turn && latest.turn === turn.number && <section className="turn-clue turn-clue-private ui-enter" aria-label="Observation result">
        <span className="ui-kicker"><Icon name="lock" size={12} /> Only you · Item observed</span>
        {latest.cardId ? <div className="turn-observed"><Card id={latest.cardId} size="small" className="turn-mini-card" /><p>Marked on your Cluepad.</p></div>
          : <p>Your observation did not identify the card.</p>}
      </section>}
    </section>
  );
}

/** Draws a full-screen takeover straight into the phone shell, outside the animated tab panel (owner item 125). */
function Takeover({ children }: { children: ReactNode }) {
  const host = typeof document === "undefined" ? null : document.querySelector(".phone-shell");
  return host ? createPortal(children, host) : <>{children}</>;
}
