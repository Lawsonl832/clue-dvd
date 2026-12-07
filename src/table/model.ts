import type { GeneratedScenario } from "../types/campaign";
import { LOCATIONS } from "../data/game-elements";
import type { PhoneEliminations } from "../phone/types";
import { emptyEliminations, generateHostToken, generateReconnectToken } from "../phone/utils";
import { botNameForSuspect, pickFreeSuspect } from "./bots";
import { newPassageSeed, passageOutcome, passageRandom, type PassageOutcome } from "./passage";
import { makeSearch, pickSearchRooms, pickSearchScene, searchableRoomIds, SEARCH_COUNT_IN_MS, SEARCH_LOOK_MS, type SearchChallenge } from "./search-room";
import {
  destinations, EVIDENCE_ROOM, initialCardIds, itemIds,
  type CaseCards, type Command, type Destination, type Rules, type SuggestionCards,
} from "./rules";

type Status = "lobby" | "active" | "finished" | "closed";
type Phase = "move" | "action" | "disprove" | "observation" | "surrender" | "complete";
type Accusation = { playerId: string; turn: number; correct: boolean; correctCount?: number };
type PrivateAccusation = Accusation & { correctCount: number; cards?: CaseCards };
type InspectorNote = { id: string; text: string };
type Deal = Extract<Command, { type: "deal" }>;
type Observation = Deal["observations"][number] & { cardId?: string };
type ButlerTestimony = { turn: number; text: string };
type Announcement = { id: string; turn: number; message: string } & (
  | { type: "unlock_rooms"; roomIds: string[] }
  | { type: "inspector_note_available"; noteId: string }
  | { type: "butler_ready" }
  | { type: "search_room"; roomId: string }
  | { type: "dramatic_event"; affectedSuspects: string[] }
);
type CaseProgress = {
  settings: Pick<GeneratedScenario, "theme"> & { difficulty: GeneratedScenario["metadata"]["difficulty"] };
  startedAt: number;
  pausedMs: number;
  pausedAt: number | null;
  totalClues: number;
  lockedRooms: string[];
  dramaticEvents: GeneratedScenario["dramaticEvents"];
  /** Item 182: features opened by the pacing schedule so far (absent on games started before it: everything open). */
  paced?: PaceKey[];
};

/**
 * Item 182 (owner, Dec 6): a 60-90 minute game opens up in steps, like the DVD's cycles. Each step opens at its case
 * minute (the case clock pauses while Inspector Brown collects cards) but only once every detective has had at least
 * that many turns, so a fast table cannot race ahead and a slow one still moves along. Rooms and grounds open at 22
 * minutes and Inspector Brown interrupts from 60 minutes (unchanged).
 */
const PACE = { butler: [5, 2], search1: [12, 3], note1: [30, 6], search2: [38, 8], note2: [45, 9] } as const;
type PaceKey = keyof typeof PACE;
type ObservationResult = { turn: number; roomId: string; cardId: string | null };
/** Item 172: the searcher's last "Search the Room" result, kept so the phone can show it after the turn moves on. */
type SearchResult = { turn: number; sceneId: string; question: string; choices: string[]; choice: number; answer: number; cardId: string | null;
  box?: [number, number, number, number] };
type SentCard = { suggestionId: string; playerId: string; cardId: string };
type ShownCard = { suggestionId: string; responderId: string; cardId: string; turn: number; source?: "passage-peek" };
type ReturnedCard = SentCard & { turn: number; reason: "acknowledged" | "automatic" };
type CardTransfer = ShownCard & { playerId: string };
type PublicCard = { cardId: string; playerId: string | null };
type PublicCardEvent = {
  id: string;
  type: "deal-leftovers" | "surrender" | "long-game-turn-in" | "legacy-evidence" | "passage-drop";
  turn: number;
  cards: PublicCard[];
};
type TurnInAnnouncement = {
  id: string;
  turn: number;
  type: "turn_in_card";
  message: string;
  scope: "most-cards" | "everyone" | "location";
  interruptionCount?: number;
  roomId?: string;
  playerIds?: string[];
};
type TurnIn = {
  playerIds: string[];
  choices: Record<string, string>;
};
type PassageChoice = {
  id: string;
  playerId: string;
  turn: number;
  outcome: "peek" | "dropped-evidence";
};

export type PublicMoment = { id: string; turn: number; title: string; message: string } & (
  | { kind: "butler" | "inspector" | "suggestion" }
  | { kind: "announcement"; announcementType: Announcement["type"] }
  | { kind: "turn-in"; turnInId: string; scope: TurnInAnnouncement["scope"]; roomId?: string; playerIds?: string[] }
  | { kind: "accusation"; playerId: string; suspectId: string; correctCount: number; surrenderCount?: number }
  | { kind: "passage"; outcome: PassageOutcome; playerId: string; targetPlayerId?: string }
  | { kind: "search"; playerId: string; suspectId: string; sceneId: string; roomId: string; correct: boolean;
      box: [number, number, number, number] }
);

interface Player {
  id: string;
  token: string;
  name: string;
  suspectId: string;
  bot?: boolean;
  roomId: string;
  retired: boolean;
  hand: string[];
  shownCards: ShownCard[];
  notes: string;
  eliminations: PhoneEliminations;
  lastAccusation: PrivateAccusation | null;
  acknowledgedAccusationTurn?: number;
  inspectorNotes: InspectorNote[];
  sentCards?: SentCard[];
  returnedCards?: ReturnedCard[];
  observations?: ObservationResult[];
  lastSearch?: SearchResult;
  /** Item 173: rooms this player has searched correctly (closed to them for the rest of the game). */
  searchSolved?: string[];
  /** Item 176: cards of this player that someone peeked at through a secret passage (they slide out and back). */
  peekedCards?: { passageId: string; peekerId: string; cardId: string; turn: number }[];
  surrenderCount?: number;
  lastButlerDraw?: { turn: number; cardId: string; source?: "passage" };
  privateVersion?: number;
}

interface Suggestion {
  turn?: number;
  id: string;
  playerId: string;
  cards: SuggestionCards;
  status: "awaiting-disproof" | "disproved" | "undisproved";
  responderId: string | null;
  passedPlayerIds: string[];
  disproof?: { steps: DisproofStep[]; nextAt: number | null };
}

export interface DisproofStep {
  suggestionId: string;
  index: number;
  playerId: string;
  canDisprove: boolean;
}

interface DisproofStepEvent {
  type: "disproof-step";
  version: number;
  turn: number;
  step: DisproofStep;
}

export const DISPROOF_STEP_MS = 2500;

interface Turn {
  number: number;
  playerId: string;
  phase: Phase;
}

export interface Table {
  code: string;
  hostToken: string;
  version: number;
  status: Status;
  lastActivityAt?: number;
  rules: Rules;
  players: Player[];
  solution: CaseCards | null;
  narrative?: GeneratedScenario["narrative"];
  pantry: string[];
  butlerClues: string[];
  lastButlerClue: ButlerTestimony | null;
  butlerHistory?: ButlerTestimony[];
  caseProgress?: CaseProgress;
  turnOrder?: string[];
  startRequest?: { playerId: string; themeId: string | null };
  announcements?: Announcement[];
  moments?: PublicMoment[];
  momentDeadline?: { id: string; at: number };
  inspectorNotes: InspectorNote[];
  butlerOnTurn?: number;
  locationTurnInAfterClue?: number;
  inspectorNoteTurns?: number[];
  observations?: Observation[];
  search?: SearchChallenge & { playerId: string; turn: number; startedAt?: number };
  /** Item 173: the two board rooms with a search this game, and every question asked so far. */
  searchRooms?: string[];
  searchAsked?: string[];
  /** Item 176: the latest trip into a secret passage; the main screens play the walk-in once per id. */
  passageWalk?: { id: string; playerId: string; turn: number };
  lockedPaths?: Deal["lockedPaths"];
  evidence: string[];
  publicCardEvents?: PublicCardEvent[];
  pendingCardReturns?: CardTransfer[];
  turnIn?: TurnIn | null;
  lastTurnIn?: TurnInAnnouncement;
  turnInHistory?: TurnInAnnouncement[];
  passageRandomState?: number;
  passageChoice?: PassageChoice;
  turn: Turn | null;
  suggestion: Suggestion | null;
  suggestionHistory?: Suggestion[];
  lastAccusation: Accusation | null;
  accusationHistory?: Accusation[];
  winnerPlayerId: string | null;
}

export type Audience =
  | { role: "public" }
  | { role: "host" }
  | { role: "player"; playerId: string };

export interface MoveEvent {
  type: "move";
  version: number;
  turn: number;
  playerId: string;
  suspectId: string;
  fromRoomId: string;
  toRoomId: string;
  via: Destination["via"];
}

