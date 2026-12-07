import { useSavedTable } from "../table/useTable";
import { getTable, loadToken } from "../table/api";
import { cardNames } from "../table/data";
import { useEffect, useRef, useState } from "react";
import { SUSPECTS } from "../../shared/game-elements";
import { getSession, joinSession, reconnectSession } from "./api";
import { loadLastJoinedCode, loadStoredPlayer, storePlayer } from "./storage";
import { suspectImageById } from "./assets";
import type { PhoneSessionSummary } from "../../phone/types";
import { connectPhoneSessionSocket } from "./ws";
import "./phone.css";

interface Props {
  onNavigate: (path: string) => void;
}

export default function PhoneJoinPage({ onNavigate }: Props) {
  useEffect(() => {
    document.body.classList.add("phone-mode");
    document.documentElement.classList.add("phone-mode");
    document.body.classList.add("phone-join-mode");
    document.documentElement.classList.add("phone-join-mode");
    return () => {
      document.body.classList.remove("phone-mode");
      document.documentElement.classList.remove("phone-mode");
      document.body.classList.remove("phone-join-mode");
      document.documentElement.classList.remove("phone-join-mode");
    };
  }, []);

  const [queryCode] = useState(() => {
    const hashQuery = new URLSearchParams(window.location.hash.split("?")[1] ?? "");
    const pageQuery = new URLSearchParams(window.location.search);
    return (hashQuery.get("code") ?? pageQuery.get("code") ?? "")
      .replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 6);
  });
  const [code, setCode] = useState(queryCode);
  const usedQuery = useRef(false);
  const [name, setName] = useState("");
  const [suspectId, setSuspectId] = useState("");
  const [session, setSession] = useState<PhoneSessionSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [rejoinLoading, setRejoinLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rejoinCode, setRejoinCode] = useState<string | null>(null);
  const [rejoinPlayer, setRejoinPlayer] = useState<{
    playerId: string;
    reconnectToken: string;
    name: string;
    suspectId: string;
  } | null>(null);

  const lastTable = useSavedTable("player");
  // The saved seat's detective, so the resume card says who you are.
  const [savedSeat, setSavedSeat] = useState<{ name: string; suspect: string } | null>(null);
  useEffect(() => {
    setSavedSeat(null);
    const token = lastTable ? loadToken("player", lastTable) : undefined;
    if (!lastTable || !token) return;
    let stopped = false;
    void getTable(lastTable, token).then(({ table, me }) => {
      const seat = table.players.find(({ id }) => id === me?.playerId);
      if (!stopped && seat) setSavedSeat({ name: seat.name, suspect: cardNames[seat.suspectId] ?? "" });
    }).catch(() => { /* The plain resume link still works. */ });
    return () => { stopped = true; };
  }, [lastTable]);
  const normalizedCode = code.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
  const takenSuspects = new Set(session?.players.map((player) => player.suspectId));
  const orderedSuspects = [
    "S01", // Miss Scarlet
    "S03", // Mrs. White
    "S05", // Mrs. Peacock
    "S07", // Mrs. Meadow-Brook
    "S09", // Lady Lavender
    "S02", // Colonel Mustard
    "S04", // Mr. Green
    "S06", // Professor Plum
    "S08", // Prince Azure
    "S10", // Rusty
  ]
    .map((id) => SUSPECTS.find((suspect) => suspect.id === id))
    .filter((suspect): suspect is (typeof SUSPECTS)[number] => Boolean(suspect));
  const selectedSuspect = orderedSuspects.find((suspect) => suspect.id === suspectId);
  const selectedColorMap: Record<string, string> = {
    S01: "#da3f55",
    S02: "#dbad38",
    S03: "#e5e0da",
    S04: "#6c9b66",
    S05: "#54539b",
    S06: "#7A29A3",
    S07: "#49aca7",
    S08: "#78abd8",
    S09: "#CB94F7",
    S10: "#d9673b",
  };

  const handleCheckCode = async () => {
    if (/^[A-Z2-9]{6}$/.test(normalizedCode)) {
      onNavigate(`/table/join/${normalizedCode}`);
      return;
    }
    if (normalizedCode.length !== 4) {
      setError("Enter the access code from the host screen.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await getSession(normalizedCode);
      setSession(data);
    } catch (err) {
      setSession(null);
      setError(err instanceof Error ? err.message : "Failed to load session.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (usedQuery.current || !queryCode) return;
    usedQuery.current = true;
    void handleCheckCode();
  }, [queryCode]);

  useEffect(() => {
    const lastCode = loadLastJoinedCode();
    if (!lastCode) return;
    const stored = loadStoredPlayer(lastCode);
    if (!stored) return;
    setRejoinCode(lastCode);
    setRejoinPlayer(stored);
    if (!code) {
      setCode(lastCode);
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const disconnect = connectPhoneSessionSocket(session.session.code, {
      onSession: (data) => {
        setSession(data);
      },
    });
    return () => disconnect();
  }, [session?.session.code]);

  const handleJoin = async () => {
    if (!session || !name.trim() || !suspectId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await joinSession(session.session.code, name.trim(), suspectId);
      storePlayer(session.session.code, {
        playerId: response.player.id,
        reconnectToken: response.reconnectToken,
        name: response.player.name,
        suspectId: response.player.suspectId,
      });
      onNavigate(`/phone/session/${session.session.code}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to join session.");
    } finally {
      setLoading(false);
    }
  };

  const handleRejoin = async () => {
    if (!rejoinCode || !rejoinPlayer) return;
    setRejoinLoading(true);
    setError(null);
    try {
      const data = await reconnectSession(rejoinCode, rejoinPlayer.reconnectToken);
      storePlayer(rejoinCode, {
        playerId: data.player.id,
        reconnectToken: data.reconnectToken,
        name: data.player.name,
        suspectId: data.player.suspectId,
      });
      onNavigate(`/phone/session/${rejoinCode}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reconnect.");
    } finally {
      setRejoinLoading(false);
    }
  };

  const [imageOkById, setImageOkById] = useState<Record<string, boolean>>({});

  // Owner item 72: the code step is one screen with no scrolling (phone-theme.css).
  return (
    <div className={`phone-shell phone-shell-join lux-join${session ? "" : " phone-join-fit"}`}>
      <div className="phone-top-deco" aria-hidden="true">
        <span className="phone-top-deco-line" />
        <span className="phone-top-deco-diamond" />
        <span className="phone-top-deco-line" />
      </div>
      <div className="phone-still phone-still-join" aria-hidden="true" />
      <div className="lux-frame phone-fans" aria-hidden="true"><span className="lux-fan tl" /><span className="lux-fan tr" /><span className="lux-fan bl" /><span className="lux-fan br" /></div>
      <div className="phone-top-flare" aria-hidden="true" />
      <header className="phone-join-hero">
        {/* Item 177 (owner): the TV's white CLUE / gold DVD wordmark heads the join screens. */}
        <div className="clue-wordmark" role="img" aria-label="Clue DVD"><span className="cw-clue">CLUE</span><span className="cw-dvd">DVD</span></div>
        <div className="phone-join-title">Join the Investigation</div>
        <p className="phone-join-lede">
          Sync your phone with the host screen. Enter the access code to begin.
        </p>
        <div className="phone-join-steps">
          <span className={`phone-join-step ${session ? "done" : "active"}`}>Code</span>
          <span className={`phone-join-step ${session ? "active" : ""}`}>Identity</span>
          <span className={`phone-join-step ${session && name.trim() && suspectId ? "active" : ""}`}>Ready</span>
        </div>
      </header>

      <div className="phone-stack">
        {rejoinPlayer && (
          <div className="phone-card phone-join-card phone-stack">
            <div className="phone-join-card-header">
              <div>
                <div className="phone-join-card-title">Resume Detective</div>
                <div className="phone-join-card-subtitle">Pick up where you left off.</div>
              </div>
              <span className="phone-join-card-tag">Auto</span>
            </div>
            <div className="phone-join-meta">
              <span>{rejoinPlayer.name}</span>
              <span>·</span>
              <span>{rejoinPlayer.suspectId}</span>
            </div>
            <button
              type="button"
              className="phone-button"
              onClick={handleRejoin}
              disabled={rejoinLoading}
            >
              {rejoinLoading ? "Rejoining..." : "Rejoin Game"}
            </button>
          </div>
        )}

        <div className="phone-card phone-join-card phone-stack">
          <div className="phone-join-card-header">
            <div>
              <div className="phone-join-card-title">Access Code</div>
              <div className="phone-join-card-subtitle">Shown on the host screen.</div>
            </div>
            <span className="phone-join-card-tag">Step 1</span>
          </div>
          <div className="phone-field phone-join-code">
            <label htmlFor="code">Join Code</label>
            <input
              id="code"
              className="phone-input phone-join-code-input"
              value={code}
              onChange={(event) => setCode(event.target.value.toUpperCase())}
              placeholder="AB12"
              maxLength={6}
              inputMode="text"
            />
            <span className="phone-join-code-hint">4 characters for physical play or 6 for a digital table.</span>
          </div>
          <button
            type="button"
            className="phone-button secondary"
            onClick={handleCheckCode}
            disabled={loading}
          >
            {loading ? "Checking..." : "Verify Code"}
          </button>
          {lastTable && <a className="table-link table-resume" href={`#/phone/session/${lastTable}`}>
            {savedSeat ? <><strong>Resume as {savedSeat.name}</strong><small>{savedSeat.suspect} · Digital Table {lastTable}</small></> : `Resume Digital Table · ${lastTable}`}</a>}
        </div>

        {session && (
          <div className="phone-card phone-join-card phone-stack">
            <div className="phone-join-card-header">
              <div>
                <div className="phone-join-card-title">Detective Profile</div>
                <div className="phone-join-card-subtitle">Choose your identity.</div>
              </div>
              <span className="phone-join-card-tag">Step 2</span>
            </div>
            <div className="phone-join-meta">
              <span>Lobby {session.session.code}</span>
              <span>·</span>
              <span>{session.players.length} detectives assembled</span>
            </div>
            <div className="phone-field">
              <label htmlFor="name">Detective Name</label>
              <input
                id="name"
                className="phone-input"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Your name"
              />
            </div>

            <div className="phone-join-suspects">
              <div className="phone-section-title">Choose Your Suspect</div>
              {selectedSuspect && (
                <div className="phone-join-selected">
                  {imageOkById[selectedSuspect.id] !== false && (
                    <img
                      src={suspectImageById[selectedSuspect.id]}
                      alt={selectedSuspect.name}
                      onError={() =>
                        setImageOkById((current) => ({ ...current, [selectedSuspect.id]: false }))
                      }
                    />
                  )}
                  <div className="phone-join-selected-name" style={{ color: selectedColorMap[selectedSuspect.id] }}>
                    {selectedSuspect.name}
                  </div>
                </div>
              )}
              <div className="phone-grid phone-grid-suspects phone-join-suspect-grid">
                {orderedSuspects.map((suspect) => {
                  const disabled = takenSuspects.has(suspect.id);
                  return (
                    <button
                      key={suspect.id}
                      type="button"
                      className={`phone-option phone-option-suspect phone-join-suspect ${suspectId === suspect.id ? "selected" : ""}`}
                      onClick={() => !disabled && setSuspectId(suspect.id)}
                      disabled={disabled}
                    >
                      <img
                        src={suspectImageById[suspect.id]}
                        alt={suspect.name}
                        onError={() =>
                          setImageOkById((current) => ({ ...current, [suspect.id]: false }))
                        }
                      />
                      {imageOkById[suspect.id] === false && (
                        <div>{suspect.name}</div>
                      )}
                      {disabled && <span className="phone-taken-badge">Taken</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              className="phone-button"
              onClick={handleJoin}
              disabled={loading || !name.trim() || !suspectId}
            >
              Join the Table
            </button>
          </div>
        )}

        {error && (
          <div className="phone-card phone-join-card">
            <p className="text-sm text-destructive">{error}</p>
          </div>
        )}
      </div>
    </div>
  );
}
