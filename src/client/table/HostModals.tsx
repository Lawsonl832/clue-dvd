import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  ArrowRight,
  Bell,
  BookOpen,
  CheckCircle2,
  DoorOpen,
  Eye,
  EyeOff,
  Flame,
  Footprints,
  Gavel,
  Layers,
  MessageSquare,
  Search,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type { MoveEvent } from "../../table/model";
import type { PublicTable } from "./api";
import { Card, Medallion } from "./Card";
import { pawnColors } from "./data";
import { PlayingCardFrame } from "./PublicCards";
import { HostInspectorNotice, HostInspectorSummons } from "./InspectorSummons";
import {
  buildHostTimeline,
  type HostMoment,
  type TimelineEntry,
  type TimelineFilter,
} from "./host-view-model";

function TimelineIcon({ kind }: { kind: TimelineEntry["kind"] }) {
  switch (kind) {
    case "move": return <Footprints size={15} />;
    case "passage": return <DoorOpen size={15} />;
    case "suggestion": return <MessageSquare size={15} />;
    case "butler": return <Bell size={15} />;
    case "inspector": return <Search size={15} />;
    case "accusation": return <Gavel size={15} />;
    case "evidence": return <Layers size={15} />;
    case "opening": return <BookOpen size={15} />;
  }
}

function MomentCrestIcon({ moment }: { moment: HostMoment }) {
  if (moment.kind === "passage") {
    switch (moment.passageOutcome) {
      case "peek": return moment.targetSuspectId ? <Eye size={26} /> : <EyeOff size={26} />;
      case "dropped-evidence": return <Layers size={26} />;
      case "found-item": return <Sparkles size={26} />;
      case "lost": return <Flame size={26} />;
      case "clear":
      default: return <DoorOpen size={26} />;
    }
  }
  switch (moment.kind) {
    case "butler": return <Bell size={26} />;
    case "accusation": return <Gavel size={26} />;
    case "announcement": return <Sparkles size={26} />;
    case "turn-in":
    case "inspector":
    default: return <Search size={26} />;
  }
}

/**
 * Full-screen cinematic announcement stage for Butler testimony, Inspector notices,
 * Inspector turn-in directives, and wrong-accusation verdicts.
 * Uses soft radial vignette scrims with zero hard box edges and unified spring-in motion.
 */