export type TableEvent = MoveEvent | DisproofStepEvent;

export class TableError extends Error {
  constructor(readonly status: 400 | 403 | 404 | 409, message: string) {
    super(message);
  }
}

export function newTable(code: string, rules: Rules): Table {
  return {
    code, rules, hostToken: generateHostToken(), version: 1, status: "lobby",
    players: [], solution: null, pantry: [], butlerClues: [], lastButlerClue: null,
    passageRandomState: newPassageSeed(),
    inspectorNotes: [], evidence: [], turn: null,
    suggestion: null, lastAccusation: null, winnerPlayerId: null,
  };
}

export function audienceFor(table: Table, token: string | null): Audience {
  if (token === null) return { role: "public" };
  if (token === table.hostToken) return { role: "host" };
  const player = table.players.find((entry) => !entry.bot && entry.token && entry.token === token);
  if (!player) throw new TableError(403, "Invalid table token");
  return { role: "player", playerId: player.id };
}

export function joinTable(table: Table, input: { name: string; suspectId: string }): Player {
  if (table.status !== "lobby") throw new TableError(409, "The roster is locked");
  if (table.players.length >= table.rules.maxPlayers) throw new TableError(409, "The lobby is full");
  if (table.players.some(({ suspectId }) => suspectId === input.suspectId)) {
    throw new TableError(409, "Suspect already taken");
  }
  const player: Player = {
    id: crypto.randomUUID(), token: generateReconnectToken(), ...input, roomId: EVIDENCE_ROOM,
    retired: false, hand: [], shownCards: [], notes: "",
    eliminations: emptyEliminations(), lastAccusation: null, inspectorNotes: [],
  };
  table.players.push(player);
  return player;
}

export function addBot(table: Table, input: { name?: string; suspectId?: string } = {}): Player {
  if (table.status !== "lobby") throw new TableError(409, "The roster is locked");
  if (table.players.length >= table.rules.maxPlayers) throw new TableError(409, "The lobby is full");
  const humanCount = table.players.filter((entry) => !entry.bot).length;
  if (humanCount === 0 && table.players.length >= table.rules.maxPlayers - 1) {
    throw new TableError(409, "Leave at least one seat for a human detective");
  }
  const suspectId = input.suspectId ?? pickFreeSuspect(table.players.map((entry) => entry.suspectId));
  if (!suspectId) throw new TableError(409, "No suspects remain");
  if (table.players.some((entry) => entry.suspectId === suspectId)) {
    throw new TableError(409, "Suspect already taken");
  }
  const name = input.name?.trim() || botNameForSuspect(suspectId);
  const bot: Player = {
    id: crypto.randomUUID(), token: "", name, suspectId, bot: true, roomId: EVIDENCE_ROOM,
    retired: false, hand: [], shownCards: [], notes: "",
    eliminations: emptyEliminations(), lastAccusation: null, inspectorNotes: [],
  };
  table.players.push(bot);
  return bot;
}

export function removeBot(table: Table, playerId: string): void {
  if (table.status !== "lobby") throw new TableError(409, "The roster is locked");
  const index = table.players.findIndex((entry) => entry.id === playerId);
  if (index === -1) throw new TableError(404, "Detective not found");
  if (!table.players[index].bot) throw new TableError(409, "Only bot detectives can be removed");
  table.players.splice(index, 1);
}

function shuffled(cards: string[]): string[] {
  const result = [...cards];
  const values = crypto.getRandomValues(new Uint32Array(result.length));
  for (let index = result.length - 1; index > 0; index--) {
    const selected = values[index] % (index + 1);
    [result[index], result[selected]] = [result[selected], result[index]];
  }
  return result;
}

function publicCardEvents(table: Table): PublicCardEvent[] {
  return table.publicCardEvents ?? (table.evidence.length ? [{
    id: "legacy-evidence", type: "legacy-evidence", turn: 1,
    cards: table.evidence.map((cardId) => ({ cardId, playerId: null })),
  }] : []);
}

function revealCards(table: Table, event: PublicCardEvent) {
  if (!event.cards.length) return;
  const released = new Set(event.cards.map(({ cardId }) => cardId));
  returnCards(table, "automatic", ({ cardId }) => released.has(cardId));
  table.publicCardEvents = [...publicCardEvents(table), event];
  table.evidence.push(...released);
}

const MAX_PANTRY_DEAL_TOP_UP = 4;

function deal(table: Table, command: Deal) {
  const { solution, butlerClues, inspectorNotes } = command;
  if (table.status !== "lobby") throw new TableError(409, "This table has already left the lobby");
  if (table.players.length < table.rules.minPlayers) throw new TableError(409, "More players are required");
  if (!table.players.some((entry) => !entry.bot)) throw new TableError(409, "At least one human detective is required");
  const reserved = new Set(Object.values(solution));
  const pantry = table.rules.itemDeal === "pantry";
  const pool = pantry ? initialCardIds : [...initialCardIds, ...itemIds];
  const deck = shuffled(pool.filter((id) => !reserved.has(id)));
  table.pantry = pantry ? shuffled(itemIds.filter((id) => !reserved.has(id))) : [];
  const handSize = Math.floor(deck.length / table.players.length);
  for (const player of table.players) player.hand = deck.splice(0, handSize);
  const topUp = table.players.length - deck.length;
  if (table.players.length >= 6 && deck.length > 0 && topUp <= MAX_PANTRY_DEAL_TOP_UP && table.pantry.length >= topUp) {
    const finalRound = shuffled([...deck.splice(0), ...table.pantry.splice(-topUp)]);
    for (const [index, player] of table.players.entries()) player.hand.push(finalRound[index]);
  }
  revealCards(table, {
    id: "deal-leftovers", type: "deal-leftovers", turn: 1,
    cards: deck.map((cardId) => ({ cardId, playerId: null })),
  });
  table.solution = solution;
  table.butlerClues = butlerClues;
  table.butlerOnTurn = command.butlerOnTurn;
  table.locationTurnInAfterClue = command.locationTurnInAfterClue;
  table.inspectorNoteTurns = command.inspectorNoteTurns;
  table.observations = command.observations;
  table.searchRooms = pickSearchRooms(searchableRooms(), seededRandom(Object.values(solution).join("|")));
  table.searchAsked = [];
  table.lockedPaths = command.lockedPaths;
  table.inspectorNotes = inspectorNotes.map((text, index) => ({ id: `note${index + 1}`, text }));
  table.status = "active";
  const playerIds = table.players.map(({ id }) => id);
  table.turnOrder = table.rules.startingSeat === "random" ? shuffled(playerIds) : playerIds;
  table.turn = { number: 1, playerId: table.turnOrder[0], phase: "move" };
  placeItems(table, 1);
}

function seatsAfter(table: Table, playerId: string): Player[] {
  const order = table.turnOrder
    ? table.turnOrder.map((id) => table.players.find((seat) => seat.id === id)!)
    : table.players;
  const index = order.findIndex(({ id }) => id === playerId);
  return [...order.slice(index + 1), ...order.slice(0, index + 1)];
}

function nextTurn(table: Table, turn: Turn) {
  delete table.passageChoice;
  if (table.suggestion?.turn !== turn.number) table.suggestion = null;
  const next = seatsAfter(table, turn.playerId).find(({ retired }) => !retired);
  if (!next) {
    endPlay(table, "finished");
    return;
  }
  table.turn = { number: turn.number + 1, playerId: next.id, phase: "move" };
  returnCards(table, "automatic", (receipt) => receipt.turn < turn.number);
  const nextNumber = table.turn.number;
  const roomIds = placeItems(table, nextNumber);
  const newNoteCount = table.caseProgress ? 0 : table.inspectorNotes.filter((_, index) =>
    table.inspectorNoteTurns?.[index] === nextNumber).length;
  const messages = roomIds.map((roomId) =>
    `A facedown item can now be inspected in the ${LOCATIONS.find(({ id }) => id === roomId)!.name}.`);
  if (newNoteCount) {
    messages.unshift(`Inspector Brown has made ${newNoteCount === 1 ? "a new note" : "new notes"} available on your phones.`);
  }
  if (messages.length) {
    enqueueMoment(table, {
      id: `inspector-${nextNumber}`, turn: nextNumber, kind: "inspector",
      title: "Inspector Brown", message: messages.join(" "),
    });
  }
}

function endPlay(table: Table, status: "finished" | "closed") {
  returnCards(table, "automatic", () => true);
  table.turnIn = null;
  delete table.passageChoice;
  table.moments = [];
  table.momentDeadline = undefined;
  table.suggestion = null;
  table.status = status;
  table.turn = null;
}

