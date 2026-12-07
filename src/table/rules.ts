import { z } from "zod";
import { ITEMS, LOCATIONS, SUSPECTS, TIME_PERIODS } from "../data/game-elements";
import { SPECIAL_LOCATIONS, TABLE_PLAYER_CONFIG } from "../data/game-constants";

export const EVIDENCE_ROOM = SPECIAL_LOCATIONS[0].id;
const suspectIds = SUSPECTS.map(({ id }) => id);
export const itemIds = ITEMS.map(({ id }) => id);
const locationIds = LOCATIONS.map(({ id }) => id);
const timeIds = TIME_PERIODS.map(({ id }) => id);
export const initialCardIds = [...suspectIds, ...locationIds, ...timeIds];
const roomIds = [...locationIds, EVIDENCE_ROOM];

// The 2006 board walkways verified in docs/digital/RULES.md §8.4.
export const boardConnections: Record<string, string[]> = {
  [EVIDENCE_ROOM]: ["L01", "L03", "L05", "L07", "L08"],
  L01: ["L09", "L02", EVIDENCE_ROOM, "L11"],
  L02: ["L01", "L03"],
  L03: ["L02", EVIDENCE_ROOM, "L04", "L11"],
  L04: ["L03", "L05"],
  L05: ["L06", EVIDENCE_ROOM, "L04"],
  L06: ["L07", "L05", "L10"],
  L07: ["L08", EVIDENCE_ROOM, "L06"],
  L08: ["L09", EVIDENCE_ROOM, "L07"],
  L09: ["L01", "L08"],
  L10: ["L06", "L11"],
  L11: ["L01", "L03", "L10"],
};

const idIn = (ids: string[]) => z.string().refine((id) => ids.includes(id), "Unknown ID");
const suspectId = idIn(suspectIds);
const itemId = idIn(itemIds);
const locationId = idIn(locationIds);
const timeId = idIn(timeIds);
const roomId = idIn(roomIds);

const moveVia = z.enum(["room", "secret-passage"]);
export type Destination = { roomId: string; via: z.infer<typeof moveVia> };

const roomConnections = z.record(roomId, z.array(roomId).max(roomIds.length - 1))
  .refine((graph) => roomIds.every((id) => {
    const destinations = graph[id];
    return destinations && !destinations.includes(id) && new Set(destinations).size === destinations.length;
  }), "Provide a row for each room with distinct destinations other than itself");

const seatCount = z.number().int().min(TABLE_PLAYER_CONFIG.minPlayers).max(TABLE_PLAYER_CONFIG.maxPlayers);

const rulesSchema = z.object({
  minPlayers: seatCount.default(TABLE_PLAYER_CONFIG.minPlayers),
  maxPlayers: seatCount.default(TABLE_PLAYER_CONFIG.maxPlayers),
  itemDeal: z.enum(["pantry", "initial"]).default("pantry"),
  wrongAccusation: z.enum(["surrender", "continue", "retire"]).default("surrender"),
  startingSeat: z.enum(["random", "first"]).default("random"),
  turnMode: z.enum(["dvd", "flexible"]).default("dvd"),
  roomConnections: roomConnections.nullable().default(null),
  secretPassages: z.boolean().default(true),
}).strict().refine((rules) => rules.minPlayers <= rules.maxPlayers, "minPlayers must not exceed maxPlayers");

export type Rules = z.infer<typeof rulesSchema>;
export const createSchema = z.object({ rules: rulesSchema.default({}) }).strict();

export const joinSchema = z.object({
  name: z.string().trim().min(1).max(60),
  suspectId,
}).strict();

export const addBotSchema = z.object({
  name: z.string().trim().min(1).max(60).optional(),
  suspectId: suspectId.optional(),
}).strict();

export const removeBotSchema = z.object({
  playerId: z.string().uuid(),
}).strict();

const caseSchema = z.object({ suspectId, locationId, timeId, itemId }).strict();
const suggestionSchema = caseSchema.partial().refine(
  (cards) => Object.values(cards).filter((card) => card !== undefined).length === 3,
  "A suggestion must contain three categories"
);

export type CaseCards = z.infer<typeof caseSchema>;
export type SuggestionCards = z.infer<typeof suggestionSchema>;

const clueText = z.string().trim().min(1).max(4000);
const cardId = idIn([...initialCardIds, ...itemIds]);
const turnNumber = z.number().int().positive();
const observation = z.object({
  roomId: locationId,
  onTurn: turnNumber,
  scene: clueText,
  question: clueText,
  choices: z.array(z.string().trim().min(1).max(100)).length(3),
  answer: z.number().int().min(0).max(2),
}).strict().refine(({ choices }) => new Set(choices).size === choices.length, "Choices must be distinct");

