import { useBoardScan } from "./useBoardScan";
import { useCallback, useEffect, useRef, useState } from "react";
import { Menu } from "lucide-react";
import { clearTableSeat, isLiveTable, leaveTable, loadToken, sendTableCommand, type PlayerView, type PublicTable, type TableSnapshot } from "./api";
import { HandedItem } from "./HandedItem";
import { DarkCandle, flyToEvidenceRoom, PassagePeekPicker } from "./PassageMoments";
import { isPeekReceipt, lostInDark, passageChoiceOf } from "./passage";
import { CardTransfer, liftCard, type Transfer } from "./CardTransfer";
import { PhoneFrame, returnToPhoneJoin } from "./common";
import { cardNames, pawnColors, sortHand } from "./data";
import { cardHaptic } from "./haptics";
import { HandDock } from "./HandDock";
import { InspectorSummons } from "./InspectorSummons";
import { SearchResultSheet } from "./SearchRoom";
import { AccusationReveal, useAccusationReveal } from "./AccusationReveal";
import { Cluepad } from "./Cluepad";
import { PrivateNotes, SolvedCase } from "./PlayerNotebook";
import { CaseSolvedEnvelope, useSolvedStage } from "./CaseSolvedEnvelope";
import { TurnActions } from "./TurnActions";
import { DisproofTicker } from "./DisproofRound";
import { useTable } from "./useTable";
import { CaseFile, useTimeline, useUnread } from "./Timeline";
import { Icon, type IconName } from "./icons";
import { MomentBanner, momentsOf, needsContinue } from "./MomentBanner";
import { Sheet } from "./Sheet";
import { CardImg } from "./card-art";
import { Card, Medallion } from "./Card";
import type { CSSProperties } from "react";
import "./phone-ui.css";

type Flight = Transfer & { settled?: boolean };

function receiptsFor(me: PlayerView, table: PublicTable) {
  const seat = (playerId?: string) => table.players.find(({ id }) => id === playerId);
  const flight = (direction: Flight["direction"], suggestionId: string, cardId: string, playerId?: string, turn?: number): Flight => ({
    id: suggestionId, cardId, direction, turn,
    name: seat(playerId)?.name ?? "another detective", suspectId: seat(playerId)?.suspectId ?? "",
  });
  return {
    sent: me.sentCards.map(({ suggestionId, cardId, playerId }) => flight("sent", suggestionId, cardId, playerId)),
    // Older tables have no pending list; then every new receipt still plays once.
    received: (me.pendingShownCards ?? me.shownCards).filter((receipt) => !isPeekReceipt(receipt)).map((receipt) =>
      flight("received", receipt.suggestionId, receipt.cardId, receipt.responderId, receipt.turn)),
    peeks: me.shownCards.filter(isPeekReceipt).map((receipt) =>
      ({ ...flight("received", receipt.suggestionId, receipt.cardId, receipt.responderId, receipt.turn), kind: "peek" as const })),
    returned: me.returnedCards ?? [],
    // Item 176 (owner): a card peeked at through a secret passage slides out of the hand and back, like a suggestion.
    peeked: ((me as { peekedCards?: { passageId: string; peekerId: string; cardId: string; turn: number }[] }).peekedCards ?? [])
      .map(({ passageId, peekerId, cardId, turn }) => ({ ...flight("sent", `peeked-${passageId}`, cardId, peekerId, turn), kind: "peeked" as const })),
  };
}