function placeItems(table: Table, turn: number) {
  const roomIds: string[] = [];
  for (const observation of table.observations ?? []) {
    if (observation.onTurn !== turn) continue;
    observation.cardId = table.pantry.pop();
    if (observation.cardId) roomIds.push(observation.roomId);
  }
  return roomIds;
}

function enqueueMoment(table: Table, moment: PublicMoment) {
  (table.moments ??= []).push(moment);
}

function drawPassageRandom(table: Table): number {
  const { state, value } = passageRandom(table.passageRandomState ?? newPassageSeed());
  table.passageRandomState = state;
  return value;
}

function passageTargets(table: Table, moverId: string): Player[] {
  return table.players.filter(({ id, retired, hand }) => id !== moverId && !retired && hand.length > 0);
}

/**
 * Owner (Dec 6): the main screen tells the table straight away whether the passage brought good fortune or misfortune.
 * A peek is announced the moment it is drawn ("whisper"), then again once the detective has chosen whose card to see.
 */
function announcePassage(table: Table, player: Player, turn: number, outcome: PassageOutcome, target?: Player, whisper = false) {
  const messages: Record<PassageOutcome, string> = {
    clear: `${player.name} slips through the passage unseen. Nothing stirs in the dark.`,
    peek: whisper ? `Good fortune! In the dark, ${player.name} overhears a whisper and may peek at one detective’s card.`
      : target ? `${player.name} peeked at one of ${target.name}’s cards.`
      : `${player.name} found no detective with a card to peek at.`,
    "dropped-evidence": player.hand.length
      ? `Misfortune! ${player.name} stumbles in the dark and drops a piece of evidence. One card goes to the Evidence Room.`
      : `${player.name} had no evidence to drop.`,
    "found-item": `Good fortune! ${player.name} finds something hidden in the passage.`,
    lost: `Misfortune! ${player.name} is lost in the dark, and the turn is over.`,
  };
  const title = outcome === "clear" ? "Secret Passage" : (outcome === "peek" || outcome === "found-item") ? "Good Fortune" : "Misfortune";
  enqueueMoment(table, {
    id: whisper ? `passage-${turn}-whisper` : `passage-${turn}`, turn, kind: "passage", title, message: messages[outcome],
    outcome, playerId: player.id, ...(target ? { targetPlayerId: target.id } : {}),
  });
}

function drawPantryCard(table: Table, player: Player, turn: number, source?: "passage") {
  const cardId = table.pantry.pop();
  if (!cardId) return false;
  player.hand.push(cardId);
  player.lastButlerDraw = { turn, cardId, ...(source ? { source } : {}) };
  return true;
}

function takePassage(table: Table, player: Player, turn: Turn) {
  table.passageWalk = { id: crypto.randomUUID(), playerId: player.id, turn: turn.number };
  const drawn = passageOutcome(drawPassageRandom(table));
  if ((drawn === "peek" && passageTargets(table, player.id).length > 0) ||
    (drawn === "dropped-evidence" && player.hand.length > 0)) {
    table.passageChoice = { id: crypto.randomUUID(), playerId: player.id, turn: turn.number, outcome: drawn };
    if (drawn === "peek") {
      // Announce the good fortune at once; a second announcement names the chosen detective.
      announcePassage(table, player, turn.number, "peek", undefined, true);
      return;
    }
  }
  const outcome = drawn === "found-item" && !drawPantryCard(table, player, turn.number, "passage") ? "clear" : drawn;
  announcePassage(table, player, turn.number, outcome);
  if (outcome === "lost") nextTurn(table, turn);
}

function choosePassageTarget(table: Table, player: Player, command: Extract<Command, { type: "choose-passage-target" }>) {
  const { passageId, targetPlayerId, turn } = command;
  const choice = table.passageChoice;
  if (choice?.outcome !== "peek" || choice.id !== passageId || choice.turn !== turn) {
    if (player.shownCards.some((card) => card.source === "passage-peek" && card.suggestionId === passageId &&
      card.turn === turn && card.responderId === targetPlayerId)) return;
    throw new TableError(409, "That passage peek is no longer active");
  }
  if (choice.playerId !== player.id) throw new TableError(403, "Only the mover may choose a detective");
  const target = passageTargets(table, player.id).find(({ id }) => id === targetPlayerId);
  if (!target) throw new TableError(409, "Choose another active detective who holds cards");
  const cardId = target.hand[Math.floor(drawPassageRandom(table) * target.hand.length)];
  player.shownCards.push({ suggestionId: passageId, responderId: target.id, cardId, turn, source: "passage-peek" });
  (target.peekedCards ??= []).push({ passageId, peekerId: player.id, cardId, turn });
  delete table.passageChoice;
  announcePassage(table, player, turn, "peek", target);
}

function dropPassageCard(table: Table, player: Player, choice: PassageChoice, cardId: string, turn: number) {
  if (choice.turn !== turn) throw new TableError(409, "That passage choice belongs to a different turn");
  if (choice.playerId !== player.id) throw new TableError(403, "Only the mover may drop evidence");
  if (!player.hand.includes(cardId)) throw new TableError(409, "Choose a card from your hand");
  player.hand = player.hand.filter((held) => held !== cardId);
  revealCards(table, { id: choice.id, turn, type: "passage-drop", cards: [{ playerId: player.id, cardId }] });
  delete table.passageChoice;
  if (player.hand.length === 0) {
    player.retired = true;
    nextTurn(table, table.turn!);
  }
}

function turnInMoment(announcement: TurnInAnnouncement): PublicMoment {
  const { id, turn, message, scope, roomId, playerIds } = announcement;
  return {
    id: `turnin-${id}`, turn, kind: "turn-in", title: "Inspector Brown", message, turnInId: id, scope,
    ...(roomId ? { roomId, playerIds } : {}),
  };
}

export function restorePendingMoments(table: Table) {
  // Older saves only tracked the active card directive, since clients owned their pop-ups.
  table.moments ??= table.turnIn && table.lastTurnIn ? [turnInMoment(table.lastTurnIn)] : [];
}

function readingTime(moment: PublicMoment): number {
  const words = moment.message.trim().split(/\s+/).length;
  const reading = Math.max(8_000, Math.min(12_000, words * 300));
  // Item 140: screens hold the verdict sealed for the phone reveal (4600 ms + 380 ms per correct card) before it can be read.
  // Item 176: the main screen first walks down the secret passage (6.5 s) before the outcome can be read.
  if (moment.kind === "passage") return reading + 6_500;
  return moment.kind === "accusation" ? reading + 4_600 + 380 * moment.correctCount : reading;
}

function advanceMoments(table: Table, now: number): boolean {
  let head = table.moments?.[0];
  let changed = false;
  if (head && table.momentDeadline?.id === head.id && now >= table.momentDeadline.at) {
    table.moments!.shift();
    head = table.moments![0];
    changed = true;
  }
  // Item 150 (owner): the verdict never auto-clears; it waits on the main screen until someone presses Continue.
  if (!head || head.kind === "turn-in" || head.kind === "accusation") {
    if (!table.momentDeadline) return changed;
    table.momentDeadline = undefined;
    return true;
  }
  if (table.momentDeadline?.id === head.id) return changed;
  table.momentDeadline = { id: head.id, at: now + readingTime(head) };
  return true;
}

export function nextMomentAlarm(table: Table): number | null {
  return table.status === "active" ? table.momentDeadline?.at ?? null : null;
}

function completeAction(table: Table, turn: Turn) {
  if (table.rules.turnMode === "dvd") {
    nextTurn(table, turn);
  } else {
    if (table.suggestion?.turn !== turn.number) table.suggestion = null;
    turn.phase = "complete";
  }
}

function leadDetective(table: Table) {
  return table.players.find(({ bot }) => !bot);
}

function availableDestinations(table: Table, room: string, turn: number) {
  return destinations(table.rules, room).filter(({ roomId, via }) =>
    !table.caseProgress?.lockedRooms.includes(roomId) && !table.lockedPaths?.some((path) => path.via === via && turn < path.opensOnTurn &&
      ((path.from === room && path.to === roomId) || (path.from === roomId && path.to === room))));
}

function availableNotes(table: Table) {
  if (table.caseProgress?.paced) {
    return table.inspectorNotes.filter((_, index) => paceOpen(table, index === 0 ? "note1" : "note2"));
  }
  if (table.caseProgress) {
    const { totalClues } = table.caseProgress;
    const revealed = totalClues - table.butlerClues.length;
    return table.inspectorNotes.filter((_, index) =>
      totalClues > 0 && revealed >= Math.ceil(totalClues * (index === 0 ? 0.5 : 0.65)));
  }
  return table.inspectorNotes.filter((_, index) => (table.inspectorNoteTurns?.[index] ?? 1) <= (table.turn?.number ?? Infinity));
}

