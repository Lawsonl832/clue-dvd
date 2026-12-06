import { useEffect, useRef, useState } from "react";
import type { MoveEvent } from "../../table/model";
import type { PublicTable } from "./api";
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
  kind: "butler" | "inspector" | "announcement" | "accusation" | "turn-in";
  eyebrow: string;
  title: string;
  body: string;
  art?: string;
  tone: "gold" | "alert" | "violet";
  suspectId?: string;
  playerName?: string;
  correctCount?: number;
  surrenderCount?: number;
  scopeLabel?: string;
  footerNote?: string;
}

function suspectAccent(suspectId: string | undefined): string {
  if (!suspectId) return "#d4af37";
  return suspectId === "S01" ? "#f47785" : (pawnColors[suspectId] ?? "#d4af37");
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
      phaseLabel = activeStep.canDisprove ? "Can Disprove" : "Checking Table";
      narration = activeStep.canDisprove
        ? `${stepName} can disprove ${suspectName}’s suggestion!`
        : `${stepName} cannot disprove…`;
    } else {
      const responder = table.players.find((p) => p.id === activeSuggestion.responderId);
      const responderName = responder ? (cardNames[responder.suspectId] ?? responder.name) : "A detective";
      icon = "suggestion";
      phaseLabel = "Awaiting Disproof";
      narration = `${responderName} considers ${suspectName}’s suggestion in private…`;
    }
  } else if (turn.phase === "observation") {
    icon = "observation";
    phaseLabel = "Observation";
    narration = `${suspectName} examines a facedown item in the ${roomName}…`;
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
      accent: "#d4af37",
    });
  }

  for (const clue of table.butlerHistory ?? (table.lastButlerClue ? [table.lastButlerClue] : [])) {
    entries.push({
      id: `butler-${clue.turn}`,
      turn: clue.turn,
      kind: "butler",
      title: "Ashe’s Testimony",
      body: clue.text,
      accent: "#e8d078",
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
      accent: "#d4af37",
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
      ? `Waiting for ${responder}`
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
          : "Placed in the Evidence Room";
    entries.push({
      id: `ev-${ev.id}`,
      turn: ev.turn,
      kind: "evidence",
      title: "Evidence Room · Face Up",
      subtitle: caption,
      body: ev.cards.map(({ cardId }) => cardNames[cardId] ?? cardId).join(" · "),
      cardIds: ev.cards.map(({ cardId }) => cardId),
      accent: "#d4af37",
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
      accent: "#d4af37",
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
 * Queues full-screen cinematic moments on the web host for LIVE transitions only
 * (never replaying historical events on initial page load or reconnect).
 */
/**
 * How long a main-screen moment stays up before it continues by itself. Nobody may be at the TV or
 * computer during a phone-driven game, so a testimony or bulletin must never sit over the board for
 * the rest of the case. Longer text gets more reading time.
 */
export function momentReadMs(moment: Pick<HostMoment, "body" | "kind">): number {
  const words = moment.body.trim().split(/\s+/).filter(Boolean).length;
  const base = moment.kind === "accusation" ? 9000 : 7000;
  return Math.min(24000, Math.max(9000, base + words * 380));
}

export function useHostMoments(table: PublicTable | undefined) {
  const baseline = useRef<{
    initialized: boolean;
    wasActive: boolean;
    butlerTurn?: number;
    accusationKey?: string;
    turnInId?: string;
    announcementIds: Set<string>;
    itemRooms: Set<string>;
    noteIds: Set<string>;
  }>({
    initialized: false,
    wasActive: false,
    announcementIds: new Set(),
    itemRooms: new Set(),
    noteIds: new Set(),
  });
  const [queue, setQueue] = useState<HostMoment[]>([]);

  useEffect(() => {
    if (!table) return;
    const state = baseline.current;
    const annList = table.announcements ?? [];
    const noteIds = table.inspectorNoteIds ?? [];
    const itemRooms = table.itemRooms ?? [];
    const accKey = table.lastAccusation
      ? `${table.lastAccusation.turn}-${table.lastAccusation.playerId}-${table.lastAccusation.correct}`
      : undefined;

    if (!state.initialized) {
      state.initialized = true;
      state.wasActive = table.status === "active";
      state.butlerTurn = table.lastButlerClue?.turn;
      state.accusationKey = accKey;
      state.turnInId = table.turnIn?.id;
      annList.forEach((a) => state.announcementIds.add(a.id));
      itemRooms.forEach((r) => state.itemRooms.add(r));
      noteIds.forEach((n) => state.noteIds.add(n));
      return;
    }

    if (table.status !== "active") {
      state.wasActive = false;
      setQueue([]);
      return;
    }

    const prevWasActive = state.wasActive;
    state.wasActive = true;

    const fresh: HostMoment[] = [];

    if (table.lastButlerClue && table.lastButlerClue.turn !== state.butlerTurn) {
      state.butlerTurn = table.lastButlerClue.turn;
      fresh.push({
        id: `butler-${table.lastButlerClue.turn}`,
        kind: "butler",
        eyebrow: `Turn ${table.lastButlerClue.turn} · Testimony`,
        title: "Ashe’s Testimony",
        body: table.lastButlerClue.text,
        art: "/images/ui/Butler Image.png",
        tone: "gold",
      });
    }

    const freshAnnouncements = annList.filter((a) => !state.announcementIds.has(a.id));
    freshAnnouncements.forEach((a) => state.announcementIds.add(a.id));
    for (const ann of freshAnnouncements) {
      const title = ann.type === "unlock_rooms"
        ? "Rooms Unlocked"
        : ann.type === "dramatic_event"
          ? "Manor Development"
          : "Inspector Brown";
      fresh.push({
        id: `ann-${ann.id}`,
        kind: "announcement",
        eyebrow: `Turn ${ann.turn} · Official Notice`,
        title,
        body: ann.message,
        art: "/images/ui/Inspector screen.png",
        tone: ann.type === "dramatic_event" ? "violet" : "gold",
      });
    }

    const newNotes = noteIds.filter((n) => !state.noteIds.has(n));
    newNotes.forEach((n) => state.noteIds.add(n));
    const newRooms = itemRooms.filter((r) => !state.itemRooms.has(r));
    newRooms.forEach((r) => state.itemRooms.add(r));
    const hadNoteAnnouncement = freshAnnouncements.some((a) => a.type === "inspector_note_available");

    if (prevWasActive && ((newNotes.length > 0 && !hadNoteAnnouncement) || newRooms.length > 0)) {
      const lines: string[] = [];
      if (newNotes.length > 0 && !hadNoteAnnouncement) {
        lines.push(`Inspector Brown has made ${newNotes.length === 1 ? "a new note" : "new notes"} available on your phones.`);
      }
      for (const room of newRooms) {
        lines.push(`A facedown item can now be inspected in the ${cardNames[room] ?? room}.`);
      }
      fresh.push({
        id: `insp-${table.version}`,
        kind: "inspector",
        eyebrow: "Scotland Yard Bulletin",
        title: "Inspector Brown",
        body: lines.join(" "),
        art: "/images/ui/Inspector screen.png",
        tone: "gold",
      });
    }

    if (table.turnIn && table.turnIn.id !== state.turnInId) {
      state.turnInId = table.turnIn.id;
      fresh.push({
        id: `turnin-${table.turnIn.id}`,
        kind: "turn-in",
        eyebrow: "Evidence Room Directive",
        title: "Inspector Brown",
        body: table.turnIn.message,
        art: "/images/ui/Inspector Brown.png",
        tone: "gold",
        scopeLabel: table.turnIn.scope === "most-cards" ? "Most Cards" : "All Detectives",
        footerNote: "Detectives are choosing a card on their phones.",
      });
    } else if (!table.turnIn) {
      state.turnInId = undefined;
    }

    if (table.lastAccusation && accKey !== state.accusationKey) {
      state.accusationKey = accKey;
      if (!table.lastAccusation.correct) {
        const seat = table.players.find((p) => p.id === table.lastAccusation?.playerId);
        const correctCount = table.lastAccusation.correctCount;
        const debt = correctCount !== undefined ? Math.max(0, 4 - correctCount) : undefined;
        const retired = seat?.retired === true;
        const body = retired
          ? `${seat?.name ?? "The detective"}’s accusation was incorrect — eliminated from the case.`
          : debt !== undefined && debt > 0
            ? `${seat?.name ?? "The detective"}’s accusation was incorrect. Surrender ${debt} ${debt === 1 ? "card" : "cards"} to the Evidence Room.`
            : `${seat?.name ?? "The detective"}’s accusation was incorrect.`;
        fresh.push({
          id: `acc-${accKey}`,
          kind: "accusation",
          eyebrow: `Turn ${table.lastAccusation.turn} · Verdict`,
          title: "Accusation Incorrect",
          body,
          tone: "alert",
          suspectId: seat?.suspectId,
          playerName: seat?.name,
          correctCount,
          surrenderCount: retired ? 0 : debt,
        });
      }
    }

    if (fresh.length) {
      setQueue((current) => {
        const existing = new Set(current.map((m) => m.id));
        return [...current, ...fresh.filter((m) => !existing.has(m.id))];
      });
    }
  }, [table]);

  const dismiss = (id: string) => setQueue((current) => current.filter((m) => m.id !== id));
  return { moment: queue[0], dismiss };
}
