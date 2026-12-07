import type { MoveEvent, PublicMoment } from "../../table/model";
import type { PassageOutcome } from "../../table/passage";
import type { PublicTable } from "./api";
import { BUTLER_ART, pickArt } from "./character-art";
import { cardNames, categories, pawnColors } from "./data";

export type ActionIconKind =
  | "move"
  | "passage"
  | "action"
  | "suggestion"
  | "disproved"
  | "observation"
  | "accusation"
  | "butler"
  | "inspector"
  | "complete";

export interface NowPlayingState {
  turnNumber: number;
  suspectId: string;
  suspectName: string;
  playerName: string;
  roomId: string;
  roomName: string;
  accent: string;
  icon: ActionIconKind;
  phaseLabel: string;
  narration: string;
  isBot: boolean;
}

export type TimelineFilter = "all" | "suggestions" | "clues";

export type TimelineEventKind =
  | "move"
  | "passage"
  | "suggestion"
  | "butler"
  | "inspector"
  | "accusation"
  | "evidence"
  | "opening";

export interface TimelineEntry {
  id: string;
  turn: number;
  kind: TimelineEventKind;
  title: string;
  subtitle?: string;
  body: string;
  statusText?: string;
  statusTone?: "gold" | "success" | "alert" | "muted";
  suspectId?: string;
  accent?: string;
  cardIds?: string[];
  disprovedPrivately?: boolean;
}

export interface TimelineGroup {
  turn: number;
  label: string;
  entries: TimelineEntry[];
}

export interface HostMoment {
  id: string;
  kind: "butler" | "inspector" | "announcement" | "accusation" | "turn-in" | "suggestion" | "passage" | "search";
  /** Item 173: the room, the proof box and the verdict for a Search the Room result. */
  search?: { sceneId: string; box: [number, number, number, number]; correct: boolean };
  /** Item 187: who delivers an announcement (picks the portrait). */
  speaker?: "butler" | "inspector";
  /** Item 184: the detectives a room summons calls on. */
  playerNames?: string[];
  expiresAt?: number | null;
  durationMs?: number | null;
  roomId?: string;
  eyebrow: string;
  title: string;
  body: string;
  art?: string;
  tone: "gold" | "alert" | "violet";
  suspectId?: string;
  playerName?: string;
  targetSuspectId?: string;
  targetPlayerName?: string;
  passageOutcome?: PassageOutcome;
  leadQuote?: string;
  correctCount?: number;
  surrenderCount?: number;
  scopeLabel?: string;
  footerNote?: string;
}

function suspectAccent(suspectId: string | undefined): string {
  if (!suspectId) return "#f2c230";
  return suspectId === "S01" ? "#f47785" : (pawnColors[suspectId] ?? "#f2c230");
}

function orderedSuggestionCards(cards: Record<string, string | undefined>): string[] {
  return categories
    .map(({ field }) => cards[field])
    .filter((id): id is string => Boolean(id));
}

