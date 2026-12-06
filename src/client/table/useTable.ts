import { useCallback, useEffect, useRef, useState } from "react";
import type { MoveEvent } from "../../table/model";
import { canResumeTable, getTable, isLiveTable, isTableUnavailable, latestTableCode, sendTableCommand, sessionPath, type TableInput, type TableMessage, type TableSnapshot } from "./api";

export function useSavedTable(role: "host" | "player") {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    let stopped = false;
    function check() {
      const saved = latestTableCode(role);
      if (!saved) {
        setCode(null);
        return;
      }
      void canResumeTable(role, saved).then((live) => {
        if (!stopped) setCode(live ? saved : null);
      }).catch(() => {
        if (!stopped) setCode(null);
      });
    }
    check();
    window.addEventListener("focus", check);
    window.addEventListener("online", check);
    return () => {
      stopped = true;
      window.removeEventListener("focus", check);
      window.removeEventListener("online", check);
    };
  }, [role]);
  return code;
}

export function useTable(code: string, token?: string) {
  const [view, setView] = useState<TableSnapshot | null>(null);
  const [move, setMove] = useState<MoveEvent | null>(null);
  const [online, setOnline] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [wasLive, setWasLive] = useState(false);
  const pending = useRef(false);

  const accept = useCallback((next: TableSnapshot) => {
    if (isLiveTable(next.table)) setWasLive(true);
    setView((current) => {
      if (current && (current.table.version > next.table.version ||
        (current.table.version === next.table.version &&
          (current.me?.privateVersion ?? 0) > (next.me?.privateVersion ?? 0)))) return current;
      return next;
    });
  }, []);

  useEffect(() => {
    let stopped = false;
    let rejected = false;
    let socket: WebSocket | undefined;
    let timer: number | undefined;
    let heartbeat: number | undefined;
    let retry = 0;
    let waitingForPong = false;

    function connect() {
      if (stopped || rejected) return;
      // A failed WebSocket upgrade doesn't expose its HTTP status to the browser.
      let receivedSnapshot = false;
      getTable(code, token).then((initial) => {
        if (!stopped && !rejected && !receivedSnapshot) accept(initial);
      }).catch((problem: Error) => {
        if (stopped || rejected || receivedSnapshot) return;
        setError(problem.message);
        if (isTableUnavailable(problem)) {
          rejected = true;
          setUnavailable(true);
          setOnline(false);
          socket?.close();
        }
      });
      const url = new URL(`${sessionPath(code)}/ws`, window.location.href);
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
      socket = new WebSocket(url);
      socket.onopen = () => {
        waitingForPong = false;
        socket?.send(JSON.stringify({ type: "subscribe", token }));
        heartbeat = window.setInterval(() => {
          if (socket?.readyState !== WebSocket.OPEN) return;
          if (waitingForPong) {
            socket.close();
            return;
          }
          waitingForPong = true;
          socket.send('{"type":"ping"}');
        }, 20000);
      };
      socket.onmessage = ({ data }) => {
        if (stopped || rejected) return;
        waitingForPong = false;
        const message = JSON.parse(data) as TableMessage;
        if (message.type !== "snapshot" && message.type !== "update") return;
        if (!receivedSnapshot) setError("");
        receivedSnapshot = true;
        retry = 0;
        setOnline(true);
        accept({ table: message.table, me: message.me });
        if (message.type === "snapshot") setMove(null);
        else if (message.event?.type === "move") setMove(message.event);
      };
      socket.onclose = ({ code: status }) => {
        window.clearInterval(heartbeat);
        if (stopped || rejected) return;
        setOnline(false);
        if (status === 1008) {
          rejected = true;
          setUnavailable(true);
          setError("This table no longer accepts your saved access key.");
          return;
        }
        timer = window.setTimeout(connect, Math.min(500 * 2 ** retry++, 8000));
      };
    }

    connect();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      window.clearInterval(heartbeat);
      socket?.close();
    };
  }, [accept, code, token]);

  async function command(input: TableInput) {
    if (!token || pending.current) return false;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      accept(await sendTableCommand(view?.table.code ?? code, token, input));
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Table action failed.");
      try { accept(await getTable(code, token)); } catch (refreshError) {
        if (isTableUnavailable(refreshError)) setUnavailable(true);
      }
      return false;
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return { view, online, move, command, busy, error, setError, unavailable, wasLive };
}
