import { expect, it } from "vitest";
import routes from "./routes";
import { PhoneSessionHub } from "./session-hub";

const code = "ABCD";
const players = [
  {
    id: "one",
    session_id: "session",
    reconnect_token: "token1",
    name: "First",
    suspect_id: "S01",
    notes: "freeform privacy check",
    eliminations: '{"suspects":["S08"]}',
    inspector_notes: '["note1"]',
    inspector_note_texts: '{"note1":"inspector privacy check"}',
    last_accusation_at: "2026-01-01",
    last_accusation_correct: 0,
    last_accusation_correct_count: 3,
    last_action_result: '{"action":"reveal_clue","ok":true,"message":"action privacy check"}',
  },
  { id: "two", session_id: "session", reconnect_token: "token2", name: "Second", suspect_id: "S02" },
];

function fakeSocket(playerId: string | null) {
  const messages: string[] = [];
  let attachment = { code, playerId, ready: true };
  const socket = {
    readyState: WebSocket.OPEN,
    deserializeAttachment: () => attachment,
    serializeAttachment: (value: typeof attachment) => { attachment = value; },
    send: (message: string) => messages.push(message),
  } as unknown as WebSocket;
  return { socket, messages };
}

it("filters private physical phone state from public HTTP and other players' broadcasts", async () => {
  const db = {
    prepare: (sql: string) => ({
      bind: (_key: string, token?: string) => ({
        first: async () => sql.includes("FROM phone_sessions")
          ? { id: "session", code, status: "active" }
          : players.find(({ reconnect_token }) => reconnect_token === token) ?? null,
        all: async () => ({ results: players }),
        run: async () => undefined,
      }),
    }),
  } as unknown as D1Database;
  const publicSocket = fakeSocket(null);
  const ownSocket = fakeSocket(null);
  const otherSocket = fakeSocket(null);
  const state = { getTags: () => ["physical"], getWebSockets: () => [publicSocket.socket, ownSocket.socket, otherSocket.socket] };
  const env = { DB: db } as CloudflareBindings;
  const hub = new PhoneSessionHub(state as unknown as DurableObjectState, env);

  const lobby = await routes.request(`/sessions/${code}`, {}, env);
  const redacted = await lobby.text();
  for (const sensitive of ["privacy check", "S08", '"correctCount":3', "token1"]) {
    expect(redacted).not.toContain(sensitive);
  }

  const reconnect = async (reconnectToken: string) => routes.request(`/sessions/${code}/reconnect`, {
    method: "POST", body: JSON.stringify({ reconnectToken }),
  }, env);
  const ownResponse = await reconnect("token1");
  expect(ownResponse.headers.get("Cache-Control")).toBe("no-store");
  expect(await ownResponse.text()).toContain("freeform privacy check");
  expect(await (await reconnect("token2")).text()).not.toContain("privacy check");

  await hub.webSocketMessage(ownSocket.socket, JSON.stringify({ type: "resume", playerToken: "token1" }));
  await hub.webSocketMessage(otherSocket.socket, JSON.stringify({ type: "resume", playerToken: "token2" }));
  expect(ownSocket.messages[0]).toContain("inspector privacy check");

  const broadcast = new Request(`https://phone-session-hub/broadcast?code=${code}`, {
    method: "POST", body: '{"type":"session"}',
  });
  await hub.fetch(broadcast);
  expect(ownSocket.messages.at(-1)).toContain("inspector privacy check");
  for (const sensitive of ["privacy check", "S08", '"correctCount":3', "token1"]) {
    expect(publicSocket.messages[0]).not.toContain(sensitive);
    expect(otherSocket.messages.at(-1)).not.toContain(sensitive);
  }
  expect(ownSocket.messages[0]).not.toContain("token1");
});

it("delivers physical accusation submissions only to the authenticated host, on replay and live", async () => {
  const privateGuess = { suspectId: "S05", locationId: "L08", itemId: "I09", timeId: "T04" };
  const eventRow = { id: 1, session_id: "session", player_id: "one", type: "accusation", payload: JSON.stringify(privateGuess) };
  const db = {
    prepare: (sql: string) => ({
      bind: () => ({
        first: async () => sql.includes("SELECT host_token") ? { host_token: "secret" } : { id: "session", code },
        all: async () => ({ results: [eventRow] }),
      }),
    }),
  } as unknown as D1Database;
  const connections = [fakeSocket(null), fakeSocket("one"), fakeSocket(null)];
  const [publicSocket, phone, host] = connections;
  const state = {
    getTags: () => ["physical"],
    getWebSockets: () => connections.map(({ socket }) => socket),
  } as unknown as DurableObjectState;
  const hub = new PhoneSessionHub(state, { DB: db } as CloudflareBindings);
  await hub.webSocketMessage(publicSocket.socket, JSON.stringify({ type: "resume", hostToken: "wrong" }));
  await hub.webSocketMessage(phone.socket, JSON.stringify({ type: "resume" }));
  await hub.webSocketMessage(host.socket, JSON.stringify({ type: "resume", hostToken: "secret" }));
  expect(host.messages.filter((message) => JSON.parse(message).type === "event")).toHaveLength(1);
  expect(JSON.parse(host.messages.at(-1)!).event.payload).toEqual(privateGuess);
  await hub.fetch(new Request(`https://phone-session-hub/broadcast?code=${code}`, {
    method: "POST", body: JSON.stringify({ type: "event", event: { ...eventRow, payload: privateGuess } }),
  }));
  expect(host.messages.filter((message) => JSON.parse(message).type === "event")).toHaveLength(2);
  expect(publicSocket.messages.every((message) => JSON.parse(message).type === "session")).toBe(true);
  expect(phone.messages.every((message) => JSON.parse(message).type === "session")).toBe(true);
});