function butlerAvailable(table: Table) {
  if (!table.turn || table.turn.number < (table.butlerOnTurn ?? 1) || !paceOpen(table, "butler")) return false;
  if (table.butlerClues.length > 0) return true;
  // Custom deals also allow a card-only summon when they run out of testimony.
  return !table.caseProgress && table.pantry.length > 0;
}

export function configureGeneratedCase(table: Table, scenario: GeneratedScenario, now: number) {
  table.caseProgress = {
    settings: { theme: scenario.theme, difficulty: scenario.metadata.difficulty },
    startedAt: now, pausedMs: 0, pausedAt: null,
    totalClues: scenario.clues.filter(({ type }) => type === "butler").slice(0, 10).length,
    lockedRooms: [...new Set(scenario.lockedRooms ?? [])].filter((id) => LOCATIONS.some((room) => room.id === id)),
    dramaticEvents: scenario.dramaticEvents ?? [],
    paced: [],
  };
}

/** Item 182: whether a paced feature is open (always, for custom deals and games started before pacing). */
function paceOpen(table: Table, key: PaceKey): boolean {
  const paced = table.caseProgress?.paced;
  return !paced || paced.includes(key);
}

function caseRound(table: Table): number {
  const active = Math.max(1, table.players.filter(({ retired }) => !retired).length);
  return Math.floor(((table.turn?.number ?? 1) - 1) / active) + 1;
}

const MINUTE = 60_000;

function caseClockPaused(table: Table): boolean {
  return !!table.turnIn;
}

function syncCasePause(table: Table, progress: CaseProgress, now: number): boolean {
  const paused = caseClockPaused(table);
  if (paused && progress.pausedAt === null) {
    progress.pausedAt = now;
    return true;
  }
  if (!paused && progress.pausedAt !== null) {
    progress.pausedMs += Math.max(0, now - progress.pausedAt);
    progress.pausedAt = null;
    return true;
  }
  return false;
}

function interruptionDeadline(table: Table): number | null {
  const progress = table.caseProgress;
  if (!progress || table.status !== "active" || caseClockPaused(table)) return null;
  const count = timedInterruptionCount(table);
  const minutes = [60, 70, 80][count] ?? 80 + 7 * (count - 2);
  return progress.startedAt + progress.pausedMs + minutes * MINUTE;
}

function atTurnBoundary(table: Table) {
  return table.turn?.phase === "move";
}

export function nextCaseAlarm(table: Table, now: number): number | null {
  const progress = table.caseProgress;
  if (!progress || table.status !== "active" || caseClockPaused(table)) return null;
  const unlockAt = progress.startedAt + progress.pausedMs + 22 * MINUTE;
  const turnInAt = interruptionDeadline(table);
  const base = progress.startedAt + progress.pausedMs;
  const paceTimes = progress.paced ? (Object.entries(PACE) as [PaceKey, readonly [number, number]][])
    .filter(([key]) => !progress.paced!.includes(key)).map(([, [minutes]]) => base + minutes * MINUTE).filter((at) => at > now) : [];
  const due = [
    ...paceTimes,
    ...(progress.lockedRooms.length ? [unlockAt] : []),
    ...(turnInAt !== null && (turnInAt > now || atTurnBoundary(table)) ? [turnInAt] : []),
  ];
  return due.length ? Math.min(...due) : null;
}

export function advanceCaseClock(table: Table, now: number): boolean {
  const progress = table.caseProgress;
  const turn = table.turn;
  if (table.status !== "active" || !turn) return false;
  let changed = advanceMoments(table, now);
  if (scheduleLocationTurnIn(table, turn)) changed = true;
  if (!progress) return advanceMoments(table, now) || changed;
  changed = syncCasePause(table, progress, now) || changed;
  if (table.turnIn) return changed;

  const announce = (announcement: Announcement) => {
    if (table.announcements?.some(({ id }) => id === announcement.id)) return;
    (table.announcements ??= []).push(announcement);
    const title = announcement.type === "unlock_rooms" ? "Rooms Unlocked"
      : announcement.type === "dramatic_event" ? "Manor Development"
      : announcement.type === "butler_ready" ? "Ashe the Butler"
      : announcement.type === "search_room" ? "A Room to Search" : "Inspector Brown";
    enqueueMoment(table, {
      id: `ann-${announcement.id}`, turn: announcement.turn, kind: "announcement",
      title, message: announcement.message, announcementType: announcement.type,
    });
    changed = true;
  };

  if (progress.paced) {
    const minutes = (now - progress.startedAt - progress.pausedMs) / MINUTE;
    const round = caseRound(table);
    for (const [key, [atMinutes, atRound]] of Object.entries(PACE) as [PaceKey, readonly [number, number]][]) {
      if (progress.paced.includes(key) || minutes < atMinutes || round < atRound) continue;
      progress.paced.push(key);
      changed = true;
      if (key === "butler" && table.butlerClues.length) {
        announce({ id: "pace-butler", turn: turn.number, type: "butler_ready",
          message: "Ashe the butler is ready to answer questions. Summon him from your phone." });
      } else if (key === "search1" || key === "search2") {
        const roomId = table.searchRooms?.[key === "search1" ? 0 : 1];
        const name = LOCATIONS.find(({ id }) => id === roomId)?.name;
        if (roomId && name) announce({ id: `pace-${key}`, turn: turn.number, type: "search_room", roomId,
          message: `Inspector Brown has found something worth a closer look in the ${name}. Search the room to test your eye.` });
      }
    }
  }

  const revealed = progress.totalClues - table.butlerClues.length;
  if (progress.lockedRooms.length && (
    turn.number > 10 ||
    (!caseClockPaused(table) && now >= progress.startedAt + progress.pausedMs + 22 * MINUTE) ||
    (progress.totalClues > 0 && revealed >= Math.ceil(progress.totalClues * 0.75))
  )) {
    const roomIds = progress.lockedRooms;
    const names = roomIds.map((id) => LOCATIONS.find((room) => room.id === id)!.name);
    progress.lockedRooms = [];
    announce({
      id: "room-unlock", turn: turn.number, type: "unlock_rooms", roomIds,
      message: `Inspector Brown announces that the following locked rooms may now be opened: ${names.join(", ")}.`,
    });
  }

  for (const { id } of availableNotes(table)) {
    announce({
      id: `available-${id}`, turn: turn.number, type: "inspector_note_available", noteId: id,
      message: `Inspector Brown has discovered an important note that may help your investigation. Note ${id.slice(-1)} is now available.`,
    });
  }
  progress.dramaticEvents.forEach((event, index) => {
    if (revealed < event.afterClue) return;
    announce({
      id: `drama-${index}`, turn: table.lastButlerClue?.turn ?? turn.number, type: "dramatic_event",
      message: event.description, affectedSuspects: event.affectedSuspects,
    });
  });

  const deadline = interruptionDeadline(table);
  if (deadline !== null && now >= deadline && atTurnBoundary(table)) {
    const count = timedInterruptionCount(table) + 1;
    const intro = `Inspector Brown interrupts ${progress.settings.theme.name}.`;
    // Owner (Dec 6): every interruption, from the first at 60 minutes, makes every detective turn in a card.
    const instruction = "Each player must turn in one card face up in the Evidence Room.";
    takeInterruption(table, {
      type: "interruption",
      interruption: { type: "turn_in_card", message: `${intro} ${instruction} If you have no cards left, you are eliminated.`, interruptionCount: count },
    });
    changed = true;
  }
  changed = advanceMoments(table, now) || changed;
  return syncCasePause(table, progress, now) || changed;
}

/** Item 182: search rooms open one at a time on the pacing schedule. */
function openSearchRooms(table: Table): string[] {
  return (table.searchRooms ?? []).filter((_, index) => paceOpen(table, index === 0 ? "search1" : "search2"));
}

/** Item 173: the game's two rooms that this player has not yet searched correctly. */
const searchableRooms = () => searchableRoomIds();
/** A repeatable random stream from a string: each case gets its own rooms, the same case always the same ones. */
function seededRandom(seed: string) {
  let state = [...seed].reduce((hash, char) => Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0, 2166136261);
  return () => { const next = passageRandom(state); state = next.state; return next.value; };
}
const isDevCase = (table: Table) => table.caseProgress?.settings.theme.id === "DEV01";

function searchRoomsFor(table: Table, player: Player): string[] {
  return openSearchRooms(table).filter((sceneId) => !(player.searchSolved ?? []).includes(sceneId));
}

/** Item 172: one random card that is not in the searcher's hand, not in the solution and not already public. */
function searchReward(table: Table, player: Player): string | null {
  const solution = new Set(Object.values(table.solution ?? {}));
  const evidence = new Set(table.evidence);
  // Owner (Dec 6): never your own card, never a card a search already gave you.
  const earned = new Set((player.observations ?? []).flatMap(({ cardId }) => cardId ? [cardId] : []));
  const pool = [...initialCardIds, ...itemIds].filter((id) => !player.hand.includes(id) && !solution.has(id) && !evidence.has(id) && !earned.has(id));
  return pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
}