/** Plays each private card delivery once, keyed by suggestion, and restores an unacknowledged receipt after a reload. */
function useCardFlights(view: TableSnapshot | null) {
  const seen = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<Flight[]>([]);
  const [returning, setReturning] = useState<string | null>(null);

  useEffect(() => {
    if (!view?.me) return;
    const first = seen.current === null;
    const known = seen.current ??= new Set();
    const { sent, received, peeks, returned, peeked } = receiptsFor(view.me, view.table);
    const fresh: Flight[] = [];
    for (const item of sent) {
      if (known.has(`sent:${item.id}`)) continue;
      known.add(`sent:${item.id}`);
      if (!first) fresh.push(item);
    }
    for (const item of received) {
      if (known.has(`received:${item.id}`)) continue;
      known.add(`received:${item.id}`);
      if (!first) fresh.push(item);
      else if (view.me.pendingShownCards) fresh.push({ ...item, settled: true });
    }
    for (const item of peeks) {
      if (known.has(`peek:${item.id}`)) continue;
      known.add(`peek:${item.id}`);
      if (!first) fresh.push(item); // a reload never replays an old peek; it stays in the Cluepad and shown history
    }
    for (const item of peeked) {
      if (known.has(`peeked:${item.id}`)) continue;
      known.add(`peeked:${item.id}`);
      if (!first) fresh.push(item);
    }
    for (const { suggestionId, cardId } of returned) {
      if (known.has(`returned:${suggestionId}`)) continue;
      known.add(`returned:${suggestionId}`);
      if (!first) {
        setReturning(cardId);
        cardHaptic("cardReceived");
      }
    }
    if (fresh.length) setQueue((current) => [...current, ...fresh]);
  }, [view]);

  useEffect(() => {
    if (!returning) return;
    const timer = window.setTimeout(() => setReturning(null), 1000);
    return () => window.clearTimeout(timer);
  }, [returning]);

  const next = () => setQueue((current) => {
    // A peeked card was only looked at: once its flight ends it comes straight back into the hand.
    if (current[0]?.kind === "peeked") { setReturning(current[0].cardId); cardHaptic("cardReceived"); }
    return current.slice(1);
  });
  return { flight: queue[0] ?? null, next, returning };
}

type TabName = "Turn" | "Case File" | "Cluepad" | "Notes";
const tabIcons: Record<TabName, IconName> = { Turn: "move", "Case File": "file", Cluepad: "note", Notes: "pen" };

/** A short "Your turn" moment each time the turn comes to you: a haptic and a banner that slides in and away. */
function useYourTurn(ownTurn: number | undefined) {
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (!ownTurn) return;
    setShown(ownTurn);
    cardHaptic("turn");
    try { navigator.vibrate?.(35); } catch { /* Not every browser vibrates. */ }
    const timer = window.setTimeout(() => setShown(null), 3000);
    return () => window.clearTimeout(timer);
  }, [ownTurn]);
  return shown;
}

/** Opens a sheet with an Inspector's note the moment this player reads it. */
function useFreshNote(me: PlayerView | undefined) {
  const known = useRef<Set<string> | null>(null);
  const [note, setNote] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    if (!me) return;
    const first = known.current === null;
    const seen = known.current ??= new Set();
    for (const entry of me.inspectorNotes) {
      if (seen.has(entry.id)) continue;
      seen.add(entry.id);
      if (!first) setNote(entry);
    }
  }, [me]);
  return [note, () => setNote(null)] as const;
}

/** The moment Ashe hands this detective an Item: a private sheet with the card, once per draw. */
function useHandedItem(me: PlayerView | undefined) {
  const seen = useRef<string | null | undefined>(undefined);
  const [item, setItem] = useState<string | null>(null);
  const [passage, setPassage] = useState(false);
  const draw = me?.lastButlerDraw;
  useEffect(() => {
    if (!me) return;
    const key = draw ? `${draw.turn}:${draw.cardId}` : null;
    if (seen.current !== undefined && key && key !== seen.current) { setItem(draw!.cardId); setPassage((draw as { source?: string }).source === "passage"); cardHaptic("cardReceived"); }
    seen.current = key;
  }, [me, draw]);
  return [item, () => setItem(null), passage] as const;
}

/** The location event: invited detectives choose below; everyone else just hears who must turn in a card. */
function locationNote(moment: { location?: { roomId: string; playerIds: string[] } }, playerId: string, invited: boolean) {
  const place = moment.location;
  if (!place) return undefined;
  const room = cardNames[place.roomId] ?? "that room";
  return invited || place.playerIds.includes(playerId)
    ? `You are in the ${room}: choose a card to turn in, then confirm.`
    : `Detectives in the ${room} must turn in a card.`;
}

