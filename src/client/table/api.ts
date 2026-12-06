import type { TableEvent, snapshot } from "../../table/model";
import type { CommandInput } from "../../table/rules";
import { TABLE_PLAYER_CONFIG } from "../../data/game-constants";

type Snapshot = ReturnType<typeof snapshot>;

export type PublicTable = Snapshot["table"];
export type PlayerView = Extract<Snapshot, { me: unknown }>["me"];
export type PublicCardEvent = PublicTable["publicCardEvents"][number];
export type TableSnapshot = { table: PublicTable; me?: PlayerView };
export type TableMessage =
  | { type: "snapshot"; table: PublicTable; me?: PlayerView }
  | { type: "update"; table: PublicTable; me?: PlayerView; event: TableEvent | null };

export class TableRequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export function isTableUnavailable(error: unknown) {
  return error instanceof TableRequestError && (error.status === 403 || error.status === 404);
}

export function isLiveTable(table: Pick<PublicTable, "status">) {
  return table.status === "lobby" || table.status === "active";
}

export function sessionPath(code: string) {
  return `/api/table/sessions/${encodeURIComponent(code)}`;
}

async function request<T>(path: string, method: string, body?: unknown, token?: string, keepalive = false): Promise<T> {
  const response = await fetch(path, {
    method, cache: "no-store", keepalive,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) {
    const responseError = await response.json().catch(() => null) as { error?: string } | null;
    throw new TableRequestError(response.status, responseError?.error || `Table request failed (${response.status})`);
  }
  return response.json();
}

export async function openDigitalTable(themeId: string) {
  const created = await request<TableSnapshot & { hostToken: string }>("/api/table/sessions", "POST", {
    rules: { minPlayers: TABLE_PLAYER_CONFIG.minPlayers, maxPlayers: TABLE_PLAYER_CONFIG.maxPlayers },
  });
  const { code } = created.table;
  storeToken("host", code, created.hostToken);
  localStorage.setItem(`clue-table-theme:${code}`, themeId);
  return code;
}

export function getTable(code: string, token?: string) {
  return request<TableSnapshot>(sessionPath(code), "GET", undefined, token);
}

export function joinTable(code: string, name: string, suspectId: string) {
  return request<TableSnapshot & { playerToken: string }>(`${sessionPath(code)}/join`, "POST", { name, suspectId });
}

export function leaveTable(code: string, token: string) {
  return request<TableSnapshot>(`${sessionPath(code)}/leave`, "POST", undefined, token, true);
}

export type TableInput =
  | CommandInput
  | { type: "start"; themeId: string }
  | { type: "choose-passage-target"; turn: number; passageId: string; targetPlayerId: string }
  | { type: "rotate-code" }
  | { type: "add-bot"; suspectId?: string; name?: string }
  | { type: "remove-bot"; playerId: string };

export function sendTableCommand(code: string, token: string, command: TableInput) {
  const { type, ...body } = command;
  return request<TableSnapshot>(`${sessionPath(code)}/${type}`, type === "pad" ? "PATCH" : "POST", body, token);
}

type Role = "host" | "player";

export function storeToken(role: Role, code: string, token: string) {
  localStorage.setItem(`clue-table-${role}:${code}`, token);
  localStorage.setItem(`clue-table-last-${role}`, code);
}

export function loadToken(role: Role, code: string): string | undefined {
  return localStorage.getItem(`clue-table-${role}:${code}`) ?? undefined;
}

export function latestTableCode(role: Role): string | null {
  return localStorage.getItem(`clue-table-last-${role}`);
}

export function clearTableSeat(role: Role, code: string, token?: string) {
  if (loadToken(role, code) !== token) return;
  localStorage.removeItem(`clue-table-${role}:${code}`);
  if (latestTableCode(role) === code) localStorage.removeItem(`clue-table-last-${role}`);
}

export async function canResumeTable(role: Role, code: string) {
  const token = loadToken(role, code);
  if (token) {
    try {
      const { table, me } = await getTable(code, token);
      if (isLiveTable(table) && (role === "host" || me)) return loadToken(role, code) === token;
    } catch (error) {
      if (!isTableUnavailable(error)) throw error;
    }
  }
  clearTableSeat(role, code, token);
  return false;
}
