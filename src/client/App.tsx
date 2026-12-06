import { lazy, Suspense, useState, useEffect, useRef } from "react";
import { Menu } from "lucide-react";
import HomePage from "./pages/HomePage";
import GamePage from "./pages/GamePage";
import HostLobbyPage from "./pages/HostLobbyPage";
import PhoneJoinPage from "./phone/PhoneJoinPage";
import PhoneHostPage from "./phone/PhoneHostPage";
import PhonePlayerPage from "./phone/PhonePlayerPage";
import { cn } from "@/client/lib/utils";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";

const JoinTablePage = lazy(() => import("./table/JoinTablePage"));
const TablePlayerPage = lazy(() => import("./table/TablePlayerPage"));
const TableHostPage = lazy(() => import("./table/TableHostPage"));
const loadingTable = <div role="status" className="lux-splash"><span className="lux-splash-mark">CLUE</span><span className="lux-eyebrow">Opening the digital table…</span></div>;

type Route =
  | { page: "home" }
  | { page: "game"; gameId: string }
  | { page: "hostLobby" }
  | { page: "tableHost" | "tableJoin" | "tablePlay"; code: string }
  | { page: "phone"; view: "join" | "host" | "player"; code?: string };

function parseRoute(): Route {
  const hash = window.location.hash.slice(1);
  const digital = /^\/table\/(host|join|play)\/([A-Z2-9]{6})$/i.exec(hash);
  if (digital) {
    const page = digital[1] === "host" ? "tableHost" : digital[1] === "join" ? "tableJoin" : "tablePlay";
    return { page, code: digital[2].toUpperCase() };
  }
  if (hash.startsWith("/game/")) {
    return { page: "game", gameId: hash.slice(6) };
  }
  if (hash.startsWith("/host-lobby")) {
    return { page: "hostLobby" };
  }
  if (hash.startsWith("/phone/host")) {
    return { page: "phone", view: "host" };
  }
  if (hash.startsWith("/phone/session/")) {
    const code = hash.slice(15).split("?")[0].toUpperCase();
    if (/^[A-Z2-9]{6}$/.test(code)) return { page: "tablePlay", code };
    return { page: "phone", view: "player", code };
  }
  if (hash.startsWith("/phone") || ((!hash || hash === "/") && new URLSearchParams(window.location.search).has("code"))) {
    return { page: "phone", view: "join" };
  }
  return { page: "home" };
}

export default function App() {
  // 83: iOS Safari ignores user-scalable=no; its pinch arrives as gesture events, which can be cancelled.
  useEffect(() => {
    const stop = (event: Event) => event.preventDefault();
    for (const name of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(name, stop, { passive: false });
    return () => { for (const name of ["gesturestart", "gesturechange", "gestureend"]) document.removeEventListener(name, stop); };
  }, []);
  const [route, setRoute] = useState<Route>(parseRoute);
  const [musicMuted, setMusicMuted] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("clue-dvd-music-muted") === "true";
  });
  const [musicPaused, setMusicPaused] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const musicRef = useRef<HTMLAudioElement | null>(null);
  const fadeTimerRef = useRef<number | null>(null);
  const targetVolumeRef = useRef(0.35);

  const shouldRenderMusic = route.page === "home" || route.page === "game" || route.page === "tableHost";
  const shouldPlayMusic = shouldRenderMusic && !musicMuted && !musicPaused;

  useEffect(() => {
    const handleHashChange = () => setRoute(parseRoute());
    window.addEventListener("hashchange", handleHashChange);
    return () => window.removeEventListener("hashchange", handleHashChange);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    window.localStorage.setItem("clue-dvd-music-muted", String(musicMuted));
  }, [musicMuted]);

  useEffect(() => {
    const audio = musicRef.current;
    if (!audio) return;
    audio.loop = true;
    audio.volume = targetVolumeRef.current;

    const clearFade = () => {
      if (fadeTimerRef.current !== null) {
        window.clearInterval(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
    };

    const fadeTo = (target: number, done?: () => void) => {
      clearFade();
      const step = 0.04 * Math.sign(target - audio.volume);
      fadeTimerRef.current = window.setInterval(() => {
        const next = audio.volume + step;
        const reached = step > 0 ? next >= target : next <= target;
        audio.volume = reached ? target : Math.max(0, Math.min(1, next));
        if (reached) {
          clearFade();
          if (done) done();
        }
      }, 60);
    };

    if (!shouldPlayMusic) {
      fadeTo(0, () => audio.pause());
      return;
    }

    if (audio.paused) {
      audio.volume = 0;
      const playPromise = audio.play();
      if (playPromise) {
        playPromise.catch(() => {
          // Autoplay can be blocked until a user gesture.
        });
      }
    }
    fadeTo(targetVolumeRef.current);
  }, [shouldPlayMusic]);

  const navigate = (path: string) => {
    window.location.hash = path;
  };

  if (route.page === "tableJoin") return (
    <Suspense fallback={loadingTable}><JoinTablePage key={route.code} code={route.code} onNavigate={navigate} /></Suspense>
  );
  if (route.page === "tablePlay") return (
    <Suspense fallback={loadingTable}><TablePlayerPage key={route.code} code={route.code} /></Suspense>
  );

  if (route.page === "hostLobby") {
    return <HostLobbyPage onNavigate={navigate} />;
  }

  if (route.page === "phone") {
    if (route.view === "host") {
      return <PhoneHostPage onNavigate={navigate} />;
    }
    if (route.view === "player" && route.code) {
      return <PhonePlayerPage code={route.code} onNavigate={navigate} />;
    }
    return <PhoneJoinPage onNavigate={navigate} />;
  }

  return (
    <>
      {shouldRenderMusic && (
        <audio ref={musicRef} src="/audio/menu.mp3" preload="auto" />
      )}
      {shouldRenderMusic && (
        <div className="settings-button-container">
          <Button
            variant="outline"
            size="icon"
            onClick={() => setShowSettings(true)}
            aria-label="Open settings"
            className="settings-button"
          >
            <Menu className="h-4 w-4" />
          </Button>
        </div>
      )}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>Control audio and display preferences.</DialogDescription>
          </DialogHeader>
          <div className="flex items-center justify-between gap-4">
            <label htmlFor="music-toggle" className="text-sm font-medium">
              Menu music
            </label>
            <input
              id="music-toggle"
              type="checkbox"
              checked={!musicMuted}
              onChange={(event) => setMusicMuted(!event.target.checked)}
            />
          </div>
        </DialogContent>
      </Dialog>
      {route.page === "home" ? (
        <HomePage onNavigate={navigate} />
      ) : (
      <main className={`max-w-6xl mx-auto p-8 flex-1${route.page === "tableHost" ? " table-host-main" : ""}`}>
        {route.page === "tableHost" ? (
          <Suspense fallback={loadingTable}><TableHostPage key={route.code} code={route.code} onMusicPauseChange={setMusicPaused} /></Suspense>
        ) : route.page === "game" ? (
          <GamePage
            gameId={route.gameId}
            onNavigate={navigate}
            onMusicPauseChange={setMusicPaused}
          />
        ) : null}
      </main>
      )}
    </>
  );
}