export function formatLiveNarration(
  table: PublicTable,
  latestMove: MoveEvent | null,
): NowPlayingState | null {
  const turn = table.turn;
  const active = table.players.find(({ id }) => id === turn?.playerId);
  if (!turn || !active) return null;

  const suspectName = cardNames[active.suspectId] ?? active.name;
  const roomId = table.positions[active.suspectId] ?? "SPECIAL01";
  const roomName = cardNames[roomId] ?? "Tudor Mansion";
  const playerName = (id: string | null | undefined) =>
    table.players.find((p) => p.id === id)?.name ?? "A detective";

  const activeSuggestion = table.suggestion && (
    table.suggestion.status === "awaiting-disproof" ||
    table.suggestion.turn === turn.number ||
    (table.suggestion.turn === turn.number - 1 && turn.phase === "move")
  ) ? table.suggestion : null;

  const recentMove = latestMove && latestMove.turn === turn.number && latestMove.playerId === active.id
    ? latestMove
    : null;

  let icon: ActionIconKind = "move";
  let phaseLabel = "On the Move";
  let narration = active.bot
    ? `${suspectName} is choosing a destination…`
    : `${suspectName} is choosing a room on their phone…`;

  if (table.turnIn) {
    icon = "inspector";
    phaseLabel = "Inspector Brown";
    narration = "Detectives are selecting a card for the Evidence Room…";
  } else if (turn.phase === "disprove" && activeSuggestion) {
    const activeStep = table.currentDisproofStep && table.currentDisproofStep.suggestionId === activeSuggestion.id
      ? table.currentDisproofStep
      : null;
    if (activeStep) {
      const stepPlayer = table.players.find((p) => p.id === activeStep.playerId);
      const stepName = stepPlayer?.name ?? "A detective";
      icon = activeStep.canDisprove ? "disproved" : "suggestion";
      phaseLabel = activeStep.canDisprove ? "Can Prove Wrong" : "Checking Table";
      narration = activeStep.canDisprove
        ? `${stepName} can prove ${playerName(activeSuggestion.playerId)} wrong.`
        : `${stepName} cannot disprove…`;
    } else {
      const responder = table.players.find((p) => p.id === activeSuggestion.responderId);
      icon = responder ? "disproved" : "suggestion";
      phaseLabel = responder ? "Can Prove Wrong" : "Checking Table";
      narration = responder
        ? `${responder.name} can prove ${playerName(activeSuggestion.playerId)} wrong.`
        : "Checking detectives around the table…";
    }
  } else if (turn.phase === "observation") {
    icon = "observation";
    phaseLabel = "Observation";
    narration = `${suspectName} is searching the ${roomName}…`;
  } else if (turn.phase === "surrender") {
    icon = "accusation";
    phaseLabel = "Evidence Surrender";
    narration = `${suspectName} surrenders cards to the Evidence Room…`;
  } else if (turn.phase === "complete") {
    if (activeSuggestion?.status === "disproved") {
      icon = "disproved";
      phaseLabel = "Disproved Privately";
      narration = `${playerName(activeSuggestion.responderId)} showed ${suspectName} a card in secret.`;
    } else if (activeSuggestion?.status === "undisproved") {
      icon = "suggestion";
      phaseLabel = "Unchallenged";
      narration = `No one could disprove ${suspectName}’s suggestion.`;
    } else {
      icon = "complete";
      phaseLabel = "Turn Complete";
      narration = `${suspectName} wraps up in the ${roomName}…`;
    }
  } else if (turn.phase === "action") {
    if (recentMove?.via === "secret-passage") {
      icon = "passage";
      phaseLabel = "Secret Passage";
      narration = `${suspectName} slips through the secret passage to the ${roomName}…`;
    } else if (recentMove) {
      icon = "action";
      phaseLabel = "Investigating";
      narration = `${suspectName} heads to the ${roomName}…`;
    } else {
      icon = "action";
      phaseLabel = "Investigating";
      narration = `${suspectName} investigates the ${roomName}…`;
    }
  }

  return {
    turnNumber: turn.number,
    suspectId: active.suspectId,
    suspectName,
    playerName: active.name,
    roomId,
    roomName,
    accent: suspectAccent(active.suspectId),
    icon,
    phaseLabel,
    narration,
    isBot: Boolean(active.bot),
  };
}