const lockedPath = z.object({
  from: roomId,
  to: roomId,
  via: moveVia.default("room"),
  opensOnTurn: turnNumber,
}).strict().refine(({ from, to }) => from !== to);

export const themeId = z.string().trim().min(1).max(32);

const turnSchema = z.object({ turn: turnNumber }).strict();

const eliminations = z.object({
  suspects: z.array(suspectId).max(suspectIds.length),
  items: z.array(itemId).max(itemIds.length),
  locations: z.array(locationId).max(locationIds.length),
  times: z.array(timeId).max(timeIds.length),
}).strict();

export const commandSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("deal"),
    solution: caseSchema,
    butlerClues: z.array(clueText).max(10).default([]),
    inspectorNotes: z.array(clueText).max(2).default([]),
    butlerOnTurn: turnNumber.default(1),
    locationTurnInAfterClue: z.number().int().min(1).max(10).optional(),
    inspectorNoteTurns: z.array(turnNumber).max(2).default([]),
    observations: z.array(observation).max(10).default([]).refine(
      (rows) => new Set(rows.map(({ roomId }) => roomId)).size === rows.length,
      "Use one observation per room"
    ),
    lockedPaths: z.array(lockedPath).max(4).default([]),
  }).strict(),
  z.object({ type: z.literal("close") }).strict(),
  z.object({ type: z.literal("leave") }).strict(),
  z.object({ type: z.literal("request-start"), themeId: themeId.optional() }).strict(),
  turnSchema.extend({ type: z.literal("move"), roomId, via: moveVia.default("room") }),
  turnSchema.extend({ type: z.literal("choose-passage-target"), passageId: z.string().uuid(), targetPlayerId: z.string().uuid() }),
  turnSchema.extend({ type: z.literal("suggest"), cards: suggestionSchema }),
  turnSchema.extend({
    type: z.literal("disprove"),
    suggestionId: z.string().uuid(),
    cardId,
  }),
  turnSchema.extend({ type: z.literal("ack-shown-card"), suggestionId: z.string().uuid() }),
  z.object({ type: z.literal("continue-moment"), momentId: z.string().min(1).max(128) }).strict(),
  z.object({
    type: z.literal("interruption"),
    interruption: z.object({
      type: z.literal("turn_in_card"), message: z.string().min(1).max(4000),
      interruptionCount: turnNumber, nextAtMinutes: turnNumber.optional(),
    }).strict(),
  }).strict(),
  turnSchema.extend({ type: z.literal("choose-turn-in"), turnInId: z.string().uuid(), cardId }),
  turnSchema.extend({ type: z.literal("summon-butler") }),
  turnSchema.extend({ type: z.literal("read-inspector-note"), noteId: z.enum(["note1", "note2"]) }),
  turnSchema.extend({ type: z.literal("look-at-item") }),
  turnSchema.extend({ type: z.literal("answer-observation"), choice: z.number().int().min(0).max(3) }),
  turnSchema.extend({ type: z.literal("search-room") }),
  turnSchema.extend({ type: z.literal("accuse"), cards: caseSchema }),
  turnSchema.extend({ type: z.literal("ack-accusation") }),
  turnSchema.extend({ type: z.literal("surrender"), cardIds: z.array(cardId).min(1).max(4) }),
  turnSchema.extend({ type: z.literal("end-turn") }),
  z.object({ type: z.literal("pad"), notes: z.string().max(8000).optional(), eliminations: eliminations.optional() }).strict(),
]).refine((command) => command.type !== "pad" ||
  command.notes !== undefined || command.eliminations !== undefined, "Supply notes or eliminations");

export type CommandInput = z.input<typeof commandSchema>;
export type Command = z.infer<typeof commandSchema>;

export function destinations(rules: Rules, from: string): Destination[] {
  const ordinaryRooms = (rules.roomConnections ?? boardConnections)[from];
  const options: Destination[] = ordinaryRooms.map((roomId) => ({ roomId, via: "room" }));
  if (!rules.secretPassages) return options;
  const passage = LOCATIONS.find(({ id }) => id === from)?.secretPassageTo;
  const opposite = LOCATIONS.find(({ name }) => name === passage);
  if (opposite) options.push({ roomId: opposite.id, via: "secret-passage" });
  return options;
}
