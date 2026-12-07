import { ITEMS, LOCATIONS, SUSPECTS, TIME_PERIODS } from "../data/game-elements";
import type { snapshot } from "./model";
import {
  destinations, EVIDENCE_ROOM,
  type CaseCards, type Command, type Destination, type Rules, type SuggestionCards,
} from "./rules";

type PlayerSnapshot = Extract<ReturnType<typeof snapshot>, { me: unknown }>;
export type BotView = PlayerSnapshot;

type CaseField = keyof CaseCards;

const CATEGORY_IDS: Record<CaseField, string[]> = {
  suspectId: SUSPECTS.map(({ id }) => id),
  itemId: ITEMS.map(({ id }) => id),
  locationId: LOCATIONS.map(({ id }) => id),
  timeId: TIME_PERIODS.map(({ id }) => id),
};

const BOT_NAMES: Record<string, string> = {
  S01: "Bot Scarlet",
  S02: "Bot Mustard",
  S03: "Bot White",
  S04: "Bot Green",
  S05: "Bot Peacock",
  S06: "Bot Plum",
  S07: "Bot Meadow-Brook",
  S08: "Bot Azure",
  S09: "Bot Lavender",
  S10: "Bot Rusty",
};

export interface BotDelays {
  move: [number, number];
  action: [number, number];
  disprove: [number, number];
  observation: [number, number];
  surrender: [number, number];
  endTurn: [number, number];
  turnIn: [number, number];
  ack: [number, number];
}

export const DEFAULT_BOT_DELAYS: BotDelays = {
  move: [1500, 2400],
  action: [2400, 3400],
  disprove: [1500, 2400],
  observation: [1800, 2800],
  surrender: [1800, 2500],
  endTurn: [900, 1400],
  turnIn: [1800, 2800],
  ack: [2000, 3000],
};

function randomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  return crypto.getRandomValues(new Uint32Array(1))[0] % maxExclusive;
}

function pickRandom<T>(items: readonly T[]): T {
  return items[randomInt(items.length)];
}

export function pickDelay([min, max]: [number, number]): number {
  if (max <= min) return Math.max(0, min);
  return min + randomInt(max - min + 1);
}

export function botNameForSuspect(suspectId: string): string {
  return BOT_NAMES[suspectId] ?? "Bot Detective";
}

export function pickFreeSuspect(taken: Iterable<string>): string | null {
  const used = new Set(taken);
  const free = SUSPECTS.map(({ id }) => id).filter((id) => !used.has(id));
  return free.length ? pickRandom(free) : null;
}

export interface BotKnowledge {
  eliminated: Set<string>;
  proven: Partial<CaseCards>;
  candidates: Record<CaseField, string[]>;
  knownSolution: CaseCards | null;
  uninspectedItemRooms: string[];
  undisprovedItems: Set<string>;
}

/**
 * Computes what a bot legitimately knows using ONLY its own player snapshot
 * (hand, shown cards, inspected items, public evidence, and public suggestion history).
 */
export function deduceBotKnowledge(view: BotView): BotKnowledge {
  const { table, me } = view;
  const eliminated = new Set<string>();
  for (const id of me.hand) eliminated.add(id);
  for (const { cardId } of me.shownCards) eliminated.add(cardId);
  for (const { cardId } of me.sentCards) eliminated.add(cardId);
  for (const { cardId } of me.observations) {
    if (cardId) eliminated.add(cardId);
  }
  for (const id of table.evidence) eliminated.add(id);
  for (const { cardId } of me.autoMarks) eliminated.add(cardId);

  const proven: Partial<CaseCards> = {};
  const undisprovedItems = new Set<string>();
  const nonItemFields: CaseField[] = ["suspectId", "locationId", "timeId"];

  for (const entry of table.suggestionHistory) {
    if (entry.playerId !== me.playerId || entry.status !== "undisproved") continue;
    for (const field of nonItemFields) {
      const cardId = entry.cards[field];
      if (cardId && !eliminated.has(cardId)) proven[field] = cardId;
    }
    if (entry.cards.itemId && !eliminated.has(entry.cards.itemId)) {
      undisprovedItems.add(entry.cards.itemId);
    }
  }

  const candidates = {} as Record<CaseField, string[]>;
  for (const field of Object.keys(CATEGORY_IDS) as CaseField[]) {
    const fixed = proven[field];
    if (fixed) {
      candidates[field] = [fixed];
      continue;
    }
    const remaining = CATEGORY_IDS[field].filter((id) => !eliminated.has(id));
    candidates[field] = remaining.length ? remaining : [CATEGORY_IDS[field][0]];
    if (candidates[field].length === 1) proven[field] = candidates[field][0];
  }

  const knownSolution = (Object.keys(CATEGORY_IDS) as CaseField[]).every((field) => candidates[field].length === 1)
    ? {
      suspectId: candidates.suspectId[0],
      itemId: candidates.itemId[0],
      locationId: candidates.locationId[0],
      timeId: candidates.timeId[0],
    }
    : null;

  const inspectedRooms = new Set(me.observations.filter(({ cardId }) => cardId !== null).map(({ roomId }) => roomId));
  const uninspectedItemRooms = table.itemRooms.filter((roomId) => !inspectedRooms.has(roomId));

  return { eliminated, proven, candidates, knownSolution, uninspectedItemRooms, undisprovedItems };
}