export function buildHostTimeline(
  table: PublicTable,
  moves: MoveEvent[] = [],
  filter: TimelineFilter = "all",
): TimelineGroup[] {
  const entries: TimelineEntry[] = [];
  const playerById = new Map(table.players.map((p) => [p.id, p]));
  const nameOf = (id: string | null | undefined) => (id ? playerById.get(id)?.name : undefined) ?? "A detective";

  for (const item of table.announcements ?? []) {
    const title = item.type === "unlock_rooms"
      ? "Rooms Unlocked"
      : item.type === "dramatic_event"
        ? "Manor Development"
        : "Inspector Brown";
    entries.push({
      id: `ann-${item.id}`,
      turn: item.turn,
      kind: "inspector",
      title,
      body: item.message,
      accent: "#f2c230",
    });
  }

  for (const clue of table.butlerHistory ?? (table.lastButlerClue ? [table.lastButlerClue] : [])) {
    entries.push({
      id: `butler-${clue.turn}`,
      turn: clue.turn,
      kind: "butler",
      title: "Ashe’s Testimony",
      body: clue.text,
      accent: "#ffd966",
    });
  }

  const seenTurnIns = new Set<string>();
  const turnIns = [...(table.turnInHistory ?? []), ...(table.turnIn ? [table.turnIn] : []), ...(table.lastTurnIn ? [table.lastTurnIn] : [])];
  for (const notice of turnIns) {
    if (seenTurnIns.has(notice.id)) continue;
    seenTurnIns.add(notice.id);
    entries.push({
      id: `turnin-${notice.id}`,
      turn: notice.turn,
      kind: "inspector",
      title: "Inspector Brown · Turn-In",
      body: notice.message,
      statusText: notice.scope === "most-cards" ? "Most cards" : "All detectives",
      statusTone: "gold",
      accent: "#f2c230",
    });
  }

  for (const acc of table.accusationHistory ?? []) {
    const seat = playerById.get(acc.playerId);
    entries.push({
      id: `acc-${acc.turn}-${acc.playerId}`,
      turn: acc.turn,
      kind: "accusation",
      title: acc.correct ? "Case Solved" : "Incorrect Accusation",
      subtitle: seat ? `${seat.name} · ${cardNames[seat.suspectId] ?? ""}` : nameOf(acc.playerId),
      body: acc.correct
        ? `${nameOf(acc.playerId)} solved the mystery.`
        : `${nameOf(acc.playerId)} missed the mark${acc.correctCount !== undefined ? ` (${acc.correctCount} of 4 correct)` : ""}.`,
      statusText: acc.correct ? "4 / 4 Correct" : acc.correctCount !== undefined ? `${acc.correctCount} / 4 Correct` : "Incorrect",
      statusTone: acc.correct ? "success" : "alert",
      suspectId: seat?.suspectId,
      accent: acc.correct ? "#4ca978" : "#d96b6b",
    });
  }

  const seenSuggestions = new Set<string>();
  const allSuggestions = [
    ...(table.suggestion ? [table.suggestion] : []),
    ...(table.suggestionHistory ?? []),
  ];
  for (const s of allSuggestions) {
    if (seenSuggestions.has(s.id)) continue;
    seenSuggestions.add(s.id);
    const seat = playerById.get(s.playerId);
    const cards = orderedSuggestionCards(s.cards);
    const responder = nameOf(s.responderId);
    const statusText = s.status === "awaiting-disproof"
      ? (s.responderId ? `${responder} can prove ${nameOf(s.playerId)} wrong` : "Checking table")
      : s.status === "disproved"
        ? `Disproved privately by ${responder}`
        : "Undisproved";
    entries.push({
      id: `sug-${s.id}`,
      turn: s.turn ?? table.turn?.number ?? 0,
      kind: "suggestion",
      title: `${nameOf(s.playerId)}’s Suggestion`,
      subtitle: seat ? cardNames[seat.suspectId] : undefined,
      body: cards.map((id) => cardNames[id] ?? id).join(" · "),
      statusText,
      statusTone: s.status === "disproved" ? "gold" : s.status === "undisproved" ? "success" : "muted",
      suspectId: seat?.suspectId,
      accent: suspectAccent(seat?.suspectId),
      cardIds: cards,
      disprovedPrivately: s.status === "disproved",
    });
  }

  for (const ev of table.publicCardEvents ?? []) {
    if (!ev.cards.length) continue;
    const names = [...new Set(ev.cards.map(({ playerId }) => playerId ? nameOf(playerId) : null).filter(Boolean))];
    const caption = ev.type === "deal-leftovers"
      ? "Left over from the deal"
      : ev.type === "surrender"
        ? `Surrendered by ${names.join(", ") || "a detective"}`
        : ev.type === "long-game-turn-in"
          ? "Turned in for Inspector Brown"
          : ev.type === "passage-drop"
            ? `Dropped in the secret passage by ${names.join(", ") || "a detective"}`
            : "Placed in the Evidence Room";
    entries.push({
      id: `ev-${ev.id}`,
      turn: ev.turn,
      kind: "evidence",
      title: "Evidence Room · Face Up",
      subtitle: caption,
      body: ev.cards.map(({ cardId }) => cardNames[cardId] ?? cardId).join(" · "),
      cardIds: ev.cards.map(({ cardId }) => cardId),
      accent: "#f2c230",
    });
  }

  for (const m of moves) {
    const seat = playerById.get(m.playerId);
    const suspect = cardNames[m.suspectId] ?? "Detective";
    const from = cardNames[m.fromRoomId] ?? m.fromRoomId;
    const to = cardNames[m.toRoomId] ?? m.toRoomId;
    const isPassage = m.via === "secret-passage";
    entries.push({
      id: `move-${m.version}`,
      turn: m.turn,
      kind: isPassage ? "passage" : "move",
      title: isPassage ? "Secret Passage" : `${suspect} Moved`,
      subtitle: seat?.name,
      body: isPassage ? `${suspect} slipped from ${from} to ${to}.` : `${suspect} walked from ${from} to ${to}.`,
      suspectId: m.suspectId,
      accent: isPassage ? "#c598e6" : suspectAccent(m.suspectId),
    });
  }

  if (table.opening) {
    entries.push({
      id: "opening",
      turn: 0,
      kind: "opening",
      title: "Case Opening",
      body: table.opening,
      accent: "#f2c230",
    });
  }

  const filtered = entries.filter((entry) => {
    if (filter === "all") return true;
    if (filter === "suggestions") return entry.kind === "suggestion" || entry.kind === "accusation";
    return entry.kind === "butler" || entry.kind === "inspector" || entry.kind === "evidence";
  });

  const byTurn = new Map<number, TimelineEntry[]>();
  for (const entry of filtered) {
    const bucket = byTurn.get(entry.turn) ?? [];
    bucket.push(entry);
    byTurn.set(entry.turn, bucket);
  }

  return [...byTurn.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([turn, groupEntries]) => ({
      turn,
      label: turn <= 0 ? "Case Setup" : `Turn ${turn}`,
      entries: groupEntries,
    }));
}

