import type { PhonePlayer, PhoneSession, PhoneWsMessage } from "./types";
import { emptyEliminations } from "./utils";

// Retain the physical client's roster shape. Only the socket's own player
// gets the stored values for private fields.
export function rosterFor(players: PhonePlayer[], playerId: string | null = null): PhonePlayer[] {
  return players.map((player) => {
    if (player.id === playerId) return player;
    return {
      id: player.id,
      sessionId: player.sessionId,
      name: player.name,
      suspectId: player.suspectId,
      suspectName: player.suspectName,
      createdAt: player.createdAt,
      lastSeenAt: player.lastSeenAt,
      notes: "",
      eliminations: emptyEliminations(),
      inspectorNotes: [],
      inspectorNoteTexts: {},
    };
  });
}

export function sessionMessage(session: PhoneSession, players: PhonePlayer[], playerId?: string | null): PhoneWsMessage {
  return { type: "session", session, players: rosterFor(players, playerId) };
}
