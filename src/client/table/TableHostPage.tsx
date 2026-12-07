import { useBoardScan } from "./useBoardScan";
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Bot, CheckCircle2, Copy, Flag, RefreshCw, Users, X, XCircle } from "lucide-react";
import type { MoveEvent } from "../../table/model";
import { THEMES } from "../../shared/game-elements";
import { CaseClosed, CaseWinner } from "../components/CaseClosed";
import { CaseSolvedEnvelope, useSolvedStage } from "./CaseSolvedEnvelope";
import { Button } from "../components/ui/button";
import { clearTableSeat, isLiveTable, loadToken, type PublicTable } from "./api";
import { Board } from "./Board";
import { Card, Medallion } from "./Card";
import { HostCaseLogModal, HostMomentStage } from "./HostModals";
import { HostSidebar } from "./HostSidebar";
import { activeHostMoment, type HostMoment } from "./host-view-model";
import { PlayingCardFrame, PublicReveal, usePublicReveals } from "./PublicCards";
import { useInspectorSchedule } from "./useInspectorSchedule";
import { cardImages, cardNames, categories, pawnColors, pickerOrder } from "./data";
import { useTable } from "./useTable";
import { SearchShowcase, type PublicSearch } from "./SearchRoom";
import { PassageWalk } from "./PassageWalk";
import "./host.css";

function HostDisproofSequence({
  table,
  orderedPlayers,
  blocked,
}: {
  table: PublicTable;
  orderedPlayers: PublicTable["players"];
  blocked: boolean;
}) {
  const suggestion = table.suggestion;
  const step = suggestion
    ? (table.currentDisproofStep?.suggestionId === suggestion.id
      ? table.currentDisproofStep
      : suggestion.status === "awaiting-disproof" && suggestion.responderId
        ? ((table.disproofSteps ?? []).find((s) => s.suggestionId === suggestion.id && s.canDisprove) ?? {
            suggestionId: suggestion.id,
            index: (table.disproofSteps ?? []).length,
            playerId: suggestion.responderId,
            canDisprove: true,
          })
        : null)
    : null;
  if (blocked || !suggestion || !step || step.suggestionId !== suggestion.id) return null;

  const suggesterIdx = orderedPlayers.findIndex((p) => p.id === suggestion.playerId);
  const responders = suggesterIdx >= 0
    ? Array.from({ length: Math.max(0, orderedPlayers.length - 1) }, (_, i) => orderedPlayers[(suggesterIdx + 1 + i) % orderedPlayers.length])
    : orderedPlayers.filter((p) => p.id !== suggestion.playerId);
  const stepsByPlayer = new Map(
    (table.disproofSteps ?? [])
      .filter((s) => s.suggestionId === suggestion.id)
      .map((s) => [s.playerId, s]),
  );
  const orderedCards = pickerOrder.flatMap(({ field }) => {
    const id = suggestion.cards[field];
    return id ? [id] : [];
  });
  const playerName = (id: string) => table.players.find((p) => p.id === id)?.name ?? "A detective";
  const activeSeat = table.players.find((p) => p.id === step.playerId);
  const activeAccent = activeSeat ? (activeSeat.suspectId === "S01" ? "#f47785" : pawnColors[activeSeat.suspectId]) : "#f2c230";

  return (
    <div
      className="host-disproof-overlay"
      role="status"
      aria-live="polite"
      data-testid="host-disproof-sequence"
    >
      <p className="table-cutscene-eyebrow">{playerName(suggestion.playerId)}’s Suggestion</p>
      <div className="host-disproof-cards">
        {orderedCards.map((id) => (
          <PlayingCardFrame key={id} cardId={id} sizes="160px" />
        ))}
      </div>
      <div className="table-cutscene-divider" aria-hidden="true"><i /><b /><i /></div>
      <div
        className={`host-disproof-seats${responders.length > 5 ? " host-disproof-seats-crowded" : ""}`}
        style={{ "--seat-cols": Math.ceil(responders.length / 2) } as CSSProperties}
      >
        {responders.map((seat) => {
          const seatStep = stepsByPlayer.get(seat.id);
          const isCurrent = seat.id === step.playerId;
          const seatAccent = seat.suspectId === "S01" ? "#f47785" : pawnColors[seat.suspectId];
          const stateClass = isCurrent
            ? (step.canDisprove ? " host-disproof-seat-active host-disproof-seat-match" : " host-disproof-seat-active")
            : seatStep
              ? (seatStep.canDisprove ? " host-disproof-seat-match" : " host-disproof-seat-passed")
              : " host-disproof-seat-waiting";
          const label = !seatStep ? "—" : seatStep.canDisprove ? "Can prove wrong" : "Cannot disprove";
          return (
            <div
              key={seat.id}
              className={`host-disproof-seat${stateClass}`}
              style={{ "--suspect-color": seatAccent } as CSSProperties}
            >
              <div className="host-disproof-seat-avatar">
                <Medallion id={seat.suspectId} size={isCurrent ? 74 : 58} live={isCurrent} />
                {seatStep && (
                  <span className={`host-disproof-seat-badge${seatStep.canDisprove ? " ok" : " no"}`} aria-hidden="true">
                    {seatStep.canDisprove ? <CheckCircle2 size={18} /> : <XCircle size={18} />}
                  </span>
                )}
              </div>
              <strong className="host-disproof-seat-name">{seat.name}</strong>
              <span className="host-disproof-seat-verdict">{label}</span>
            </div>
          );
        })}
      </div>
      <div
        key={`${step.suggestionId}-${step.index}`}
        className={`host-disproof-banner${step.canDisprove ? " host-disproof-banner-match" : ""}`}
        style={{ "--suspect-color": activeAccent } as CSSProperties}
        data-testid="host-disproof-banner"
      >
        {activeSeat && <Medallion id={activeSeat.suspectId} size={42} live />}
        <div className="host-disproof-banner-copy">
          <strong>
            {step.canDisprove
              ? `${playerName(step.playerId)} can prove ${playerName(suggestion.playerId)} wrong`
              : `${playerName(step.playerId)} cannot disprove`}
          </strong>
          {!step.canDisprove && <span>Passing clockwise around the table…</span>}
        </div>
        {step.canDisprove && (
          <span className="host-disproof-banner-card" aria-hidden="true">
            <Card id="back" state="back" size="fill" sizes="56px" label="" />
          </span>
        )}
      </div>
    </div>
  );
}

