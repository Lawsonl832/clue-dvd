import { useEffect, useState } from "react";
import { sessionPath } from "./api";

/** Owner (Dec 7): the board photo is off until a better one replaces it; the drawn board (the "bones") shows instead. */
const BOARD_PHOTO_ENABLED = false;

export function useBoardScan(code: string, token: string | undefined, active: boolean) {
  active = active && BOARD_PHOTO_ENABLED;
  const [loaded, setLoaded] = useState<{ code: string; token: string; url: string }>();
  useEffect(() => {
    if (!active || !token) return;
    const controller = new AbortController();
    let url: string | undefined;
    void (async () => {
      try {
        const response = await fetch(`${sessionPath(code)}/board`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok || response.headers.get("Content-Type") !== "image/jpeg") return;
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setLoaded({ code, token, url });
      } catch {
        // The drawn board remains available if the private image cannot load.
      }
    })();
    return () => {
      controller.abort();
      if (url) {
        URL.revokeObjectURL(url);
        setLoaded((previous) => previous?.url === url ? undefined : previous);
      }
    };
  }, [active, code, token]);
  return active && loaded?.code === code && loaded.token === token ? loaded.url : undefined;
}
