import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  Bell,
  BookOpen,
  CheckCircle2,
  DoorOpen,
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
import {
  buildHostTimeline,
  momentReadMs,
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

function MomentCrestIcon({ kind }: { kind: HostMoment["kind"] }) {
  switch (kind) {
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
  blocked,
  onDismiss,
}: {
  moment?: HostMoment;
  blocked: boolean;
  onDismiss: (id: string) => void;
}) {
  // The host re-renders on every table update; keep the latest callback without restarting the reading timer.
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;
  // Reading time adds up across interruptions (a move cutscene or the paced disproof hides the moment),
  // so a testimony is not shown again and again for the rest of the case.
  const shownMs = useRef(new Map<string, number>());
  useEffect(() => {
    if (!moment || blocked) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        dismissRef.current(moment.id);
      }
    };
    window.addEventListener("keydown", onKey);
    // Continue by itself after a reading time so the board is never covered for the rest of the case.
    const startedAt = Date.now();
    const already = shownMs.current.get(moment.id) ?? 0;
    const timer = window.setTimeout(() => dismissRef.current(moment.id), Math.max(2500, momentReadMs(moment) - already));
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(timer);
      shownMs.current.set(moment.id, already + Date.now() - startedAt);
    };
  }, [moment, blocked]);

  if (!moment || blocked) return null;

  const isAlert = moment.tone === "alert";
  const isViolet = moment.tone === "violet";
  const accent = moment.suspectId ? pawnColors[moment.suspectId] : undefined;

  return (
    <div
      key={moment.id}
      className={`host-stage-scrim host-stage-tone-${moment.tone}`}
      role="dialog"
      aria-modal="true"
      aria-label={moment.title}
      data-testid="host-moment-modal"
      onClick={() => onDismiss(moment.id)}
    >
      <div className="host-stage-aura" aria-hidden="true" />
      <div
        className="host-stage-content"
        style={accent ? { "--suspect-color": accent } as CSSProperties : undefined}
        onClick={(event) => event.stopPropagation()}
      >
        <div className={`host-stage-crest${isAlert ? " host-stage-crest-alert" : isViolet ? " host-stage-crest-violet" : ""}`}>
          <MomentCrestIcon kind={moment.kind} />
        </div>

        <span className="host-stage-eyebrow">{moment.eyebrow}</span>
        <h2 className="host-stage-title">{moment.title}</h2>
        <div className="host-stage-divider" aria-hidden="true"><i /><b /><i /></div>

        {moment.art && (
          <div className="host-stage-portrait-wrap">
            <img src={moment.art} alt="" className="host-stage-portrait" />
            <div className="host-stage-portrait-feather" aria-hidden="true" />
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
          <button
            type="button"
            className="host-stage-btn"
            onClick={() => onDismiss(moment.id)}
            data-testid="host-moment-continue"
            style={(() => {
              const total = momentReadMs(moment);
              const left = Math.max(2500, total - (shownMs.current.get(moment.id) ?? 0));
              return { "--moment-read": `${left}ms`, "--moment-from": Math.min(1, left / total) } as CSSProperties;
            })()}
            autoFocus
          >
            {moment.kind === "turn-in" ? "View Board" : "Continue"}
            <span className="host-stage-btn-timer" aria-hidden="true" />
          </button>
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
                        "--entry-accent": entry.accent ?? "#d4af37",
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
