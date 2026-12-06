import type { PlayerView, PublicTable } from "./api";
import type { IconName } from "./icons";
import { cardNames } from "./data";

/** A public move the phone saw, kept on this phone because the table snapshot has positions but no move history. */
export type SeenMove = { turn: number; suspectId: string; playerId?: string; from: string; to: string; via?: string };
/** What this phone remembers between reloads: moves it saw, when each Inspector's note was read, Ashe's private draws. */
export type TimelineMemory = { moves: SeenMove[]; notes: Record<string, number>; draws: { turn: number; cardId: string }[] };

export type TimelineFilter = "all" | "suggestions" | "clues";
export type TimelineEvent = {
  key: string;
  turn: number;
  order: number;
  icon: IconName;
  /** Suspect card id of the detective the event is about, for the colour chip; none for the Butler or Inspector. */
  suspectId?: string;
  who: string;
  title: string;
  body?: string;
  cards?: string[];
  /** Cards shown face down: someone else's private exchange. */
  faceDown?: number;
  /** Only this phone can see it. */
  private?: boolean;
  group: Exclude<TimelineFilter, "all"> | "moves";
};

export const emptyMemory = (): TimelineMemory => ({ moves: [], notes: {}, draws: [] });

const memoryKey = (code: string, playerId: string) => `clue-table-timeline:${code}:${playerId}`;
export function loadMemory(code: string, playerId: string): TimelineMemory {
  try {
    const saved = JSON.parse(localStorage.getItem(memoryKey(code, playerId)) ?? "null") as Partial<TimelineMemory> | null;
    return { ...emptyMemory(), ...saved };
  } catch { return emptyMemory(); }
}
export function saveMemory(code: string, playerId: string, memory: TimelineMemory) {
  try { localStorage.setItem(memoryKey(code, playerId), JSON.stringify(memory)); } catch { /* Private browsing: the timeline still shows this session. */ }
}

/** Records new moves (from a socket move event or a changed position), note reads and Ashe's draws. Returns the same object when nothing changed. */
export function remember(memory: TimelineMemory, table: PublicTable, me: PlayerView, previous: PublicTable | null,
  move: SeenMove | null): TimelineMemory {
  let next = memory;
  const edit = () => (next === memory ? (next = { moves: [...memory.moves], notes: { ...memory.notes }, draws: [...memory.draws] }) : next);
  const turnNow = table.turn?.number ?? previous?.turn?.number ?? 1;
  const known = (candidate: SeenMove) => next.moves.some((seen) =>
    seen.turn === candidate.turn && seen.suspectId === candidate.suspectId && seen.to === candidate.to);
  if (move && !known(move)) edit().moves.push(move);
  if (previous && previous.status === "active") {
    for (const seat of table.players) {
      const from = previous.positions[seat.suspectId], to = table.positions[seat.suspectId];
      if (!from || !to || from === to) continue;
      // The mover's turn: the turn that was running when the position changed.
      const candidate = { turn: previous.turn?.number ?? turnNow, suspectId: seat.suspectId, playerId: seat.id, from, to };
      if (!known(candidate)) edit().moves.push(candidate);
    }
  }
  for (const { id } of me.inspectorNotes) if (next.notes[id] === undefined) edit().notes[id] = turnNow;
  const draw = me.lastButlerDraw;
  if (draw && !next.draws.some(({ turn, cardId }) => turn === draw.turn && cardId === draw.cardId)) edit().draws.push(draw);
  if (next.moves.length > 300) next.moves = next.moves.slice(-300);
  return next;
}

const order = { evidence: -1, move: 0, announce: 1, note: 2, butler: 3, draw: 4, observe: 5, suggest: 6, disproof: 7, accuse: 8, surrender: 9 };