function itemInRoom(table: Table, roomId: string) {
  return table.observations?.find((item) => item.roomId === roomId && item.cardId);
}

function matchingCards(player: Player, cards: SuggestionCards): string[] {
  return Object.values(cards).filter((card): card is string => card !== undefined && player.hand.includes(card));
}

function suggest(table: Table, player: Player, turn: Turn, cards: SuggestionCards, now: number) {
  if (cards.locationId && cards.locationId !== player.roomId) {
    throw new TableError(409, "Use the occupied room when a suggestion names a location");
  }
  const suggestion: Suggestion = {
    id: crypto.randomUUID(), playerId: player.id, cards, turn: turn.number,
    status: "awaiting-disproof", responderId: null, passedPlayerIds: [],
  };
  table.suggestion = suggestion;
  turn.phase = "disprove";
  return announceDisproofStep(table, turn, suggestion, now);
}

function announceDisproofStep(table: Table, turn: Turn, suggestion: Suggestion, now: number): DisproofStepEvent | null {
  const disproof = suggestion.disproof ??= { steps: [], nextAt: null };
  const checked = new Set([...suggestion.passedPlayerIds, ...disproof.steps.map(({ playerId }) => playerId)]);
  const seat = seatsAfter(table, suggestion.playerId).find(({ id, bot, token }) =>
    id !== suggestion.playerId && (bot || token) && !checked.has(id)
  );
  if (!seat) {
    suggestion.status = "undisproved";
    recordSuggestionResult(table, turn, suggestion);
    return null;
  }
  const canDisprove = matchingCards(seat, suggestion.cards).length > 0;
  const step = { suggestionId: suggestion.id, index: disproof.steps.length, playerId: seat.id, canDisprove };
  disproof.steps.push(step);
  disproof.nextAt = now + DISPROOF_STEP_MS;
  if (canDisprove) suggestion.responderId = seat.id;
  else suggestion.passedPlayerIds.push(seat.id);
  return { type: "disproof-step", version: table.version + 1, turn: turn.number, step };
}

export function nextDisproofAlarm(table: Table): number | null {
  return table.status === "active" && table.turn?.phase === "disprove"
    ? table.suggestion?.disproof?.nextAt ?? null
    : null;
}

export function advanceDisproof(table: Table, now: number): { event: DisproofStepEvent | null } | null {
  const deadline = nextDisproofAlarm(table);
  if (deadline === null || now < deadline) return null;
  const suggestion = table.suggestion!;
  const turn = table.turn!;
  suggestion.disproof!.nextAt = null;
  if (suggestion.responderId === null) return { event: announceDisproofStep(table, turn, suggestion, now) };
  // Every matching hand waits for an explicit choice after the same public beat.
  return { event: null };
}

function disprove(table: Table, player: Player, turn: Turn, command: Extract<Command, { type: "disprove" }>) {
  const suggestion = table.suggestion;
  if (turn.phase !== "disprove" || !suggestion || suggestion.id !== command.suggestionId ||
    nextDisproofAlarm(table) !== null) {
    throw new TableError(409, "That suggestion is no longer awaiting disproof");
  }
  if (suggestion.responderId !== player.id) throw new TableError(403, "Only the responder may disprove");
  if (!matchingCards(player, suggestion.cards).includes(command.cardId)) {
    throw new TableError(409, "Choose an eligible card from your hand");
  }
  showCard(table, player, turn, suggestion, command.cardId);
}

function showCard(table: Table, responder: Player, turn: Turn, suggestion: Suggestion, cardId: string) {
  const suggester = table.players.find(({ id }) => id === suggestion.playerId)!;
  const receipt = { suggestionId: suggestion.id, responderId: responder.id, cardId, turn: turn.number };
  suggester.shownCards.push(receipt);
  (table.pendingCardReturns ??= []).push({ ...receipt, playerId: suggester.id });
  (responder.sentCards ??= []).push({ suggestionId: suggestion.id, playerId: suggester.id, cardId });
  suggestion.turn ??= turn.number;
  suggestion.status = "disproved";
  recordSuggestionResult(table, turn, suggestion);
}

function recordSuggestionResult(table: Table, turn: Turn, suggestion: Suggestion) {
  (table.suggestionHistory ??= []).push(suggestion);
  if (suggestion.status === "undisproved") {
    const suggester = table.players.find(({ id }) => id === suggestion.playerId)?.name ?? "The detective";
    enqueueMoment(table, {
      id: `suggestion-${suggestion.id}`, turn: turn.number, kind: "suggestion",
      title: "Suggestion Result", message: `Nobody could disprove ${suggester}’s suggestion.`,
    });
  }
  completeAction(table, turn);
}

function returnCards(table: Table, reason: ReturnedCard["reason"], shouldReturn: (card: CardTransfer) => boolean) {
  if (!table.pendingCardReturns?.length) return;
  table.pendingCardReturns = table.pendingCardReturns.filter((receipt) => {
    if (!shouldReturn(receipt)) return true;
    const { responderId, ...returned } = receipt;
    const responder = table.players.find(({ id }) => id === responderId)!;
    (responder.returnedCards ??= []).push({ ...returned, reason });
    return false;
  });
}

function timedInterruptionCount(table: Table): number {
  return (table.turnInHistory ?? (table.lastTurnIn ? [table.lastTurnIn] : []))
    .findLast(({ interruptionCount }) => interruptionCount !== undefined)?.interruptionCount ?? 0;
}

function startTurnIn(table: Table, announcement: TurnInAnnouncement, playerIds: string[]) {
  (table.turnInHistory ??= table.lastTurnIn ? [table.lastTurnIn] : []).push(announcement);
  table.lastTurnIn = announcement;
  table.turnIn = { playerIds, choices: {} };
  enqueueMoment(table, turnInMoment(announcement));
}

function scheduleLocationTurnIn(table: Table, turn: Turn): boolean {
  if (table.turnIn || (turn.phase !== "move" && turn.phase !== "complete") ||
    !table.locationTurnInAfterClue || (table.butlerHistory?.length ?? 0) < table.locationTurnInAfterClue || table.turnInHistory?.some(({ scope }) => scope === "location")) {
    return false;
  }
  const eligible = table.players.filter(({ retired, hand }) => !retired && hand.length > 0);
  let room: typeof LOCATIONS[number] | undefined;
  let players: Player[] = [];
  for (const location of LOCATIONS) {
    const occupants = eligible.filter(({ roomId }) => roomId === location.id);
    if (occupants.length <= players.length) continue;
    room = location;
    players = occupants;
  }
  if (!room) return false;
  const playerIds = players.map(({ id }) => id);
  const names = new Intl.ListFormat("en").format(players.map(({ name }) => name));
  startTurnIn(table, {
    id: crypto.randomUUID(), turn: turn.number, type: "turn_in_card", scope: "location",
    roomId: room.id, playerIds,
    message: `Inspector Brown calls on the detectives in the ${room.name}. ${names} must ${players.length === 1 ? "" : "each "}turn in one card face up in the Evidence Room.`,
  }, playerIds);
  return true;
}

function takeInterruption(table: Table, { interruption }: Extract<Command, { type: "interruption" }>) {
  const { type, message, interruptionCount } = interruption;
  const previousCount = timedInterruptionCount(table);
  if (interruptionCount <= previousCount) return;
  if (table.caseProgress && interruptionCount !== previousCount + 1) {
    throw new TableError(409, "That Inspector interruption is out of sequence");
  }
  const turn = table.turn;
  if (table.status !== "active" || !turn) throw new TableError(409, "The table is not active");
  if (table.turnIn || (turn.phase !== "move" && turn.phase !== "complete")) {
    throw new TableError(409, "Complete the current action before the Inspector interruption");
  }
  retireEmptyHands(table);
  const active = table.players.filter(({ retired }) => !retired);
  const scope = "everyone";
  const minimum = 1;
  const playerIds = active.filter(({ hand }) => hand.length >= minimum).map(({ id }) => id);
  const announcement = { id: crypto.randomUUID(), turn: turn.number, type, scope, message, interruptionCount } as const;
  if (!playerIds.length) {
    (table.turnInHistory ??= table.lastTurnIn ? [table.lastTurnIn] : []).push(announcement);
    table.lastTurnIn = announcement;
    endPlay(table, "finished");
    return;
  }
  startTurnIn(table, announcement, playerIds);
}

function retireEmptyHands(table: Table) {
  for (const player of table.players) {
    if (player.hand.length === 0) player.retired = true;
  }
}