function bfsDistance(start: string, targets: Set<string>, rules: Rules, allowEvidenceTransit: boolean): number {
  if (targets.has(start)) return 0;
  const visited = new Set<string>([start]);
  const queue: Array<[string, number]> = [[start, 0]];
  while (queue.length) {
    const [room, dist] = queue.shift()!;
    for (const { roomId } of destinations(rules, room)) {
      if (visited.has(roomId)) continue;
      if (targets.has(roomId)) return dist + 1;
      if (!allowEvidenceTransit && roomId === EVIDENCE_ROOM) continue;
      visited.add(roomId);
      queue.push([roomId, dist + 1]);
    }
  }
  return Infinity;
}

function pickNearestDestination(
  legal: Destination[],
  targets: Set<string>,
  rules: Rules,
  allowEvidenceTarget: boolean
): Destination {
  let bestDist = Infinity;
  let best: Destination[] = [];
  for (const option of legal) {
    const dist = bfsDistance(option.roomId, targets, rules, allowEvidenceTarget);
    if (dist < bestDist) {
      bestDist = dist;
      best = [option];
    } else if (dist === bestDist) {
      best.push(option);
    }
  }
  return pickRandom(best.length ? best : legal);
}

function pickBotMove(view: BotView, knowledge: BotKnowledge): Command {
  const { table } = view;
  const turn = table.turn!.number;
  const legal = table.turn!.legalDestinations;
  if (!legal.length) return { type: "end-turn", turn };

  if (knowledge.knownSolution) {
    const direct = legal.find(({ roomId }) => roomId === EVIDENCE_ROOM);
    if (direct) return { type: "move", turn, roomId: direct.roomId, via: direct.via };
    const chosen = pickNearestDestination(legal, new Set([EVIDENCE_ROOM]), table.rules, true);
    return { type: "move", turn, roomId: chosen.roomId, via: chosen.via };
  }

  const nonEvidence = legal.filter(({ roomId }) => roomId !== EVIDENCE_ROOM);
  const pool = nonEvidence.length ? nonEvidence : legal;

  const targets = new Set<string>();
  const nonItemsSolved = knowledge.candidates.suspectId.length === 1 &&
    knowledge.candidates.locationId.length === 1 &&
    knowledge.candidates.timeId.length === 1;

  if (knowledge.candidates.itemId.length > 1) {
    for (const roomId of knowledge.uninspectedItemRooms) targets.add(roomId);
  }
  if (!nonItemsSolved && knowledge.candidates.locationId.length > 1) {
    for (const roomId of knowledge.candidates.locationId) targets.add(roomId);
  } else if (targets.size === 0 && knowledge.candidates.locationId.length > 1) {
    for (const roomId of knowledge.candidates.locationId) targets.add(roomId);
  }

  if (targets.size > 0) {
    const directTargets = pool.filter(({ roomId }) => targets.has(roomId));
    if (directTargets.length) {
      const chosen = pickRandom(directTargets);
      return { type: "move", turn, roomId: chosen.roomId, via: chosen.via };
    }
    const chosen = pickNearestDestination(pool, targets, table.rules, false);
    return { type: "move", turn, roomId: chosen.roomId, via: chosen.via };
  }

  const chosen = pickRandom(pool);
  return { type: "move", turn, roomId: chosen.roomId, via: chosen.via };
}