/** Every event this phone may see, oldest first. Uses only the public table and this player's own private view. */
export function buildTimeline(table: PublicTable, me: PlayerView, memory: TimelineMemory): TimelineEvent[] {
  const seat = (id: string | null | undefined) => table.players.find((player) => player.id === id);
  const name = (id: string | null | undefined) => (id === me.playerId ? "You" : seat(id)?.name ?? "A detective");
  const events: TimelineEvent[] = [];
  const push = (event: TimelineEvent) => events.push(event);

  for (const event of table.publicCardEvents ?? []) {
    if (!event.cards.length) continue;
    const owner = event.cards.find(({ playerId }) => playerId)?.playerId;
    push(event.type === "surrender" ? {
      key: `pub-${event.id}`, turn: event.turn, order: order.surrender, icon: "turnIn", group: "clues",
      suspectId: seat(owner)?.suspectId, who: name(owner), title: `surrendered ${event.cards.length === 1 ? "a card" : `${event.cards.length} cards`}`,
      body: "Now face up in the Evidence Room.", cards: event.cards.map(({ cardId }) => cardId),
    } : event.type === "long-game-turn-in" ? {
      key: `pub-${event.id}`, turn: event.turn, order: order.surrender, icon: "turnIn", group: "clues",
      who: "Inspector Brown", title: "collected cards from the table", body: "Now face up in the Evidence Room.",
      cards: event.cards.map(({ cardId }) => cardId),
    } : {
      key: `pub-${event.id}`, turn: event.turn, order: order.evidence, icon: "file", group: "clues",
      who: "Evidence Room", title: "face up from the start", cards: event.cards.map(({ cardId }) => cardId),
    });
  }

  for (const move of memory.moves) {
    const player = table.players.find(({ suspectId }) => suspectId === move.suspectId);
    const passage = move.via === "secret-passage";
    push({
      key: `move-${move.turn}-${move.suspectId}-${move.to}`, turn: move.turn, order: order.move, icon: passage ? "passage" : "move",
      group: "moves", suspectId: move.suspectId, who: name(player?.id),
      title: `${passage ? "took the secret passage to" : "moved to"} ${cardNames[move.to] ?? "a room"}`,
    });
  }

  for (const item of table.announcements ?? []) {
    push({
      key: `ann-${item.id}`, turn: item.turn, order: order.announce, group: "clues", who: "Inspector Brown",
      icon: item.type === "unlock_rooms" ? "unlock" : item.type === "dramatic_event" ? "drama" : "inspector",
      title: item.type === "unlock_rooms" ? "unlocked rooms" : item.type === "dramatic_event" ? "reports a development" : "has a new note",
      body: item.message,
    });
  }
  for (const notice of table.turnInHistory ?? []) {
    push({ key: `turnin-${notice.id}`, turn: notice.turn, order: order.announce, icon: "inspector", group: "clues",
      who: "Inspector Brown", title: "demands cards", body: notice.message });
  }
  me.inspectorNotes.forEach(({ id, text }, index) => push({
    key: `note-${id}`, turn: memory.notes[id] ?? table.turn?.number ?? 1, order: order.note, icon: "note", group: "clues", private: true,
    who: "You", title: `read Inspector’s Note ${id.match(/\d+/)?.[0] ?? index + 1}`, body: text,
  }));
  for (const clue of table.butlerHistory ?? []) {
    push({ key: `butler-${clue.turn}-${clue.text.length}`, turn: clue.turn, order: order.butler, icon: "butler", group: "clues",
      who: "Ashe the Butler", title: "testifies", body: clue.text });
  }
  for (const draw of memory.draws) {
    push({ key: `draw-${draw.turn}-${draw.cardId}`, turn: draw.turn, order: order.draw, icon: "butler", group: "clues", private: true,
      who: "Ashe", title: "handed you a card", cards: [draw.cardId] });
  }
  for (const observation of me.observations) {
    push({
      key: `obs-${observation.turn}-${observation.roomId}`, turn: observation.turn, order: order.observe, icon: "observe",
      group: "clues", private: true, who: "You", title: `examined the item in the ${cardNames[observation.roomId] ?? "room"}`,
      body: observation.cardId ? undefined : "The observation did not identify the card.",
      cards: observation.cardId ? [observation.cardId] : undefined,
    });
  }

  const history = [...(table.suggestionHistory ?? [])];
  if (table.suggestion && !history.some(({ id }) => id === table.suggestion!.id)) history.push(table.suggestion);
  for (const entry of history) {
    const turn = entry.turn ?? 0;
    const suggester = seat(entry.playerId);
    const cards = Object.values(entry.cards).filter((id): id is string => !!id);
    push({
      key: `sug-${entry.id}`, turn, order: order.suggest, icon: "suggest", group: "suggestions",
      suspectId: suggester?.suspectId, who: name(entry.playerId), title: "suggested", cards,
      body: entry.passedPlayerIds.length ? `${entry.passedPlayerIds.map(name).join(", ")} could not disprove.` : undefined,
    });
    const shown = me.shownCards.find(({ suggestionId }) => suggestionId === entry.id);
    const sent = me.sentCards.find(({ suggestionId }) => suggestionId === entry.id);
    const responder = seat(entry.responderId);
    if (shown) {
      push({ key: `dis-${entry.id}`, turn, order: order.disproof, icon: "disprove", group: "suggestions", private: true,
        suspectId: seat(shown.responderId)?.suspectId, who: name(shown.responderId), title: "showed you", cards: [shown.cardId] });
    } else if (sent) {
      push({ key: `dis-${entry.id}`, turn, order: order.disproof, icon: "disprove", group: "suggestions", private: true,
        suspectId: suggester?.suspectId, who: "You", title: `showed ${suggester?.name ?? "the suggester"}`, cards: [sent.cardId] });
    } else if (entry.status === "disproved") {
      push({ key: `dis-${entry.id}`, turn, order: order.disproof, icon: "disprove", group: "suggestions",
        suspectId: responder?.suspectId, who: name(entry.responderId), title: `showed ${name(entry.playerId) === "You" ? "you" : name(entry.playerId)} a card`, faceDown: 1 });
    } else if (entry.status === "undisproved") {
      push({ key: `dis-${entry.id}`, turn, order: order.disproof, icon: "passed", group: "suggestions",
        who: "No one", title: "could disprove it" });
    } else if (entry.status === "awaiting-disproof") {
      push({ key: `dis-wait-${entry.id}`, turn, order: order.disproof, icon: "clock", group: "suggestions",
        suspectId: responder?.suspectId, who: name(entry.responderId), title: `can prove ${name(entry.playerId) === "You" ? "you" : name(entry.playerId)} wrong` });
    }
  }

  for (const accusation of table.accusationHistory ?? []) {
    push({
      key: `acc-${accusation.turn}-${accusation.playerId}`, turn: accusation.turn, order: order.accuse, icon: "accuse", group: "suggestions",
      suspectId: seat(accusation.playerId)?.suspectId, who: name(accusation.playerId),
      title: accusation.correct ? "solved the case" : "accused and was wrong",
      body: accusation.correct ? undefined : accusation.correctCount !== undefined ? `${accusation.correctCount} of 4 correct.` : undefined,
    });
  }

  return events.sort((a, b) => a.turn - b.turn || a.order - b.order);
}

export function filterTimeline(events: TimelineEvent[], filter: TimelineFilter) {
  return filter === "all" ? events : events.filter(({ group }) => group === filter);
}

/** Consecutive events of the same turn, oldest turn first. */
export function groupByTurn(events: TimelineEvent[]) {
  const groups: { turn: number; events: TimelineEvent[] }[] = [];
  for (const event of events) {
    const last = groups.at(-1);
    if (last && last.turn === event.turn) last.events.push(event);
    else groups.push({ turn: event.turn, events: [event] });
  }
  return groups;
}