function chooseTurnIn(table: Table, player: Player, command: Extract<Command, { type: "choose-turn-in" }>) {
  const { turnInId, cardId } = command;
  const passage = table.passageChoice;
  if (passage?.outcome === "dropped-evidence" && passage.id === turnInId) {
    dropPassageCard(table, player, passage, cardId, command.turn);
    return;
  }
  const announcement = table.lastTurnIn;
  const turnIn = table.turnIn;
  if (!turnIn || announcement?.id !== turnInId || announcement.turn !== command.turn) {
    const reveal = table.publicCardEvents?.find(({ id, turn }) => id === turnInId && turn === command.turn);
    if (reveal?.cards.some((card) => card.playerId === player.id && card.cardId === cardId)) return;
    throw new TableError(409, "That Inspector interruption is no longer active");
  }
  if (!turnIn.playerIds.includes(player.id)) throw new TableError(403, "Inspector Brown did not ask you to turn in a card");
  if (!player.hand.includes(cardId)) throw new TableError(409, "Choose a card from your hand");
  turnIn.choices[player.id] = cardId;
  resolveTurnIn(table, turnIn, announcement);
}

function resolveTurnIn(table: Table, turnIn: TurnIn, announcement: TurnInAnnouncement) {
  if (table.moments?.some((moment) => moment.kind === "turn-in" && moment.turnInId === announcement.id) ||
    !turnIn.playerIds.every((id) => turnIn.choices[id])) return;

  const cards = turnIn.playerIds.map((playerId) => ({ playerId, cardId: turnIn.choices[playerId] }));
  for (const card of cards) {
    const contributor = table.players.find(({ id }) => id === card.playerId)!;
    contributor.hand = contributor.hand.filter((held) => held !== card.cardId);
  }
  revealCards(table, { id: announcement.id, turn: announcement.turn, type: "long-game-turn-in", cards });
  table.turnIn = null;
  // Owner rule (Dec 5, 2026): turning in your last card puts you out.
  retireEmptyHands(table);
  if (!table.players.some(({ retired }) => !retired)) return endPlay(table, "finished");
  const turn = table.turn!;
  if (table.players.find(({ id }) => id === turn.playerId)?.retired) nextTurn(table, turn);
}

function accuse(table: Table, player: Player, turn: Turn, cards: CaseCards) {
  if (player.roomId !== EVIDENCE_ROOM) throw new TableError(409, "Accuse from the Evidence Room");
  const solution = table.solution!;
  const correctCount = Object.entries(solution).filter(
    ([category, card]) => cards[category as keyof CaseCards] === card
  ).length;
  const correct = correctCount === 4;
  const accusation = { playerId: player.id, turn: turn.number, correct, correctCount };
  (table.accusationHistory ??= table.lastAccusation ? [table.lastAccusation] : []).push(accusation);
  table.lastAccusation = accusation;
  player.lastAccusation = { ...accusation, cards };
  if (correct) {
    table.winnerPlayerId = player.id;
    endPlay(table, "finished");
    return;
  }
  let surrenderCount: number | undefined;
  if (table.rules.wrongAccusation === "surrender") {
    const debt = 4 - correctCount;
    if (debt <= player.hand.length) {
      player.surrenderCount = surrenderCount = debt;
      turn.phase = "surrender";
    } else {
      surrenderCards(table, player, player.hand);
      player.retired = true;
    }
  } else {
    player.retired = table.rules.wrongAccusation === "retire";
  }
  const verdict = `${player.name}’s accusation was incorrect.`;
  const message = player.retired ? `${verdict} ${player.name} is eliminated from the case.`
    : surrenderCount ? `${verdict} Surrender ${surrenderCount} ${surrenderCount === 1 ? "card" : "cards"} to the Evidence Room.`
    : verdict;
  enqueueMoment(table, {
    id: `acc-${turn.number}-${player.id}`, turn: turn.number, kind: "accusation",
    title: "Accusation Incorrect", message, playerId: player.id, suspectId: player.suspectId,
    correctCount, surrenderCount: player.retired ? 0 : surrenderCount,
  });
  if (surrenderCount === undefined) nextTurn(table, turn);
}

function surrenderCards(table: Table, player: Player, cards: string[], id = `surrender-${table.turn!.number}`) {
  player.hand = player.hand.filter((card) => !cards.includes(card));
  revealCards(table, {
    id, type: "surrender", turn: table.turn!.number,
    cards: cards.map((cardId) => ({ cardId, playerId: player.id })),
  });
  player.surrenderCount = 0;
}

function leaveTable(table: Table, player: Player, now: number): DisproofStepEvent | null {
  player.token = "";
  if (table.status === "lobby") {
    table.players = table.players.filter(({ id }) => id !== player.id);
    if (table.startRequest?.playerId === player.id) delete table.startRequest;
    return null;
  }
  const turn = table.turn;
  if (table.status !== "active" || !turn) return null;

  player.retired = true;
  returnCards(table, "automatic", ({ playerId, responderId }) => player.id === playerId || player.id === responderId);
  surrenderCards(table, player, player.hand, `leave-${player.id}`);
  // Bots never play on alone once every human detective has left the table.
  if (!table.players.some(({ retired }) => !retired) || !table.players.some(({ bot, token }) => !bot && token)) {
    endPlay(table, "finished");
    return null;
  }

  if (table.turnIn) {
    table.turnIn.playerIds = table.turnIn.playerIds.filter((id) => id !== player.id);
    delete table.turnIn.choices[player.id];
    resolveTurnIn(table, table.turnIn, table.lastTurnIn!);
    return null;
  }
  if (turn.playerId === player.id) {
    if (turn.phase === "disprove") table.suggestion = null;
    nextTurn(table, turn);
  } else if (table.passageChoice?.outcome === "peek" && !passageTargets(table, turn.playerId).length) {
    delete table.passageChoice;
    const mover = table.players.find(({ id }) => id === turn.playerId)!;
    announcePassage(table, mover, turn.number, "peek");
  } else if (turn.phase === "disprove" && table.suggestion?.responderId === player.id) {
    const suggestion = table.suggestion;
    suggestion.responderId = null;
    if (nextDisproofAlarm(table) === null) return announceDisproofStep(table, turn, suggestion, now);
  }
  return null;
}

export function applyCommand(table: Table, audience: Audience, command: Command, now = Date.now()): TableEvent | null {
  const hadTurnIn = !!table.turnIn;
  const passageChoice = table.passageChoice;
  const lastTurnIn = table.lastTurnIn;
  const headMomentId = table.moments?.[0]?.id;
  const event = apply(table, audience, command, now);
  const privateOnly = command.type === "pad" || command.type === "ack-shown-card" || command.type === "ack-accusation"
    || (command.type === "choose-turn-in" && (!hadTurnIn || !!table.turnIn) && passageChoice === table.passageChoice)
    || (command.type === "choose-passage-target" && passageChoice === table.passageChoice)
    || (command.type === "interruption" && lastTurnIn === table.lastTurnIn)
    || (command.type === "continue-moment" && command.momentId !== headMomentId);
  if (!privateOnly) advanceCaseClock(table, now);
  return event;
}