function pickSafeFiller(view: BotView, knowledge: BotKnowledge, field: CaseField): string {
  const { table, me } = view;
  const valid = new Set(CATEGORY_IDS[field]);
  const inHand = me.hand.filter((id) => valid.has(id));
  if (inHand.length) return pickRandom(inHand);
  const inEvidence = table.evidence.filter((id) => valid.has(id));
  if (inEvidence.length) return pickRandom(inEvidence);
  const inspected = me.observations.map(({ cardId }) => cardId).filter((id): id is string => !!id && valid.has(id));
  if (inspected.length) return pickRandom(inspected);
  if (knowledge.proven[field]) return knowledge.proven[field]!;
  return pickRandom(CATEGORY_IDS[field]);
}

function isSafeCard(view: BotView, knowledge: BotKnowledge, field: CaseField, cardId: string): boolean {
  const { table, me } = view;
  if (me.hand.includes(cardId) || table.evidence.includes(cardId)) return true;
  if (me.observations.some((obs) => obs.cardId === cardId)) return true;
  return knowledge.proven[field] === cardId;
}

function pickBotSuggestion(view: BotView, knowledge: BotKnowledge, currentRoom: string): SuggestionCards {
  const { table } = view;
  const { candidates, undisprovedItems } = knowledge;

  if (currentRoom === EVIDENCE_ROOM) {
    return {
      suspectId: pickRandom(candidates.suspectId),
      itemId: pickRandom(candidates.itemId),
      timeId: pickRandom(candidates.timeId),
    };
  }

  const canTestLocation = candidates.locationId.length > 1 && candidates.locationId.includes(currentRoom);
  const canTestSuspect = candidates.suspectId.length > 1;
  const canTestTime = candidates.timeId.length > 1;
  const canTestItem = candidates.itemId.length > 1;

  const active: CaseField[] = [];
  if (canTestSuspect) active.push("suspectId");
  if (canTestTime) active.push("timeId");
  if (canTestLocation) active.push("locationId");
  if (canTestItem) active.push("itemId");

  let chosenFields: CaseField[];
  if (active.length >= 3) {
    if (active.length === 4) {
      // Standing in an uneliminated room is valuable; prioritize testing it alongside two other categories.
      if (table.pantryCount > 5) {
        chosenFields = ["suspectId", "locationId", "timeId"];
      } else {
        const others: CaseField[] = ["suspectId", "itemId", "timeId"];
        others.sort((a, b) => candidates[b].length - candidates[a].length || (randomInt(2) ? 1 : -1));
        chosenFields = ["locationId", others[0], others[1]];
      }
    } else {
      chosenFields = active.slice(0, 3);
    }
  } else {
    chosenFields = [...active];
    const fillerOrder: CaseField[] = ["suspectId", "timeId", "itemId", "locationId"]
      .filter((field): field is CaseField => !chosenFields.includes(field as CaseField));
    // Prefer filler categories where no other player can hold the filler card.
    fillerOrder.sort((a, b) => {
      const aSafe = a === "locationId"
        ? isSafeCard(view, knowledge, "locationId", currentRoom)
        : true;
      const bSafe = b === "locationId"
        ? isSafeCard(view, knowledge, "locationId", currentRoom)
        : true;
      return Number(bSafe) - Number(aSafe);
    });
    for (const field of fillerOrder) {
      if (chosenFields.length >= 3) break;
      chosenFields.push(field);
    }
  }

  const cards: SuggestionCards = {};
  for (const field of chosenFields) {
    if (field === "locationId") {
      cards.locationId = currentRoom;
    } else if (candidates[field].length > 1) {
      if (field === "itemId") {
        const fresh = candidates.itemId.filter((id) => !undisprovedItems.has(id));
        cards.itemId = pickRandom(fresh.length ? fresh : candidates.itemId);
      } else {
        cards[field] = pickRandom(candidates[field]);
      }
    } else {
      cards[field] = pickSafeFiller(view, knowledge, field);
    }
  }
  return cards;
}