/**
 * Maps a server-owned public moment entry to the web host's full-screen stage view model.
 */
export function toHostMoment(
  moment: PublicMoment & { expiresAt?: number | null; durationMs?: number | null },
  table: PublicTable,
): HostMoment {
  const timing = { expiresAt: moment.expiresAt, durationMs: moment.durationMs };
  switch (moment.kind) {
    case "search": {
      const name = table.players.find(({ id }) => id === moment.playerId)?.name ?? "A detective";
      return {
        id: moment.id, kind: "search", ...timing, eyebrow: "Search the room",
        title: moment.correct ? `${name} got it right` : `${name} got it wrong`,
        body: moment.correct ? "Well spotted. Only they know what they saw." : "The room keeps its secrets.", tone: moment.correct ? "gold" : "alert",
        suspectId: moment.suspectId, playerName: name,
        search: { sceneId: moment.sceneId, box: moment.box, correct: moment.correct },
      };
    }
    case "suggestion":
      return {
        ...timing, id: moment.id, kind: "suggestion", eyebrow: `Turn ${moment.turn}`,
        title: moment.title, body: moment.message, tone: "gold",
      };
    case "butler":
      return {
        ...timing,
        id: moment.id,
        kind: "butler",
        eyebrow: moment.turn > 0 ? `Turn ${moment.turn} · Testimony` : "Ashe’s Testimony",
        title: moment.title,
        body: moment.message,
        art: pickArt(BUTLER_ART, moment.id),
        tone: "gold",
      };
    case "announcement":
      return {
        ...timing,
        id: moment.id,
        kind: "announcement",
        speaker: moment.announcementType === "butler_ready" ? "butler" : "inspector",
        eyebrow: moment.turn > 0 ? `Turn ${moment.turn} · Official Notice` : "Official Notice",
        title: moment.title,
        body: moment.message,
        art: "/images/ui/Inspector screen.png",
        tone: moment.announcementType === "dramatic_event" ? "violet" : "gold",
      };
    case "inspector":
      return {
        ...timing,
        id: moment.id,
        kind: "inspector",
        eyebrow: "Scotland Yard Bulletin",
        title: moment.title,
        body: moment.message,
        art: "/images/ui/Inspector screen.png",
        tone: "gold",
      };
    case "turn-in":
      return {
        ...timing,
        id: moment.id,
        kind: "turn-in",
        eyebrow: "Scotland Yard · Interruption",
        title: moment.title,
        body: moment.message,
        art: "/images/ui/Inspector Calling.png",
        tone: "gold",
        roomId: moment.roomId,
        scopeLabel: moment.roomId ? (cardNames[moment.roomId] ?? moment.roomId) : moment.scope === "most-cards" ? "Most Cards" : "All Detectives",
        footerNote: "Detectives are choosing a card on their phones.",
        playerNames: (moment.playerIds ?? []).map((id) => table.players.find((seat) => seat.id === id)?.name ?? "A detective"),
      };
    case "accusation": {
      const seat = table.players.find((p) => p.id === moment.playerId);
      return {
        ...timing,
        id: moment.id,
        kind: "accusation",
        eyebrow: moment.turn > 0 ? `Turn ${moment.turn} · Verdict` : "Verdict",
        title: moment.title,
        body: moment.message,
        tone: "alert",
        suspectId: moment.suspectId,
        playerName: seat?.name,
        correctCount: moment.correctCount,
        surrenderCount: moment.surrenderCount,
      };
    }
    case "passage": {
      const seat = table.players.find((p) => p.id === moment.playerId);
      const targetSeat = moment.targetPlayerId
        ? table.players.find((p) => p.id === moment.targetPlayerId)
        : undefined;
      const eyebrow = moment.turn > 0 ? `Turn ${moment.turn} · Secret Passage` : "Secret Passage";
      const base = {
        ...timing,
        id: moment.id,
        kind: "passage" as const,
        passageOutcome: moment.outcome,
        eyebrow,
        body: moment.message,
        suspectId: seat?.suspectId,
        playerName: seat?.name,
        targetSuspectId: targetSeat?.suspectId,
        targetPlayerName: targetSeat?.name,
      };
      switch (moment.outcome) {
        case "clear":
          return {
            ...base,
            title: "Clear Passage",
            leadQuote: "Silent footsteps along the hidden stair…",
            tone: "gold",
            scopeLabel: "Safe Passage",
            footerNote: "Continue the turn as normal.",
          };
        case "peek":
          return targetSeat
            ? {
                ...base,
                title: "Secret Peek",
                leadQuote: "A glimpse through a crack in the paneling…",
                tone: "violet",
                scopeLabel: "Private Peek",
                footerNote: "The peeked card stays private.",
              }
            : {
                ...base,
                title: "Empty Shadows",
                leadQuote: "No lantern burns beyond the wall…",
                tone: "violet",
                scopeLabel: "No Cards to Peek",
                footerNote: "Continue the turn as normal.",
              };
        case "dropped-evidence": {
          const mustDrop = !moment.message.toLowerCase().includes("no evidence");
          return {
            ...base,
            title: "Dropped Evidence",
            leadQuote: "Something slipped loose in the dark…",
            tone: "alert",
            scopeLabel: mustDrop ? "Leave 1 Card Behind" : "No Cards Held",
            footerNote: mustDrop
              ? "Choosing a card on their phone to place face up in the Evidence Room."
              : "Continue the turn as normal.",
          };
        }
        case "found-item":
          return {
            ...base,
            title: "Found in the Passage",
            leadQuote: "Glinting beneath a loose floorboard…",
            tone: "gold",
            scopeLabel: "Butler’s Pantry",
            footerNote: "Added privately into their hand.",
          };
        case "lost":
          return {
            ...base,
            title: "Lost in the Dark",
            leadQuote: "A draft blows out your candle…",
            tone: "violet",
            scopeLabel: "Turn Ended",
            footerNote: "Arrived safely, but the turn ends with no action.",
          };
      }
    }
  }
}

/**
 * Projects the head of the server-owned public moment queue for the live web host.
 * Pop-ups stay on screen until someone presses Continue (host or any joined human phone).
 */
export function activeHostMoment(table: PublicTable | undefined): {
  moment?: HostMoment;
  queuedCount: number;
} {
  if (!table || table.status !== "active") return { moment: undefined, queuedCount: 0 };
  const queue = table.moments ?? [];
  if (!queue.length) return { moment: undefined, queuedCount: 0 };
  return { moment: toHostMoment(queue[0], table), queuedCount: queue.length };
}