function joinLink(code: string) {
  const url = new URL(window.location.href);
  url.hash = `/table/join/${code}`;
  return url.toString();
}

export default function TableHostPage({ code, onMusicPauseChange }: {
  code: string;
  onMusicPauseChange: (paused: boolean) => void;
}) {
  const [token] = useState(() => loadToken("host", code));
  const { view, command, online, move, busy, error, setError, unavailable, wasLive } = useTable(code, token);
  const [copied, setCopied] = useState(false);
  const [playingMove, setPlayingMove] = useState(false);
  const [caseLogOpen, setCaseLogOpen] = useState(false);
  const [moves, setMoves] = useState<MoveEvent[]>([]);
  const [manualMoment, setManualMoment] = useState<HostMoment | undefined>();
  const [continuingMomentId, setContinuingMomentId] = useState<string | null>(null);
  const boardSection = useRef<HTMLElement>(null);
  const table = view?.table;
  const joinCode = table?.code ?? code;
  useEffect(() => setCopied(false), [joinCode]);
  const [solvedStage, finishSolved] = useSolvedStage(code, table);
  // Item 151: the main screen also waits out the accuser's reveal, then plays the same envelope.
  const ended = !!table && !isLiveTable(table) && solvedStage !== "live";
  const returnHome = unavailable || table?.status === "closed" || (ended && !wasLive);
  useEffect(() => {
    if (ended || unavailable) clearTableSeat("host", code, token);
    if (returnHome) window.location.replace("#/");
  }, [code, ended, returnHome, token, unavailable]);
  const solution = table?.revealedSolution;
  const winner = table?.players.find(({ id }) => id === table.winnerPlayerId);
  const { queue, dismiss } = usePublicReveals(table);
  const { moment: queuedMoment, queuedCount } = activeHostMoment(table);
  const activeMoment = queuedMoment ?? manualMoment;
  const isServerMoment = Boolean(queuedMoment);
  const canContinueMoment = !isServerMoment || Boolean(token && online);
  // A queued testimony or bulletin waits while the paced disproof goes around the table (item 54 & 98).
  const disproofRunning = Boolean(
    table?.suggestion && (
      table.currentDisproofStep?.suggestionId === table.suggestion.id ||
      (table.suggestion.status === "awaiting-disproof" && table.suggestion.responderId)
    )
  );

  useEffect(() => {
    if (!move) return;
    setMoves((current) => current.some((item) => item.version === move.version) ? current : [...current, move]);
  }, [move]);

  useEffect(() => {
    if (table?.status !== "active") {
      setCaseLogOpen(false);
      setManualMoment(undefined);
    }
  }, [table?.status]);

  const scanUrl = useBoardScan(code, token, table?.status === "active");
  const themeId = localStorage.getItem(`clue-table-theme:${code}`) ?? "DEV01";
  const theme = THEMES.find(({ id }) => id === themeId);
  const caseTitle = table?.caseSettings?.theme.name ?? theme?.name ?? "Tudor Mansion";
  const orderedPlayers = (() => {
    if (!table) return [];
    const order = table.turnOrder;
    if (!order?.length) return table.players;
    const byId = new Map(table.players.map((seat) => [seat.id, seat]));
    const listed = order.map((id) => byId.get(id)).filter((seat): seat is NonNullable<typeof seat> => Boolean(seat));
    const seen = new Set(listed.map((seat) => seat.id));
    return [...listed, ...table.players.filter((seat) => !seen.has(seat.id))];
  })();
  const requestedTheme = table?.startRequest?.themeId ? THEMES.find(({ id }) => id === table.startRequest?.themeId) : undefined;
  const humanCount = table?.players.filter((seat) => !seat.bot).length ?? 0;
  const canAddBot = Boolean(
    token && online && !busy && table?.status === "lobby" &&
    table.players.length < table.rules.maxPlayers &&
    (humanCount > 0 || table.players.length < table.rules.maxPlayers - 1)
  );
  const canStart = Boolean(
    token && online && !busy && table?.status === "lobby" &&
    table.players.length >= table.rules.minPlayers &&
    humanCount >= 1
  );
  useInspectorSchedule(code, token, table, caseTitle);

  // The board dominates the full height below the compact header on a 1080p TV or desktop monitor.
  useLayoutEffect(() => {
    const section = boardSection.current;
    if (!section) return;
    const measure = () => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      (section.parentElement ?? section).style.setProperty("--table-host-chrome", `${Math.round(top + 28)}px`);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [table?.status]);

  const isLobby = table?.status === "lobby";
  const firstHumanId = table?.leadPlayerId ?? table?.players.find((seat) => !seat.bot)?.id;
  const lobbyHint = !table
    ? ""
    : table.players.length < table.rules.minPlayers
      ? `At least ${table.rules.minPlayers} detectives needed to begin (up to ${table.rules.maxPlayers})`
      : humanCount === 0
        ? "Join from at least one phone to begin"
        : table.players.length < table.rules.maxPlayers
          ? `Ready to begin — more detectives can still join (up to ${table.rules.maxPlayers})`
          : `All ${table.rules.maxPlayers} detectives assembled — ready to begin`;

  if (returnHome) return null;

  if (table && isLobby) {
    return (
      <div className="lobby-page table-host-lobby">
        <header className="lobby-header">
          <div className="lobby-header-inner">
            <div className="lobby-header-corner lobby-header-corner-tl" />
            <div className="lobby-header-corner lobby-header-corner-tr" />
            <div className="lobby-header-deco-line" />
            <div className="lobby-header-content">
              <div className="lobby-header-top-row">
                <a href="#/" className="lobby-back-button">
                  &larr; Return to Investigations
                </a>
                <div className="lobby-header-title-wrap">
                  <span className="lobby-header-label">Detective Assembly</span>
                  <h1 className="lobby-header-title">Phone Lobby</h1>
                </div>
                <div className="lobby-header-spacer" aria-hidden="true" />
              </div>
              <div className="lobby-header-divider">
                <span className="lobby-header-divider-line" />
                <span className="lobby-header-divider-diamond" />
                <span className="lobby-header-divider-line" />
              </div>
              <p className="lobby-header-subtitle">
                {caseTitle} &bull; Summon your fellow investigators
              </p>
            </div>
          </div>
        </header>

        <main className="lobby-main">
          {error && <p className="table-error" role="alert">{error}</p>}
          {!online && <p className="table-connection" role="status">{view ? "Reconnecting…" : "Connecting to the table…"}</p>}
          <div className="lobby-active">
            <section className="lobby-code-section">
              <div className="lobby-code-card">
                <div className="lobby-code-header">
                  <span className="lobby-code-label">Secret Access Code</span>
                </div>

                <div className="lobby-code-display">
                  <div className="lobby-code-corners">
                    <span className="lobby-code-corner lobby-code-corner-tl" />
                    <span className="lobby-code-corner lobby-code-corner-tr" />
                    <span className="lobby-code-corner lobby-code-corner-bl" />
                    <span className="lobby-code-corner lobby-code-corner-br" />
                  </div>
                  <span className="lobby-code-value table-lobby-code-value" data-testid="table-code">{joinCode}</span>
                </div>

                <div className="lobby-code-instructions">
                  <div className="lobby-code-url">
                    <span className="lobby-code-url-label">Visit</span>
                    <a className="lobby-code-url-value table-lobby-url" href={joinLink(joinCode)}>
                      {joinLink(joinCode)}
                    </a>
                  </div>
                  <p className="lobby-code-hint">
                    Detectives enter this code on their phones to join
                  </p>
                </div>

                <div className="lobby-code-actions">
                  <button
                    type="button"
                    className="lobby-action-button"
                    onClick={async () => {
                      try { await navigator.clipboard.writeText(joinLink(joinCode)); setCopied(true); }
                      catch { setError("Use the join link shown in the lobby."); }
                    }}
                  >
                    <Copy className="w-4 h-4" />
                    {copied ? "Link Copied" : "Copy Link"}
                  </button>
                  {token && (
                    <button
                      type="button"
                      disabled={busy || !online}
                      className="lobby-action-button"
                      onClick={() => { void command({ type: "rotate-code" }); }}
                    >
                      <RefreshCw className="w-4 h-4" />
                      New Join Code
                    </button>
                  )}
                  {token && (
                    <button
                      type="button"
                      disabled={busy || !online}
                      className="lobby-action-button lobby-action-button-danger"
                      onClick={() => {
                        if (window.confirm("End the game for all detectives?")) void command({ type: "close" });
                      }}
                    >
                      <X className="w-4 h-4" />
                      End game
                    </button>
                  )}
                </div>
              </div>
            </section>

            <section className={`lobby-detectives-section${canStart ? " host-lobby-ready" : ""}`}>
              <div className="lobby-detectives-header">
                <div className="lobby-detectives-divider">
                  <span className="lobby-detectives-divider-line" />
                  <span className="lobby-detectives-divider-text">
                    {table.players.length > 0
                      ? `Assembled Detectives · ${table.players.length}`
                      : "Assembled Detectives"}
                  </span>
                  <span className="lobby-detectives-divider-line" />
                </div>
                <p className="lobby-detectives-hint">{lobbyHint}</p>
                {canStart && (
                  <span className="host-ready-pill" data-testid="lobby-ready-pill">
                    <span className="host-ready-dot" aria-hidden="true" />
                    Ready to Investigate
                  </span>
                )}
              </div>

              {table.players.length === 0 ? (
                <div className="lobby-waiting">
                  <div className="lobby-waiting-dots">
                    <span />
                    <span />
                    <span />
                  </div>
                  <p>Awaiting detectives...</p>
                </div>
              ) : (
                <div className={`host-lobby-lineup${table.players.length > 5 ? " host-lobby-lineup-dense" : table.players.length <= 3 ? " host-lobby-lineup-hero" : ""}`}>
                  {table.players.map((seat, seatIndex) => {
                    const cardSizes = table.players.length <= 3 ? "280px" : table.players.length <= 5 ? "220px" : "190px";
                    return (
                      <div
                        key={seat.id}
                        className={`host-lobby-tile${seat.bot ? " host-lobby-tile-bot" : ""}`}
                        style={{ "--suspect-color": pawnColors[seat.suspectId], "--seat-index": seatIndex } as CSSProperties}
                        aria-label={`${seat.name}, ${cardNames[seat.suspectId]}`}
                      >
                        {seat.id === firstHumanId && (
                          <span className="host-lobby-crest-badge host-lobby-lead-badge">Lead</span>
                        )}
                        {seat.bot && (
                          <span className="host-lobby-crest-badge host-lobby-bot-badge">
                            <Bot size={11} /> Bot
                          </span>
                        )}
                        {seat.bot && token && (
                          <button
                            type="button"
                            className="host-lobby-remove-x"
                            disabled={busy || !online}
                            aria-label={`Remove ${seat.name}`}
                            title={`Remove ${seat.name}`}
                            onClick={() => { void command({ type: "remove-bot", playerId: seat.id }); }}
                          >
                            <X size={14} />
                          </button>
                        )}
                        <div className="host-lobby-card-frame">
                          <Card id={seat.suspectId} size="fill" sizes={cardSizes} label="" />
                        </div>
                        <div className="host-lobby-plate">
                          <span className="host-lobby-name">
                            {seat.bot ? <Bot className="w-4 h-4 shrink-0" /> : <Users className="w-4 h-4 shrink-0" />}
                            <span className="truncate">{seat.name}</span>
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {requestedTheme && (
                <p className="table-lobby-request" role="status">
                  Lead detective requested: <strong>{requestedTheme.name}</strong>
                </p>
              )}

              {token && (
                <div className="table-lobby-controls">
                  <Button
                    variant="outline"
                    disabled={!canAddBot}
                    onClick={() => { void command({ type: "add-bot" }); }}
                  >
                    <Bot size={16} /> Add bot
                  </Button>
                  <Button
                    className={canStart ? "host-lobby-start-ready" : undefined}
                    disabled={!canStart}
                    onClick={() => { void command({ type: "start", themeId }); }}
                  >
                    {busy ? "Preparing the case…" : "Deal and Begin"}
                  </Button>
                </div>
              )}
            </section>
          </div>
        </main>

        <footer className="lobby-footer">
          <div className="lobby-footer-deco">
            <span className="lobby-footer-deco-line" />
            <span className="lobby-footer-deco-diamond" />
            <span className="lobby-footer-deco-line" />
          </div>
          <p className="lobby-footer-text">Tudor Mansion &bull; 1926</p>
        </footer>
      </div>
    );
  }

  return (
    <div className={`game-page table-host${ended ? " table-host-ended" : ""}`}>
      <header className="game-header lux-hostbar">
        <div className="lux-hostbar-brand">
          <img src="/images/theme/app-icon-160.webp" alt="" width={44} height={44} />
          <div className="game-header-theme">
            <span className="game-header-theme-label">❖ {ended ? "Case File" : "Digital Table"}</span>
            <h1 className="game-header-theme-name">{caseTitle}</h1>
          </div>
        </div>
        <div className="lux-hostbar-center">
          {!ended && <div className="table-code"><span>Join code</span><strong data-testid="table-code">{joinCode}</strong></div>}
          <span className={`lux-hostbar-status lux-hostbar-status-${table?.status === "active" ? "live" : winner ? "solved" : "idle"}`}>
            {table?.status === "active" && <span className="lux-live-dot" aria-hidden="true" />}
            {table?.status === "active" ? `In progress${table.turn ? ` · Turn ${table.turn.number}` : ""}`
              : winner ? "Solved" : ended ? "Closed" : table?.status ?? "Connecting"}
          </span>
        </div>
        {!ended && <div className="lux-hostbar-actions">
          {token && table?.status === "active" && <Button variant="outline" disabled={busy}
            onClick={() => {
              if (window.confirm("End the game for all detectives?")) void command({ type: "close" });
            }}><Flag size={16} /> End game</Button>}
          <Button variant="outline" asChild><a href="#/"><ArrowLeft size={16} /> Cases</a></Button>
        </div>}
        {ended && winner && <div className="lux-hostbar-winner"><CaseWinner name={winner.name} /></div>}
      </header>
      {error && <p className="table-error" role="alert">{error}</p>}
      {!online && <p className="table-connection" role="status">{view ? "Reconnecting…" : "Connecting to the table…"}</p>}
      {solvedStage === "envelope" && table && <CaseSolvedEnvelope table={table} onDone={finishSolved} />}
      {ended && <CaseClosed cards={solution ? categories.map(({ field, label }) => ({
        label: label.toUpperCase(), value: cardNames[solution[field]], imageSrc: cardImages[solution[field]],
      })) : []} closing={table.closing} onReturn={() => { window.location.hash = "/"; }} returnLabel="Return to Investigations" />}
      {table && !ended && <div className="table-host-layout">
        <section className="phone-card table-host-board" aria-label="Mansion board" ref={boardSection}>
          <Board table={table} showTurnInSpotlight scanUrl={scanUrl} move={move} onCinemaChange={setPlayingMove} />
          <PublicReveal table={table} blocked={playingMove} showing={queue[0]} dismiss={dismiss} />
          <HostDisproofSequence table={table} orderedPlayers={orderedPlayers} blocked={playingMove || Boolean(queue[0])} />
        </section>
        <HostSidebar
          table={table}
          latestMove={moves.length ? moves[moves.length - 1] : null}
          moves={moves}
          orderedPlayers={orderedPlayers}
          pendingReveals={queue}
          onOpenCaseLog={() => setCaseLogOpen(true)}
          onOpenTurnIn={table.turnIn && !queuedMoment ? () => setManualMoment({
            id: `manual-turnin-${table.turnIn!.id}`,
            kind: "turn-in",
            eyebrow: "Scotland Yard · Interruption",
            title: "Inspector Brown",
            body: table.turnIn!.message,
            art: "/images/ui/Inspector Calling.png",
            tone: "gold",
            roomId: table.turnIn!.roomId,
            scopeLabel: table.turnIn!.roomId ? cardNames[table.turnIn!.roomId] : table.turnIn!.scope === "most-cards" ? "Most Cards" : "All Detectives",
            footerNote: "Detectives are choosing a card on their phones.",
          }) : undefined}
        />
      </div>}
      {table && !ended && (() => {
        // Item 176: someone stepped into a secret passage; walk down it before the outcome shows.
        const walk = (table as { passageWalk?: { id: string; playerId: string; turn: number } | null }).passageWalk;
        if (!walk || walk.turn !== table.turn?.number) return null;
        return <PassageWalk key={walk.id} id={walk.id} name={table.players.find(({ id }) => id === walk.playerId)?.name} />;
      })()}
      {table && !ended && (() => {
        // Item 172: Search the Room plays here for the whole table; the searcher answers on their phone.
        const search = (table as { search?: PublicSearch | null }).search;
        if (!search) return null;
        return <SearchShowcase key={`${search.playerId}-${search.sceneId}-${table.turn?.number}`} search={search}
          name={table.players.find(({ id }) => id === search.playerId)?.name ?? "A detective"} />;
      })()}
      {table && !ended && (
        <>
          <HostMomentStage
            moment={activeMoment}
            code={joinCode}
            token={token}
            onMusicPauseChange={onMusicPauseChange}
            blocked={playingMove || Boolean(queue[0]) || disproofRunning}
            queuedCount={isServerMoment ? queuedCount : 0}
            canContinue={canContinueMoment}
            continuing={Boolean(isServerMoment && activeMoment && continuingMomentId === activeMoment.id)}
            onDismiss={(id) => {
              if (!isServerMoment && manualMoment?.id === id) {
                setManualMoment(undefined);
                return;
              }
              if (!token || continuingMomentId === id) return;
              setContinuingMomentId(id);
              void command({ type: "continue-moment", momentId: id }).finally(() => {
                setContinuingMomentId((current) => (current === id ? null : current));
              });
            }}
          />
          <HostCaseLogModal
            open={caseLogOpen}
            table={table}
            moves={moves}
            onClose={() => setCaseLogOpen(false)}
          />
        </>
      )}
    </div>
  );
}