function pickBotAction(view: BotView, knowledge: BotKnowledge): Command {
  const { table, me } = view;
  const turn = table.turn!.number;
  const seat = table.players.find(({ id }) => id === me.playerId)!;
  const currentRoom = table.positions[seat.suspectId] ?? EVIDENCE_ROOM;

  if (currentRoom === EVIDENCE_ROOM && knowledge.knownSolution) {
    return { type: "accuse", turn, cards: knowledge.knownSolution };
  }

  const nonItemsSolved = knowledge.candidates.suspectId.length === 1 &&
    knowledge.candidates.locationId.length === 1 &&
    knowledge.candidates.timeId.length === 1;

  // Item 173: itemRooms also marks Search the Room rooms; bots only look where the server offers look-at-item.
  const canLook = (view.table.turn as { actions?: string[] } | null)?.actions?.includes("look-at-item") ?? true;
  if (canLook && knowledge.candidates.itemId.length > 1 && knowledge.uninspectedItemRooms.includes(currentRoom)) {
    const failures = me.observations.filter((o) => o.roomId === currentRoom && o.cardId === null).length;
    if (failures === 0 || nonItemsSolved || randomInt(2) === 0) {
      return { type: "look-at-item", turn };
    }
  }

  if (table.butlerAvailable && table.pantryCount > 0 && knowledge.candidates.itemId.length > 1) {
    const solvedNonItems = (["suspectId", "locationId", "timeId"] as const)
      .filter((field) => knowledge.candidates[field].length === 1).length;
    const summonChance = solvedNonItems === 3 ? 100 : solvedNonItems === 2 ? 65 : 30;
    if (randomInt(100) < summonChance) {
      return { type: "summon-butler", turn };
    }
  }

  return { type: "suggest", turn, cards: pickBotSuggestion(view, knowledge, currentRoom) };
}

function pickObservationChoice(observation: NonNullable<BotView["me"]["observation"]>): number {
  const scene = observation.scene.toLowerCase();
  const matches: number[] = [];
  observation.choices.forEach((choice, index) => {
    const escaped = choice.trim().toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (escaped && new RegExp(`\\b${escaped}\\b`, "i").test(scene)) {
      matches.push(index);
    }
  });
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return pickRandom(matches);
  return randomInt(observation.choices.length);
}

function pickTurnInCard(view: BotView): string {
  const { me } = view;
  const choices = me.turnIn?.cardIds ?? me.hand;
  const alreadyShown = new Set(me.sentCards.map(({ cardId }) => cardId));
  const preferred = choices.filter((id) => alreadyShown.has(id));
  return pickRandom(preferred.length ? preferred : choices);
}

/**
 * Decides the next legal command for a bot given ONLY its own private snapshot,
 * or returns null if this bot has nothing to do right now.
 */
export function chooseBotCommand(view: BotView): Command | null {
  const { table, me } = view;
  if (table.status !== "active") return null;

  if (table.turnIn) {
    if (me.turnIn && !me.turnIn.selectedCardId && me.turnIn.cardIds.length > 0) {
      return {
        type: "choose-turn-in",
        turn: me.turnIn.turn,
        turnInId: me.turnIn.id,
        cardId: pickTurnInCard(view),
      };
    }
    return null;
  }

  const turn = table.turn;
  if (!turn) return null;

  if (turn.phase === "disprove") {
    if (table.suggestion?.responderId === me.playerId && me.disproofOptions.length > 0) {
      return {
        type: "disprove",
        turn: turn.number,
        suggestionId: table.suggestion.id,
        cardId: pickRandom(me.disproofOptions),
      };
    }
    return null;
  }

  if (turn.playerId !== me.playerId) return null;

  const passage = me.passageChoice;
  if (passage?.outcome === "peek") {
    return {
      type: "choose-passage-target", turn: passage.turn, passageId: passage.id,
      targetPlayerId: pickRandom(passage.targetPlayerIds),
    };
  }
  if (passage?.outcome === "dropped-evidence") {
    return {
      type: "choose-turn-in", turn: passage.turn, turnInId: passage.id, cardId: pickRandom(passage.cardIds),
    };
  }

  if (turn.phase === "observation") {
    if (!me.observation) return null;
    return {
      type: "answer-observation",
      turn: turn.number,
      choice: pickObservationChoice(me.observation),
    };
  }

  if (turn.phase === "surrender") {
    const count = Math.min(me.surrenderCount, me.surrenderOptions.length);
    if (count <= 0) return null;
    const pool = [...me.surrenderOptions];
    const cardIds: string[] = [];
    for (let i = 0; i < count; i++) {
      const idx = randomInt(pool.length);
      cardIds.push(pool.splice(idx, 1)[0]);
    }
    return { type: "surrender", turn: turn.number, cardIds };
  }

  if (turn.phase === "complete") {
    return { type: "end-turn", turn: turn.number };
  }

  const knowledge = deduceBotKnowledge(view);
  if (turn.phase === "move") return pickBotMove(view, knowledge);
  if (turn.phase === "action") return pickBotAction(view, knowledge);
  return null;
}