function apply(table: Table, audience: Audience, command: Command, now: number): TableEvent | null {
  if (command.type === "continue-moment") {
    if (audience.role !== "host" && !(audience.role === "player" && table.players.some(
      ({ id, bot, token }) => id === audience.playerId && !bot && token
    ))) {
      throw new TableError(403, "Only a human detective or the host may continue a moment");
    }
    const head = table.moments?.[0];
    // Item 145 (owner): only the main screen (host) may continue the Inspector's summons.
    if (head?.id === command.momentId && head.kind === "turn-in" && audience.role !== "host") {
      throw new TableError(403, "Continue the Inspector's summons on the main screen");
    }
    if (head?.id === command.momentId) {
      table.moments!.shift();
      if (head.kind === "turn-in" && table.turnIn && table.lastTurnIn?.id === head.turnInId) {
        resolveTurnIn(table, table.turnIn, table.lastTurnIn);
      }
    }
    return null;
  }
  if (command.type === "deal" || command.type === "close" || command.type === "interruption") {
    if (audience.role !== "host") throw new TableError(403, "Host authorization required");
    if (command.type === "deal") deal(table, command);
    else if (command.type === "interruption") {
      const deadline = interruptionDeadline(table);
      if (command.interruption.nextAtMinutes !== undefined &&
        command.interruption.interruptionCount > timedInterruptionCount(table) &&
        (caseClockPaused(table) || (deadline !== null && now < deadline))) {
        throw new TableError(409, "The Inspector interruption is not due yet");
      }
      takeInterruption(table, command);
    }
    else endPlay(table, "closed");
    return null;
  }
  if (audience.role !== "player") throw new TableError(403, "Player authorization required");
  const player = table.players.find(({ id }) => id === audience.playerId)!;
  if (command.type === "leave") {
    return leaveTable(table, player, now);
  }
  if (command.type === "request-start") {
    if (table.status !== "lobby") throw new TableError(409, "This table has already left the lobby");
    if (leadDetective(table)?.id !== player.id) throw new TableError(403, "Only the lead detective may request a case");
    const themeId = command.themeId ?? null;
    if (table.startRequest?.themeId !== themeId) table.startRequest = { playerId: player.id, themeId };
    return null;
  }
  if (command.type === "pad") {
    if (command.notes !== undefined) player.notes = command.notes;
    if (command.eliminations !== undefined) player.eliminations = command.eliminations;
    return null;
  }
  if (command.type === "ack-accusation") {
    if (player.lastAccusation?.turn === command.turn) player.acknowledgedAccusationTurn = command.turn;
    return null;
  }
  if (command.type === "ack-shown-card") {
    const receipt = player.shownCards.find(({ suggestionId, source }) => suggestionId === command.suggestionId && !source);
    if (!receipt) throw new TableError(403, "Only the suggester may return this card");
    if (receipt.turn !== command.turn) throw new TableError(409, "That receipt belongs to a different turn");
    returnCards(table, "acknowledged", ({ suggestionId }) => suggestionId === command.suggestionId);
    return null;
  }
  if (command.type === "choose-turn-in") {
    chooseTurnIn(table, player, command);
    return null;
  }
  if (command.type === "choose-passage-target") {
    choosePassageTarget(table, player, command);
    return null;
  }
  if (table.turnIn) throw new TableError(409, "Complete the Inspector interruption to continue");
  const turn = table.turn;
  if (!turn || table.status !== "active" || turn.number !== command.turn) {
    throw new TableError(409, "That turn is no longer active");
  }
  if (command.type === "disprove") {
    disprove(table, player, turn, command);
    return null;
  }
  if (turn.playerId !== player.id) throw new TableError(403, "It is not your turn");
  if (table.passageChoice) throw new TableError(409, "Resolve the secret passage outcome before taking an action");
  if (turn.phase === "disprove") throw new TableError(409, "Wait for the responder");
  if (turn.phase === "surrender") {
    if (command.type !== "surrender" || command.cardIds.length !== player.surrenderCount ||
      new Set(command.cardIds).size !== command.cardIds.length ||
      !command.cardIds.every((card) => player.hand.includes(card))) {
      throw new TableError(409, "Choose the required cards from your hand");
    }
    surrenderCards(table, player, command.cardIds);
    nextTurn(table, turn);
    return null;
  }
  if (turn.phase === "observation") {
    if (command.type !== "answer-observation") throw new TableError(409, "Finish the observation challenge");
    const search = table.search;
    if (search && search.playerId === player.id && search.turn === turn.number) {
      const correct = command.choice === search.answer;
      const cardId = correct ? searchReward(table, player) : null;
      player.lastSearch = { turn: turn.number, sceneId: search.sceneId, question: search.question, choices: search.choices,
        choice: command.choice, answer: search.answer, cardId, box: search.box };
      if (correct) (player.searchSolved ??= []).push(player.roomId);
      // Owner: everyone learns only right or wrong, with the main screen zoomed in on the proof. The question, the
      // answer and the card stay private so the questions stay fresh.
      enqueueMoment(table, {
        id: `search-${turn.number}-${player.id}`, turn: turn.number, kind: "search",
        title: correct ? "Well spotted" : "Missed it",
        message: `${player.name} searched the room and ${correct ? "got it right" : "got it wrong"}.`,
        playerId: player.id, suspectId: player.suspectId, sceneId: search.sceneId, roomId: player.roomId, correct,
        box: search.box,
      });
      (player.observations ??= []).push({ turn: turn.number, roomId: player.roomId, cardId });
      table.search = undefined;
      completeAction(table, turn);
      return null;
    }
    const item = itemInRoom(table, player.roomId);
    if (!item) throw new TableError(409, "That observation is unavailable");
    (player.observations ??= []).push({
      turn: turn.number, roomId: item.roomId, cardId: command.choice === item.answer ? item.cardId! : null,
    });
    completeAction(table, turn);
    return null;
  }
  if (command.type === "surrender" || command.type === "answer-observation") {
    throw new TableError(409, "That action is unavailable");
  }
  if (command.type === "end-turn") {
    const stranded = turn.phase === "move" && availableDestinations(table, player.roomId, turn.number).length === 0;
    if (table.rules.turnMode === "dvd" && turn.phase !== "complete" && !stranded) {
      throw new TableError(409, "Move and take an action before ending the turn");
    }
    nextTurn(table, turn);
    return null;
  }
  if (turn.phase === "complete") throw new TableError(409, "End the turn to continue");
  if (table.rules.turnMode === "dvd" && turn.phase === "move" && command.type !== "move") {
    throw new TableError(409, "Move before taking an action");
  }

  switch (command.type) {
    case "move": {
      const target = availableDestinations(table, player.roomId, turn.number)
        .find(({ roomId, via }) => roomId === command.roomId && via === command.via);
      if (turn.phase !== "move" || !target) throw new TableError(409, "That move is unavailable");
      const fromRoomId = player.roomId;
      player.roomId = target.roomId;
      turn.phase = "action";
      if (table.suggestion?.turn !== turn.number) table.suggestion = null;
      if (target.via === "secret-passage") takePassage(table, player, turn);
      return {
        type: "move", version: table.version + 1, turn: turn.number,
        playerId: player.id, suspectId: player.suspectId, fromRoomId,
        toRoomId: target.roomId, via: target.via,
      };
    }
    case "suggest":
      return suggest(table, player, turn, command.cards, now);
    case "summon-butler": {
      if (!butlerAvailable(table)) throw new TableError(409, "Ashe is unavailable");
      drawPantryCard(table, player, turn.number);
      const text = table.butlerClues.shift();
      if (text) {
        const testimony = { turn: turn.number, text };
        (table.butlerHistory ??= table.lastButlerClue ? [table.lastButlerClue] : []).push(testimony);
        table.lastButlerClue = testimony;
        enqueueMoment(table, {
          id: `butler-${turn.number}`, turn: turn.number, kind: "butler",
          title: "Ashe’s Testimony", message: text,
        });
      }
      completeAction(table, turn);
      break;
    }
    case "read-inspector-note": {
      const note = availableNotes(table).find(({ id }) => id === command.noteId);
      if (!note || player.inspectorNotes.some(({ id }) => id === note.id)) {
        throw new TableError(409, "That Inspector note is unavailable");
      }
      player.inspectorNotes.push(note);
      completeAction(table, turn);
      break;
    }
    case "search-room":
      if (player.roomId === EVIDENCE_ROOM) throw new TableError(409, "There is nothing to search in the Evidence Room");
      table.suggestion = null;
      table.searchRooms ??= pickSearchRooms(searchableRooms());
      if (!searchRoomsFor(table, player).includes(player.roomId)) throw new TableError(409, "There is nothing to search in this room");
      const dev = isDevCase(table);
      table.search = { ...makeSearch(pickSearchScene(dev, player.roomId), table.searchAsked ?? [], Math.random, dev),
        playerId: player.id, turn: turn.number, startedAt: now };
      (table.searchAsked ??= []).push(table.search.questionId);
      turn.phase = "observation";
      break;
    case "look-at-item":
      if (!itemInRoom(table, player.roomId)) throw new TableError(409, "There is no item to inspect in this room");
      table.suggestion = null;
      turn.phase = "observation";
      break;
    case "accuse":
      if (player.roomId === EVIDENCE_ROOM) table.suggestion = null;
      accuse(table, player, turn, command.cards);
      break;
  }
  return null;
}