function JoinedTable({ code, token }: { code: string; token: string }) {
  const { view, busy, online, error, command, move, unavailable, wasLive } = useTable(code, token);
  const [tab, setTab] = useState<TabName>("Turn");
  const [tabMotion, setTabMotion] = useState(1);
  const { flight, next, returning } = useCardFlights(view);
  const table = view?.table;
  const [solvedStage, finishSolved] = useSolvedStage(code, table);
  // Item 151: a solved case stays "live" here until the accuser's reveal has played, then the envelope runs.
  const ended = !!table && !isLiveTable(table) && solvedStage !== "live";
  const clearSeat = useCallback(() => {
    clearTableSeat("player", code, token);
    (window as Window & { ClueNative?: { clearSeat?: (code: string) => void } }).ClueNative?.clearSeat?.(code);
  }, [code, token]);
  const returnToJoin = unavailable || (ended && !wasLive);
  useEffect(() => {
    if (unavailable || ended) clearSeat();
    if (returnToJoin) returnToPhoneJoin();
  }, [clearSeat, ended, returnToJoin, unavailable]);

  function exitGame() {
    const message = table?.status === "active"
      ? "Exit game? Your detective will retire and their cards will go to the Evidence Room."
      : "Exit this game?";
    if (!window.confirm(message)) return;
    void leaveTable(code, token).catch(() => { /* The local exit also works while offline. */ });
    clearSeat();
    returnToPhoneJoin();
  }
  const scanUrl = useBoardScan(code, token, table?.status === "active");
  const me = view?.me;
  const player = table?.players.find(({ id }) => id === me?.playerId);
  const disproof = !!me?.disproofOptions.length;
  const surrender = !!me?.surrenderCount;
  const ownTurn = table?.turn?.playerId === me?.playerId ? table?.turn?.number : undefined;
  const passageChoice = passageChoiceOf(me);
  const passageDrop = passageChoice?.outcome === "dropped-evidence" ? passageChoice : null;
  const passagePeek = passageChoice?.outcome === "peek" ? passageChoice : null;
  const lostId = lostInDark(table, me?.playerId);
  const [candleSeen, setCandleSeen] = useState<string | null>(null);
  // Items 156/164 (owner): every card given up (surrender, secret-passage drop, Inspector turn-in) slides up out of the
  // hand into a small tray, waits there until confirmed, and can be pulled back down until then.
  const surrenderTurn = table?.turn?.phase === "surrender" && table.turn.playerId === me?.playerId && me?.surrenderCount ? table.turn.number : null;
  const turnIn = me?.turnIn ?? null;
  const bankKey = passageDrop ? `drop:${passageDrop.id}` : surrenderTurn !== null ? `surrender:${surrenderTurn}` : turnIn ? `turnin:${turnIn.id}` : "";
  const [pushed, setPushed] = useState<string[]>([]);
  const [bankSending, setBankSending] = useState(false);
  useEffect(() => { setPushed(turnIn?.selectedCardId && bankKey.startsWith("turnin") ? [turnIn.selectedCardId] : []); setBankSending(false); }, [bankKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const pushCard = (need: number) => (cardId: string) => {
    if (pushed.includes(cardId) || pushed.length >= need) return;
    cardHaptic("selection");
    setPushed((list) => [...list, cardId]);
  };
  const returnCard = (cardId: string) => { cardHaptic("light"); setPushed((list) => list.filter((id) => id !== cardId)); };
  const sendBank = (send: () => Promise<unknown>) => {
    pushed.forEach((cardId, index) => window.setTimeout(() => flyToEvidenceRoom(cardId), index * 160));
    cardHaptic("cardSent");
    setBankSending(true);
    void send().finally(() => setBankSending(false));
  };
  const pendingAccusation = me?.pendingAccusation;
  const { reveal, guess, close } = useAccusationReveal(code, me?.playerId, me?.lastAccusation, pendingAccusation);
  // The verdict was seen here; the server keeps it pending until acknowledged. A failed acknowledgment is retried
  // once the connection is back, and a reload before that replays the reveal.
  const dismissed = useRef<number | null>(null);
  const tried = useRef(false);
  const closeReveal = () => { tried.current = false; dismissed.current = reveal?.turn ?? null; close(); };
  useEffect(() => {
    if (!online) tried.current = false;
    if (!pendingAccusation || reveal || dismissed.current !== pendingAccusation.turn || busy || !online || tried.current) return;
    tried.current = true; // One try per connection, so a refusal can't loop.
    void command({ type: "ack-accusation", turn: pendingAccusation.turn });
  }, [pendingAccusation, reveal, busy, online, command]);
  const handed = useHandedItem(me);
  useEffect(() => { if (solvedStage === "envelope" && reveal?.correct) closeReveal(); }, [solvedStage]); // eslint-disable-line react-hooks/exhaustive-deps
  const revealOverlay = reveal && <AccusationReveal key={reveal.turn} result={reveal} guess={guess} onClose={closeReveal} />;

  const events = useTimeline(code, table, me, move);
  const unread = useUnread(code, me?.playerId, events, tab === "Case File");
  const banner = useYourTurn(table?.status === "active" ? ownTurn : undefined);
  const [freshNote, closeNote] = useFreshNote(me);
  const lastHanded = useRef<string | null>(null);
  if (handed[0]) lastHanded.current = handed[0];
  const lastNote = useRef(freshNote);
  if (freshNote) lastNote.current = freshNote;
  // Notes save in the background, outside the one-command-at-a-time lock, so typing never blocks a turn action.
  const saveNotes = useCallback((notes: string) =>
    sendTableCommand(code, token, { type: "pad", notes }).then(() => true, () => false), [code, token]);

  useEffect(() => {
    if (disproof || surrender || ownTurn) setTab("Turn");
  }, [disproof, surrender, ownTurn]);

  // A card the suggester still holds up is out of the fan until it comes back.
  const away = [
    ...(me?.pendingSentCards ?? []).map(({ cardId }) => cardId),
    ...(flight?.direction === "sent" ? [flight.cardId] : []),
  ].filter((cardId) => cardId !== returning);
  const suggester = table?.players.find(({ id }) => id === table.suggestion?.playerId);
  const dock = !table || !me || table.status !== "active" ? null : disproof && table.turn && table.suggestion ? {
    choices: me.disproofOptions, prompt: "Choose which card to show", verb: "Show",
    note: undefined,
    stage: {
      eyebrow: `You can prove ${suggester ? cardNames[suggester.suspectId] : "them"} wrong`,
      title: `Choose which card to show ${suggester?.name ?? "the suggester"}`,
      detail: Object.values(table.suggestion.cards).filter(Boolean).map((id) => cardNames[id!]).join(" · "),
      note: `Only ${suggester?.name ?? "the suggester"} will see the card you choose.`,
    },
    choose: (cardId: string, element: HTMLElement) => {
      liftCard(cardId, element);
      void command({ type: "disprove", turn: table.turn!.number, suggestionId: table.suggestion!.id, cardId })
        .then((ok) => { if (!ok) element.classList.remove("table-art-card-lifting"); });
    },
  } : passageDrop && table.status === "active" ? {
    choices: [], prompt: undefined, verb: undefined, choose: undefined,
    note: pushed.length ? `Drop ${cardNames[pushed[0]]} in the Evidence Room?` : "Secret passage · slide a card up out of your hand to drop it as evidence",
    push: {
      pushed, need: 1, allowed: passageDrop.cardIds, onPush: pushCard(1), onReturn: returnCard,
      confirm: { label: `Drop ${pushed[0] ? cardNames[pushed[0]] : "it"}`, onConfirm: () => sendBank(() =>
        command({ type: "choose-turn-in", turn: passageDrop.turn, turnInId: passageDrop.id, cardId: pushed[0] })) },
      sent: bankSending,
    },
  } : surrenderTurn !== null ? {
    choices: [], prompt: undefined, verb: undefined, choose: undefined,
    note: pushed.length >= me.surrenderCount
      ? `Surrender ${pushed.map((id) => cardNames[id]).join(" & ")} to the Evidence Room?`
      : `Wrong accusation · slide ${me.surrenderCount - pushed.length === 1 ? "a card" : `${me.surrenderCount - pushed.length} cards`} up out of your hand to surrender ${me.surrenderCount - pushed.length === 1 ? "it" : "them"}`,
    push: {
      pushed, need: me.surrenderCount, onPush: pushCard(me.surrenderCount), onReturn: returnCard,
      confirm: { label: me.surrenderCount === 1 ? "Surrender" : `Surrender ${me.surrenderCount} cards`, onConfirm: () => sendBank(() =>
        command({ type: "surrender", turn: surrenderTurn, cardIds: pushed })) },
      sent: bankSending,
    },
  } : turnIn && table.status === "active" ? {
    choices: [], prompt: undefined, verb: undefined, choose: undefined,
    note: turnIn.selectedCardId && pushed[0] === turnIn.selectedCardId
      ? `Turned in ${cardNames[turnIn.selectedCardId]} · it goes face up once everyone has chosen. Pull it down to change.`
      : pushed.length ? `Turn in ${cardNames[pushed[0]]} to Inspector Brown?` : "Inspector Brown · slide a card up out of your hand to turn it in",
    push: {
      pushed, need: 1, allowed: turnIn.cardIds, onPush: pushCard(1), onReturn: returnCard,
      confirm: { label: `Turn in ${pushed[0] ? cardNames[pushed[0]] : "card"}`, onConfirm: () => sendBank(() =>
        command({ type: "choose-turn-in", turn: turnIn.turn, turnInId: turnIn.id, cardId: pushed[0] })) },
      sent: bankSending || (!!turnIn.selectedCardId && pushed[0] === turnIn.selectedCardId),
    },
  } : {
    choices: [], prompt: undefined, verb: undefined, choose: undefined,
    note: me.pendingSentCards?.length ? `${cardNames[me.pendingSentCards[0].cardId]} is with ${
      table.players.find(({ id }) => id === me.pendingSentCards![0].playerId)?.name ?? "the suggester"}` : undefined,
  };

  // The hand dock is the hand, so there is no separate Hand tab.
  const tabs: readonly TabName[] = ended ? ["Case File", "Cluepad", "Notes"] : ["Turn", "Case File", "Cluepad", "Notes"];
  const selectedTab: TabName = ended && tab === "Turn" ? "Case File" : tab;
  const tabIndex = tabs.indexOf(selectedTab);
  const choose = (name: TabName) => {
    if (name === selectedTab) return;
    setTabMotion(tabs.indexOf(name) > tabIndex ? 1 : -1);
    setTab(name);
    cardHaptic("selection");
  };
  const notebook = table && me && <>
    <nav className="ui-tabs table-tabs" role="tablist" aria-label="Detective notebook"
      style={{ "--count": tabs.length, "--index": tabIndex } as CSSProperties}>
      <span className="ui-tabs-thumb" aria-hidden="true" />
      {tabs.map((name) => (
        <button key={name} type="button" role="tab" aria-selected={selectedTab === name}
          className={`phone-tab${selectedTab === name ? " active" : ""}${name === "Cluepad" && flight?.direction === "received" ? " table-tab-stamped" : ""}`}
          onClick={() => choose(name)}>
          <Icon name={tabIcons[name]} size={17} />
          <span>{name}</span>
          {name === "Case File" && unread > 0 && selectedTab !== name && <b className="ui-badge" key={unread} aria-label={`${unread} new`}>{unread > 9 ? "9+" : unread}</b>}
        </button>
      ))}
    </nav>
    {selectedTab !== "Turn" && table.status === "active" && <DisproofTicker table={table} viewerId={me.playerId} />}
    <div className="table-phone-content ui-panel" key={selectedTab} role="tabpanel" aria-label={selectedTab}
      style={{ "--dir": tabMotion } as CSSProperties}>
      {selectedTab === "Turn" && table.status === "active" && <TurnActions key={table.turn?.number} me={me} table={table} scanUrl={scanUrl}
        disabled={busy || !online} command={command} suggesterName={suggester?.name} />}
      {selectedTab === "Case File" && <CaseFile events={events} table={table} currentTurn={table.status === "active" ? table.turn?.number : undefined} />}
      {selectedTab === "Cluepad" && <Cluepad me={me} table={table} onSave={(pad) => command({ type: "pad", ...pad })} />}
      {selectedTab === "Notes" && <PrivateNotes me={me} turn={table.turn?.number} onSave={saveNotes} />}
    </div>
  </>;

  // A public pop-up on the main screen: show it here too, but never over a private moment (card flight, disproof stage, Inspector call, sheets).
  const pop = momentsOf(table);
  const privateMoment = !!passageChoice || (!!lostId && lostId !== candleSeen) || !!flight || disproof || !!freshNote || !!reveal || !!handed[0];

  if (returnToJoin) return null;

  if (table && ended) {
    return (
      <PhoneFrame title="Case Closed" suspectId={player?.suspectId} still="end">
        {/* Item 168 (owner): no "investigation has ended / Join a new game" box; Return to phone lobby sits at the bottom. */}
        {table.status === "finished" && <SolvedCase table={table} />}
        {table.status === "finished" && solvedStage !== "envelope" && revealOverlay}
        {solvedStage === "envelope" && <CaseSolvedEnvelope table={table} onDone={finishSolved} />}
        {table.status === "finished" && notebook && <details className="table-phone-revisit">
          <summary className="phone-button secondary">Review notebook</summary>
          {notebook}
        </details>}
      </PhoneFrame>
    );
  }

  return (
    <PhoneFrame suspectId={player?.suspectId} yourTurn={table?.status === "active" && !!ownTurn} still={!table ? "connect" : table.status === "lobby" ? "lobby" : undefined}
      headerAction={<details className="table-game-menu">
        <summary aria-label="Game menu" title="Game menu"><Menu size={20} aria-hidden="true" /></summary>
        <button type="button" className="phone-button secondary" onClick={exitGame}>Exit game</button>
      </details>}
      subtitle={player ? cardNames[player.suspectId] : "Digital table"}>
      {!online && <p className="table-connection" role="status">{view ? "Reconnecting…" : "Connecting to the table…"}</p>}
      {error && <p className="table-error" role="alert">{error}</p>}
      {table?.status === "lobby" && (
        <section className="phone-card phone-stack table-lobby" data-rows={table.players.length > 4 ? 2 : 1}>
          <h2 className="phone-section-title">Waiting for the host to deal<i className="ui-dots" aria-hidden="true"><b /><b /><b /></i></h2>
          <p className="table-lobby-count">{table.players.length} {table.players.length === 1 ? "detective" : "detectives"} at the table</p>
          {/* The detectives as their cards in a lineup, each in their colour (owner item 62). */}
          <ul className="table-lobby-lineup" ref={fitLobbyLineup} style={lobbyGrid(table.players.length)}>{table.players.map((seat, index) => (
            <li key={seat.id} className={seat.id === me?.playerId ? "me" : ""}
              style={{ "--suspect": pawnColors[seat.suspectId], "--i": index } as CSSProperties}>
              <span className="table-join-cardframe"><Card id={seat.suspectId} size="fill" sizes="(min-width: 700px) 120px, 26vw" label="" /></span>
              <strong>{seat.id === me?.playerId ? "You" : seat.name}</strong>
              <small>{cardNames[seat.suspectId]}</small>
            </li>))}
          </ul>
        </section>
      )}
      {turnIn && table?.status === "active" && <section className="phone-card phone-stack table-inspector-call" aria-label="Inspector Brown">
        <h2 className="phone-section-title">Inspector Brown</h2>
        {turnIn.message && <p>{turnIn.message}</p>}
        <p className="table-status" role="status">{turnIn.selectedCardId
          ? `You chose ${cardNames[turnIn.selectedCardId]}. It goes face up on the main screen once everyone has chosen.`
          : "Slide a card up out of your hand, then confirm it."}</p>
      </section>}
      {table && me && table.status !== "lobby" && <>
        {pop.head && needsContinue(pop.head) && table.status === "active" && !privateMoment && (() => {
          const head = table.moments?.[0] as { message?: string; roomId?: string } | undefined;
          return <InspectorSummons key={pop.head.id} momentId={pop.head.id} message={head?.message} roomId={head?.roomId}
            mine={!!turnIn} chosen={!!turnIn?.selectedCardId} />;
        })()}
        {pop.head && needsContinue(pop.head) && table.status === "active" && !privateMoment && <MomentBanner moment={pop.head} waiting={pop.waiting} note={locationNote(pop.head, me.playerId, !!turnIn)}
          disabled={busy || !online} />}
        {banner && player && <div className="ui-turn-banner" role="status" key={banner}
          style={{ "--who": pawnColors[player.suspectId] } as CSSProperties}>
          <Medallion id={player.suspectId} size={48} />
          <span><small>Turn {banner}</small><strong>Your turn</strong></span>
        </div>}
        {notebook}
        <SearchResultSheet code={code} playerId={me.playerId} result={(me as { lastSearch?: Parameters<typeof SearchResultSheet>[0]["result"] }).lastSearch} />
        {dock && <HandDock cards={sortHand(me.hand)} choices={dock.choices} prompt={dock.prompt} verb={dock.verb} note={dock.note}
          push={"push" in dock ? dock.push : undefined} stage={"stage" in dock ? dock.stage : undefined}
          away={away} returning={returning} onChoose={dock.choose} disabled={busy || !online} />}
      </>}
      <Sheet open={!!freshNote} onClose={closeNote} label="Inspector’s note" tone="private" full>
        {lastNote.current && <div className="ui-sheet-body ui-note-reveal">
          <span className="ui-note-art"><CardImg id="inspector" highResolution sizes="(min-width: 700px) 480px, 90vw" alt="" /></span>
          <span className="ui-kicker"><Icon name="lock" size={12} /> Only you · Inspector Brown</span>
          <h3 className="ui-sheet-title">Inspector’s Note {lastNote.current.id.match(/\d+/)?.[0]}</h3>
          <blockquote>{lastNote.current.text}</blockquote>
          <p className="ui-sheet-foot">Filed in your Notes and the Case File.</p>
          <div className="ui-note-actions">
            <button type="button" className="phone-button secondary" onClick={() => { closeNote(); choose("Cluepad"); }}>Open Cluepad</button>
            <button type="button" className="phone-button" onClick={closeNote}>Noted</button>
          </div>
        </div>}
      </Sheet>
      {handed[0] && <HandedItem key={handed[0]} cardId={handed[0]} onDone={handed[1]} fromPassage={handed[2]} />}
      {passagePeek && table && <PassagePeekPicker key={passagePeek.id} table={table} targetIds={passagePeek.targetPlayerIds} busy={busy || !online}
        onConfirm={(targetPlayerId) => { void command({ type: "choose-passage-target", turn: passagePeek.turn, passageId: passagePeek.id, targetPlayerId }); }} />}
      {lostId && lostId !== candleSeen && <DarkCandle momentKey={lostId} onDone={() => setCandleSeen(lostId)} />}
      {revealOverlay}
      {flight && table && <CardTransfer key={`${flight.direction}:${flight.id}`} transfer={flight} settled={flight.settled} onDone={next}
        acknowledgementDisabled={busy || !online}
        onAcknowledge={flight.direction === "received" && flight.kind !== "peek" ? () =>
          command({ type: "ack-shown-card", turn: flight.turn ?? table.turn?.number ?? 1, suggestionId: flight.id })
          : undefined} />}
    </PhoneFrame>
  );
}

export default function TablePlayerPage({ code }: { code: string }) {
  const [token] = useState(() => loadToken("player", code));
  useEffect(() => {
    if (!token) {
      clearTableSeat("player", code);
      returnToPhoneJoin();
    }
  }, [code, token]);
  if (token) return <JoinedTable code={code} token={token} />;
  return null;
}

/** Lobby lineup columns/rows so every detective fits on one screen without scrolling (owner item 107). */
function lobbyGrid(count: number): CSSProperties {
  const n = Math.max(1, count);
  const cols = n <= 4 ? n : n <= 6 ? 3 : n <= 8 ? 4 : 5;
  return { "--cols": cols, "--rows": Math.ceil(n / cols) } as CSSProperties;
}

/** Sizes the lineup cards to the space the list really has (Safari mis-sizes container-query cards). */
const lobbyObservers = new WeakMap<HTMLElement, ResizeObserver>();
function fitLobbyLineup(list: HTMLUListElement | null) {
  if (!list || lobbyObservers.has(list) || typeof ResizeObserver === "undefined") return;
  const fit = () => {
    const style = getComputedStyle(list);
    const cols = Number(style.getPropertyValue("--cols")) || 3;
    const rows = Number(style.getPropertyValue("--rows")) || 1;
    const width = list.clientWidth, height = list.clientHeight - 6;
    if (!width || !height) return;
    const byWidth = (width - (cols - 1) * 10) / cols;
    const byHeight = ((height - (rows - 1) * 14) / rows - 40) * 0.68;
    const next = `${Math.max(36, Math.floor(Math.min(130, byWidth, byHeight)))}px`;
    if (list.style.getPropertyValue("--cardw") !== next) list.style.setProperty("--cardw", next); // no observer loop
  };
  const observer = new ResizeObserver(fit);
  observer.observe(list);
  new MutationObserver(fit).observe(list, { childList: true, attributes: true, attributeFilter: ["style"] });
  lobbyObservers.set(list, observer);
  fit();
}