export function HostMomentStage({
  moment,
  code,
  token,
  onMusicPauseChange,
  blocked,
  queuedCount = 0,
  canContinue = true,
  continuing = false,
  onDismiss,
}: {
  moment?: HostMoment;
  code: string;
  token?: string;
  onMusicPauseChange: (paused: boolean) => void;
  blocked: boolean;
  queuedCount?: number;
  canContinue?: boolean;
  continuing?: boolean;
  onDismiss: (id: string) => void;
}) {
  const waiting = moment?.kind === "turn-in";
  const role = moment && !blocked
    ? moment.kind === "butler" ? "butler"
      : moment.kind === "inspector" || moment.kind === "announcement" || moment.kind === "turn-in" ? "inspector"
      : undefined
    : undefined;
  const voiced = Boolean(role);
  const text = moment?.body;
  const momentId = moment?.id;

  useEffect(() => {
    if (!voiced) return;
    onMusicPauseChange(true);
    return () => onMusicPauseChange(false);
  }, [onMusicPauseChange, voiced]);

  useEffect(() => {
    if (!role || !text) return;
    const controller = new AbortController();
    let audio: HTMLAudioElement | undefined;
    let source: string | undefined;
    let utterance: SpeechSynthesisUtterance | undefined;
    const speakLocally = () => {
      if (controller.signal.aborted || utterance || !window.speechSynthesis) return;
      utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-GB";
      window.speechSynthesis.speak(utterance);
    };

    async function narrate() {
      if (!token) {
        speakLocally();
        return;
      }
      try {
        const response = await fetch("/api/tts", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ code, role, text }),
        });
        if (!response.ok) {
          speakLocally();
          return;
        }
        const recording = await response.blob();
        if (controller.signal.aborted) return;
        source = URL.createObjectURL(recording);
        audio = new Audio(source);
        audio.addEventListener("error", speakLocally, { once: true });
        await audio.play();
      } catch {
        speakLocally();
      }
    }
    void narrate();

    return () => {
      controller.abort();
      if (audio) {
        audio.removeEventListener("error", speakLocally);
        audio.pause();
      }
      if (source) URL.revokeObjectURL(source);
      if (utterance) window.speechSynthesis.cancel();
    };
  }, [code, momentId, role, text, token]);

  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  useEffect(() => {
    if (!moment || !waiting || blocked || !canContinue || continuing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        dismissRef.current(moment.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [moment, blocked, canContinue, continuing, waiting]);

  if (!moment || blocked) return null;
  // Item 184 (owner): every Inspector summons, room ones included, takes the whole main screen in the phone's design.
  if (moment.kind === "inspector" || moment.kind === "announcement") {
    return <HostInspectorNotice momentId={moment.id} eyebrow={moment.eyebrow} title={moment.title} body={moment.body} butler={moment.speaker === "butler"} />;
  }
  if (moment.kind === "turn-in") return <HostInspectorSummons momentId={moment.id} message={moment.body} roomId={moment.roomId}
    names={moment.playerNames ?? []} continuing={continuing} canContinue={canContinue} onContinue={() => onDismiss(moment.id)} />;

  const isAlert = moment.tone === "alert";
  const isViolet = moment.tone === "violet";
  const accent = moment.suspectId ? pawnColors[moment.suspectId] : undefined;
  const moreWaiting = Math.max(0, queuedCount - 1);
  const timer = moment.expiresAt && moment.durationMs ? {
    "--host-reading-duration": `${moment.durationMs}ms`,
    "--host-reading-elapsed": `${Math.min(0, moment.expiresAt - Date.now() - moment.durationMs)}ms`,
  } as CSSProperties : undefined;

  return (
    <div
      key={moment.id}
      className={`host-stage-scrim host-stage-tone-${moment.tone}${moment.roomId ? " host-stage-location" : ""}`}
      role={waiting ? "dialog" : "status"}
      aria-modal={waiting && !moment.roomId ? true : undefined}
      aria-label={moment.title}
      data-testid="host-moment-modal"
      onClick={() => {
        if (waiting && !moment.roomId && canContinue && !continuing) onDismiss(moment.id);
      }}
    >
      <div className="host-stage-aura" aria-hidden="true" />
      <div
        className={`host-stage-content${moment.kind === "passage" ? ` host-stage-passage host-stage-passage-${moment.passageOutcome ?? "clear"}` : ""}`}
        style={accent ? { "--suspect-color": accent } as CSSProperties : undefined}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`host-stage-crest${isAlert ? " host-stage-crest-alert" : isViolet ? " host-stage-crest-violet" : ""}`}>
          <MomentCrestIcon moment={moment} />
        </div>

        <span className="host-stage-eyebrow">{moment.eyebrow}</span>
        <h2 className="host-stage-title">{moment.title}</h2>
        <div className="host-stage-divider" aria-hidden="true"><i /><b /><i /></div>

        {moment.art && !moment.roomId && (
          <div className="host-stage-portrait-wrap">
            <img src={moment.art} alt="" className="host-stage-portrait" />
            <div className="host-stage-portrait-feather" aria-hidden="true" />
          </div>
        )}

        {moment.kind === "passage" && (
          <div
            className={`host-passage-showcase host-passage-showcase-${moment.passageOutcome ?? "clear"}`}
            data-testid="host-passage-outcome"
            data-outcome={moment.passageOutcome ?? "clear"}
          >
            {moment.leadQuote && (
              <p className="host-passage-lead" data-testid="host-passage-lead">{moment.leadQuote}</p>
            )}
            <div className="host-passage-stage-row">
              {moment.suspectId && (
                <div className={`host-passage-actor${moment.passageOutcome === "lost" ? " host-passage-actor-lost" : ""}`}>
                  <Medallion id={moment.suspectId} size={moment.targetSuspectId ? 96 : 108} live={moment.passageOutcome !== "lost"} />
                  {moment.playerName && <strong className="host-passage-actor-name">{moment.playerName}</strong>}
                </div>
              )}

              {moment.passageOutcome === "peek" && moment.targetSuspectId && (
                <>
                  <div className="host-passage-bridge" aria-hidden="true">
                    <ArrowRight size={20} className="host-passage-arrow" />
                    <span className="host-passage-card-token host-passage-card-peek">
                      <Card id="back" state="back" size="fill" sizes="84px" label="" />
                      <span className="host-passage-card-badge"><Eye size={15} /></span>
                    </span>
                    <ArrowRight size={20} className="host-passage-arrow" />
                  </div>
                  <div
                    className="host-passage-actor"
                    style={{ "--suspect-color": pawnColors[moment.targetSuspectId] } as CSSProperties}
                  >
                    <Medallion id={moment.targetSuspectId} size={96} />
                    {moment.targetPlayerName && <strong className="host-passage-actor-name">{moment.targetPlayerName}</strong>}
                  </div>
                </>
              )}

              {moment.passageOutcome === "found-item" && (
                <span className="host-passage-card-token host-passage-card-found" aria-hidden="true">
                  <Card id="back" state="back" size="fill" sizes="88px" label="" />
                  <span className="host-passage-card-badge"><Sparkles size={15} /></span>
                </span>
              )}

              {moment.passageOutcome === "dropped-evidence" && (
                <span className="host-passage-card-token host-passage-card-dropped" aria-hidden="true">
                  <Card id="back" state="back" size="fill" sizes="88px" label="" />
                  <span className="host-passage-card-badge"><Layers size={15} /></span>
                </span>
              )}
            </div>
          </div>
        )}

        {moment.kind === "accusation" && (
          <div className="host-verdict-showcase">
            {moment.suspectId && (
              <Medallion id={moment.suspectId} size={120} live />
            )}
            {moment.correctCount !== undefined && (
              <div className="host-verdict-seals" aria-label={`${moment.correctCount} of 4 correct`}>
                {Array.from({ length: 4 }, (_, index) => {
                  const hit = index < (moment.correctCount ?? 0);
                  return (
                    <span
                      key={index}
                      className={`host-verdict-seal${hit ? " host-verdict-seal-hit" : " host-verdict-seal-miss"}`}
                      style={{ "--i": index } as CSSProperties}
                    >
                      {hit ? <CheckCircle2 size={22} /> : <XCircle size={22} />}
                    </span>
                  );
                })}
                <strong className="host-verdict-score">{moment.correctCount} / 4 Correct</strong>
              </div>
            )}
          </div>
        )}

        {moment.scopeLabel && (
          <span className="host-stage-scope-pill">{moment.scopeLabel}</span>
        )}

        <p className="host-stage-body" data-testid="host-moment-body">{moment.body}</p>

        {moment.footerNote && (
          <p className="host-stage-footnote">{moment.footerNote}</p>
        )}

        <div className="host-stage-actions">
          {waiting && <button
            type="button"
            className="host-stage-btn"
            disabled={!canContinue || continuing}
            onClick={() => onDismiss(moment.id)}
            data-testid="host-moment-continue"
            autoFocus
          >
            {continuing ? "Continuing…" : "Continue"}
          </button>}
          {timer && <div className="host-stage-timer" key={moment.id} style={timer} aria-hidden="true"><span /></div>}
          <div className="host-stage-status-row">
            {moreWaiting > 0 && (
              <span className="host-stage-queue-pill" data-testid="host-moment-queue">
                {moreWaiting === 1 ? "1 more waiting" : `${moreWaiting} more waiting`}
              </span>
            )}
            {waiting && !canContinue && (
              <span className="host-stage-viewer-hint">Press Continue on any phone or the host screen</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Full-screen themed Case Log timeline matching the phone's Case File:
 * grouped by turn, filter pills (All, Suggestions, Clues), suspect accents,
 * event type icons, card thumbnails, and face-down disproof badges.
 */
export function HostCaseLogModal({
  open,
  table,
  moves,
  onClose,
}: {
  open: boolean;
  table: PublicTable;
  moves: MoveEvent[];
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<TimelineFilter>("all");

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const groups = buildHostTimeline(table, moves, filter);
  const filters: { id: TimelineFilter; label: string }[] = [
    { id: "all", label: "All Events" },
    { id: "suggestions", label: "Suggestions" },
    { id: "clues", label: "Clues & Evidence" },
  ];

  return (
    <div
      className="host-stage-scrim host-caselog-scrim"
      role="dialog"
      aria-modal="true"
      aria-label="Case Log"
      data-testid="host-caselog-modal"
      onClick={onClose}
    >
      <div className="host-caselog-sheet" onClick={(event) => event.stopPropagation()}>
        <header className="host-caselog-header">
          <div className="host-caselog-title-row">
            <span className="host-caselog-crest"><BookOpen size={22} /></span>
            <div>
              <span className="host-eyebrow">Investigation Timeline</span>
              <h2 className="host-caselog-title">Case Log</h2>
            </div>
            <button
              type="button"
              className="host-caselog-close"
              onClick={onClose}
              aria-label="Close Case Log"
              data-testid="host-caselog-close"
            >
              <X size={20} /> Back to Board
            </button>
          </div>

          <div className="host-caselog-filters" role="tablist" aria-label="Filter case log">
            {filters.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={filter === item.id}
                className={`host-filter-pill${filter === item.id ? " host-filter-pill-active" : ""}`}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </header>

        <div className="host-caselog-body">
          {groups.length === 0 ? (
            <p className="host-caselog-empty">No entries in this view yet.</p>
          ) : (
            groups.map((group) => (
              <section key={group.turn} className="host-timeline-group">
                <div className="host-timeline-turn-header">
                  <span className="host-timeline-diamond" aria-hidden="true" />
                  <h3>{group.label}</h3>
                  <span className="host-timeline-rule" aria-hidden="true" />
                </div>

                <div className="host-timeline-cards">
                  {group.entries.map((entry, idx) => (
                    <article
                      key={entry.id}
                      className={`host-timeline-card host-timeline-kind-${entry.kind}`}
                      style={{
                        "--entry-accent": entry.accent ?? "#f2c230",
                        "--i": Math.min(idx, 6),
                      } as CSSProperties}
                    >
                      <div className="host-timeline-card-head">
                        <div className="host-timeline-card-left">
                          {entry.suspectId ? (
                            <Medallion id={entry.suspectId} size={40} />
                          ) : (
                            <span className="host-timeline-icon-badge">
                              <TimelineIcon kind={entry.kind} />
                            </span>
                          )}
                          <div>
                            <h4>{entry.title}</h4>
                            {entry.subtitle && <span className="host-timeline-sub">{entry.subtitle}</span>}
                          </div>
                        </div>

                        {entry.statusText && (
                          <span className={`host-timeline-status host-timeline-status-${entry.statusTone ?? "muted"}`}>
                            {entry.disprovedPrivately && (
                              <span className="host-mini-cardback" aria-hidden="true">
                                <Card id="back" state="back" size="fill" sizes="24px" label="" />
                              </span>
                            )}
                            {entry.statusText}
                          </span>
                        )}
                      </div>

                      {entry.cardIds && entry.cardIds.length > 0 ? (
                        <div className="host-timeline-thumbs">
                          {entry.cardIds.slice(0, 8).map((cardId) => (
                            <PlayingCardFrame
                              key={cardId}
                              cardId={cardId}
                              sizes="100px"
                              compact
                              className="host-timeline-thumb"
                            />
                          ))}
                          {entry.cardIds.length > 8 && (
                            <span className="host-timeline-more">+{entry.cardIds.length - 8}</span>
                          )}
                        </div>
                      ) : (
                        <p className="host-timeline-body">{entry.body}</p>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