function privateSnapshot(table: Table, player: Player) {
  const shown = new Set(player.shownCards.map(({ cardId }) => cardId));
  const held = new Set(player.hand);
  const inspected = new Set((player.observations ?? []).flatMap(({ cardId }) => cardId ? [cardId] : []));
  const evidence = new Set(table.evidence);
  const autoMarks = Array.from(new Set([...held, ...shown, ...inspected, ...evidence]), (cardId) => ({
    cardId,
    sources: [...(held.has(cardId) ? ["held"] : []), ...(shown.has(cardId) ? ["shown"] : []),
      ...(inspected.has(cardId) ? ["inspected"] : []), ...(evidence.has(cardId) ? ["public"] : [])],
  }));
  const suggestion = table.suggestion;
  const disproofOptions = suggestion?.status === "awaiting-disproof" && suggestion.responderId === player.id &&
    nextDisproofAlarm(table) === null
    ? matchingCards(player, suggestion.cards)
    : [];
  const searching = table.turn?.phase === "observation" && table.search?.playerId === player.id ? table.search : undefined;
  const challenge = table.turn?.phase === "observation" && table.turn.playerId === player.id && !searching
    ? itemInRoom(table, player.roomId) : undefined;
  const pending = table.pendingCardReturns ?? [];
  const turnIn = table.turnIn?.playerIds.includes(player.id) ? {
    ...table.lastTurnIn!, cardIds: player.hand,
    selectedCardId: table.turnIn.choices[player.id] ?? null,
  } : null;
  const choice = table.passageChoice;
  const passageChoice = choice?.playerId === player.id ? {
    id: choice.id, turn: choice.turn,
    ...(choice.outcome === "peek" ? {
      outcome: choice.outcome, targetPlayerIds: passageTargets(table, player.id).map(({ id }) => id),
    } : { outcome: choice.outcome, cardIds: player.hand }),
  } : null;
  return {
    playerId: player.id, privateVersion: player.privateVersion ?? 0,
    hand: player.hand, shownCards: player.shownCards, autoMarks,
    sentCards: player.sentCards ?? [], observations: player.observations ?? [],
    pendingShownCards: pending.filter(({ playerId }) => playerId === player.id)
      .map(({ suggestionId, responderId, cardId, turn }) => ({ suggestionId, responderId, cardId, turn })),
    pendingSentCards: pending.filter(({ responderId }) => responderId === player.id)
      .map(({ suggestionId, playerId, cardId }) => ({ suggestionId, playerId, cardId })),
    returnedCards: player.returnedCards ?? [], turnIn, passageChoice,
    observation: searching ? { scene: "", sceneId: searching.sceneId, question: searching.question, choices: searching.choices }
      : challenge ? { scene: challenge.scene, question: challenge.question, choices: challenge.choices } : null,
    lastSearch: player.lastSearch ?? null,
    peekedCards: player.peekedCards ?? [],
    surrenderCount: player.surrenderCount ?? 0,
    surrenderOptions: table.turn?.phase === "surrender" && table.turn.playerId === player.id
      ? player.hand : [],
    lastButlerDraw: player.lastButlerDraw ?? null,
    unreadInspectorNoteIds: availableNotes(table)
      .filter(({ id }) => !player.inspectorNotes.some((note) => note.id === id))
      .map(({ id }) => id),
    notes: player.notes, eliminations: player.eliminations, disproofOptions,
    lastAccusation: player.lastAccusation,
    pendingAccusation: player.lastAccusation?.turn === player.acknowledgedAccusationTurn
      ? null : player.lastAccusation,
    inspectorNotes: player.inspectorNotes,
  };
}

function turnActions(table: Table, player: Player | undefined, moves: Destination[]): Command["type"][] {
  const turn = table.turn;
  if (!turn || !player || table.turnIn || table.passageChoice) return [];
  const flexible = table.rules.turnMode === "flexible";
  switch (turn.phase) {
    case "complete": return ["end-turn"];
    case "surrender": return ["surrender"];
    case "observation": return ["answer-observation"];
    case "disprove": return [];
    case "move":
      if (!flexible) return moves.length ? ["move"] : ["end-turn"];
      break;
  }
  const actions: Command["type"][] = ["suggest"];
  if (moves.length) actions.push("move");
  if (flexible) actions.push("end-turn");
  if (player.roomId === EVIDENCE_ROOM) actions.push("accuse");
  if (butlerAvailable(table)) actions.push("summon-butler");
  if (itemInRoom(table, player.roomId)) actions.push("look-at-item");
  if (searchRoomsFor(table, player).includes(player.roomId)) actions.push("search-room");
  if (availableNotes(table).length) {
    actions.push("read-inspector-note");
  }
  return actions;
}

export function snapshot(table: Table, audience: Audience) {
  const activePlayer = table.players.find(({ id }) => id === table.turn?.playerId);
  const legalDestinations = !table.turnIn && table.turn?.phase === "move" && activePlayer
    ? availableDestinations(table, activePlayer.roomId, table.turn.number)
    : [];
  const suggestion = table.status === "active" &&
    (table.suggestion?.turn !== undefined || table.turn?.phase === "disprove") ? table.suggestion : null;
  const disproofSteps = suggestion?.disproof?.steps ?? [];
  const result = {
    table: {
      code: table.code, status: table.status, version: table.version, rules: table.rules,
      players: table.players.map(({ id, name, suspectId, retired, bot }) => ({
        id, name, suspectId, retired, ...(bot ? { bot: true } : {}),
      })),
      leadPlayerId: leadDetective(table)?.id ?? null,
      startRequest: table.startRequest ?? null,
      positions: Object.fromEntries(table.players.map(({ suspectId, roomId }) => [suspectId, roomId])),
      // Item 172: the main screen counts in, then shows the room; the searcher answers on their phone afterwards.
      // Only the picture is public; the question and its answer stay private.
      search: table.status === "active" && table.turn?.phase === "observation" && table.search ? {
        playerId: table.search.playerId, sceneId: table.search.sceneId, countInMs: SEARCH_COUNT_IN_MS, lookMs: SEARCH_LOOK_MS,
        // Negative once the room has been shown, so a reloaded phone goes straight to its question.
        startsInMs: (table.search.startedAt ?? Date.now()) + SEARCH_COUNT_IN_MS - Date.now(),
      } : null,
      evidence: table.evidence, pantryCount: table.pantry.length,
      publicCardEvents: publicCardEvents(table),
      turnIn: table.turnIn ? table.lastTurnIn! : null,
      lastTurnIn: table.lastTurnIn ?? null,
      turnInHistory: table.turnInHistory ?? (table.lastTurnIn ? [table.lastTurnIn] : []),
      butlerAvailable: butlerAvailable(table),
      lastButlerClue: table.lastButlerClue,
      butlerHistory: table.butlerHistory ?? (table.lastButlerClue ? [table.lastButlerClue] : []),
      butlerClueCount: table.caseProgress?.totalClues ?? null,
      caseSettings: table.caseProgress?.settings ?? null,
      startedAt: table.caseProgress?.startedAt ?? null,
      caseStory: table.narrative ? {
        setting: table.narrative.setting ?? "",
        atmosphere: table.narrative.atmosphere ?? "",
      } : null,
      turnOrder: table.turnOrder ?? table.players.map(({ id }) => id),
      lockedRooms: table.caseProgress?.lockedRooms ?? [],
      announcements: table.announcements ?? [],
      moments: (table.moments ?? []).map((moment, index) => ({
        ...moment,
        expiresAt: index === 0 && table.momentDeadline?.id === moment.id ? table.momentDeadline.at : null,
        durationMs: moment.kind === "turn-in" || moment.kind === "accusation" ? null : readingTime(moment),
      })),
      clockPaused: caseClockPaused(table),
      nextInterruptionAt: interruptionDeadline(table),
      inspectorNoteIds: availableNotes(table).map(({ id }) => id),
      itemRooms: (table.observations ?? []).flatMap(({ cardId, roomId }) => cardId ? [roomId] : []),
      /** Item 173: the two board rooms that hold a search this game (marked on the boards). */
      searchRooms: openSearchRooms(table),
      /** Item 182: features still waiting on the pacing schedule (phones show them greyed out). */
      pacingLocked: table.caseProgress?.paced ? (Object.keys(PACE) as PaceKey[]).filter((key) => !paceOpen(table, key)) : [],
      passageWalk: table.status === "active" ? table.passageWalk ?? null : null,
      turn: table.turn ? { ...table.turn, legalDestinations, actions: turnActions(table, activePlayer, legalDestinations) } : null,
      suggestion: suggestion ? publicSuggestion(suggestion) : null,
      disproofSteps,
      currentDisproofStep: nextDisproofAlarm(table) === null ? null : disproofSteps.at(-1) ?? null,
      suggestionHistory: (table.suggestionHistory ?? []).map(publicSuggestion),
      lastAccusation: table.lastAccusation,
      accusationHistory: table.accusationHistory ?? (table.lastAccusation ? [table.lastAccusation] : []),
      winnerPlayerId: table.winnerPlayerId,
      // A finished case always opens the Case File, even when nobody solved it.
      revealedSolution: table.status === "finished" ? table.solution : null,
      opening: table.narrative?.opening ?? null,
      closing: table.winnerPlayerId ? table.narrative?.closing ?? null : null,
    },
  };
  if (audience.role !== "player") return result;
  const player = table.players.find(({ id }) => id === audience.playerId)!;
  return { ...result, me: privateSnapshot(table, player) };
}

function publicSuggestion({ turn, id, playerId, cards, status, responderId, passedPlayerIds }: Suggestion): Omit<Suggestion, "disproof"> {
  return { id, playerId, cards, status, responderId, passedPlayerIds, ...(turn !== undefined ? { turn } : {}) };
}
