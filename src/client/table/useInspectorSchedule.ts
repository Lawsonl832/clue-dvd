import { useEffect, useRef, useState } from "react";
import { buildInterruptionMessage, getNextInterruptionMinute } from "../hooks/useGameStore";
import { sendTableCommand, type PublicTable } from "./api";

type Clock = { startedAt: number; count: number; pending?: { message: string; interruptionCount: number; nextAtMinutes: number } };

/**
 * The same Inspector Brown turn-in interruption the physical game's timer runs (60, 70, 80, then every 7 minutes,
 * with the same wording and variants), raised by the host screen and carried out on the players' phones.
 */
export function useInspectorSchedule(code: string, token: string | undefined, table: PublicTable | undefined, themeName?: string) {
  const key = `clue-table-clock:${code}`;
  const clock = useRef<{ key: string; state: Clock } | null>(null);
  const inFlight = useRef<Clock["pending"]>(undefined);
  const [appliedCount, setAppliedCount] = useState(0);
  const active = table?.status === "active";
  const serverClock = Boolean(table?.caseSettings || table?.startedAt || table?.nextInterruptionAt);
  const version = table?.version;

  useEffect(() => {
    // Generated cases run their interruption clock server-side via Durable Object alarms (PARITY.md).
    if (!token || !active || serverClock) return;
    if (clock.current?.key !== key) {
      let saved: Clock | null = null;
      try { saved = JSON.parse(localStorage.getItem(key) ?? "null"); } catch { /* Start a new clock. */ }
      clock.current = { key, state: saved ?? { startedAt: Date.now(), count: 0 } };
    }
    const { state } = clock.current;
    const save = () => localStorage.setItem(key, JSON.stringify(state));
    save();
    let stopped = false;
    let retry: number | undefined;

    const send = async () => {
      const pending = state.pending;
      if (!pending || stopped) return;
      if (inFlight.current === pending) {
        retry = window.setTimeout(send, 1000);
        return;
      }
      inFlight.current = pending;
      try {
        await sendTableCommand(code, token, { type: "interruption", interruption: { type: "turn_in_card", ...pending } });
        state.count = pending.interruptionCount;
        state.pending = undefined;
        save();
        setAppliedCount(state.count);
      } catch {
        // Retry the same event after an action ends or after a transient connection failure.
        if (!stopped) retry = window.setTimeout(send, 5000);
      } finally {
        if (inFlight.current === pending) inFlight.current = undefined;
      }
    };

    let timer: number | undefined;
    if (state.pending) void send();
    else {
      const count = state.count;
      const due = state.startedAt + getNextInterruptionMinute(count) * 60_000;
      timer = window.setTimeout(() => {
        if (state.pending || count !== state.count) return;
        const interruptionCount = count + 1;
        state.pending = {
          message: buildInterruptionMessage({
            theme: themeName ? { id: "", name: themeName, description: "" } : null, interruptionCount: count,
          }),
          interruptionCount,
          nextAtMinutes: getNextInterruptionMinute(interruptionCount),
        };
        save();
        void send();
      }, Math.max(0, due - Date.now()));
    }
    return () => { stopped = true; window.clearTimeout(timer); window.clearTimeout(retry); };
  }, [code, token, active, version, key, themeName, appliedCount]);
}
