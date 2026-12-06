import { useEffect, useLayoutEffect, useState, type CSSProperties } from "react";
import { SUSPECTS } from "../../shared/game-elements";
import { clearTableSeat, isLiveTable, joinTable, loadToken, storeToken } from "./api";
import { returnToPhoneJoin } from "./common";
import { Card } from "./Card";
import "./phone-ui.css";
import { pawnColors } from "./data";
import { useTable } from "./useTable";

// The original phone join screen's order: the women on the top row, the men below.
const orderedSuspects = ["S01", "S03", "S05", "S07", "S09", "S02", "S04", "S06", "S08", "S10"]
  .map((id) => SUSPECTS.find((suspect) => suspect.id === id)!);

export default function JoinTablePage({ code, onNavigate }: { code: string; onNavigate: (path: string) => void }) {
  const { view, error, unavailable } = useTable(code);
  const [name, setName] = useState("");
  const [suspectId, setSuspect] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [joinError, setJoinError] = useState("");
  const table = view?.table;
  const taken = new Set(table?.players.map((player) => player.suspectId));
  const full = !!table && table.players.length >= table.rules.maxPlayers;
  const selected = orderedSuspects.find(({ id }) => id === suspectId);

  useLayoutEffect(() => {
    const classes = [document.body.classList, document.documentElement.classList];
    classes.forEach((list) => list.add("phone-mode", "phone-join-mode"));
    // Inside the iPhone/iPad app the native gear sits in a band above the join pages (owner item 72).
    document.documentElement.classList.toggle("clue-native", !!(window as Window & { ClueNative?: unknown }).ClueNative);
    return () => classes.forEach((list) => list.remove("phone-mode", "phone-join-mode"));
  }, []);

  useEffect(() => {
    const token = loadToken("player", code);
    if (unavailable || (table && !isLiveTable(table))) {
      clearTableSeat("player", code, token);
    } else if (token && table) {
      onNavigate(`/table/play/${code}`);
    }
  }, [code, onNavigate, table, unavailable]);

  // Someone else took the chosen suspect while this player was deciding.
  useEffect(() => {
    if (suspectId && taken.has(suspectId)) setSuspect("");
  });

  async function join() {
    if (submitting || !name.trim() || !suspectId || table?.status !== "lobby") return;
    setSubmitting(true);
    setJoinError("");
    try {
      const joined = await joinTable(code, name.trim(), suspectId);
      storeToken("player", code, joined.playerToken);
      onNavigate(`/table/play/${code}`);
    } catch (problem) {
      setJoinError(problem instanceof Error ? problem.message : "Unable to join.");
      setSubmitting(false);
    }
  }

  // Owner item 72: once the lobby is found, character select is one screen with no scrolling (phone-theme.css).
  const lobby = table?.status === "lobby";
  return (
    <div className={`phone-shell phone-shell-join table-join lux-join${lobby ? " phone-join-fit table-join-fit" : ""}`}>
      <div className="phone-top-deco" aria-hidden="true">
        <span className="phone-top-deco-line" /><span className="phone-top-deco-diamond" /><span className="phone-top-deco-line" />
      </div>
      <div className="phone-still phone-still-join" aria-hidden="true" />
      <div className="lux-frame phone-fans" aria-hidden="true"><span className="lux-fan tl" /><span className="lux-fan tr" /><span className="lux-fan bl" /><span className="lux-fan br" /></div>
      <div className="phone-top-flare" aria-hidden="true" />
      <header className="phone-join-hero">
        <div className="phone-join-crest"><span>Clue</span><span>Manor</span></div>
        <div className="phone-join-title">Join the Investigation</div>
        {lobby ? <p className="phone-join-lede table-join-where">
          <span>Table <b>{code}</b> · {table.players.length} {table.players.length === 1 ? "detective" : "detectives"} assembled</span>
          <a className="table-join-change-link" href="#/phone">Change code</a>
        </p> : <p className="phone-join-lede">Sync your phone with the host screen. Enter the access code to begin.</p>}
        <div className="phone-join-steps">
          <span className={`phone-join-step ${table ? "done" : "active"}`}>Code</span>
          <span className={`phone-join-step ${table ? "active" : ""}`}>Identity</span>
          <span className={`phone-join-step ${table && name.trim() && suspectId ? "active" : ""}`}>Ready</span>
        </div>
      </header>

      <div className="phone-stack">
        {!lobby && <div className="phone-card phone-join-card phone-stack">
          <div className="phone-join-card-header">
            <div>
              <div className="phone-join-card-title">Access Code</div>
              <div className="phone-join-card-subtitle">Shown on the host screen.</div>
            </div>
            <span className="phone-join-card-tag">Step 1</span>
          </div>
          <div className="phone-field phone-join-code">
            <label htmlFor="table-code">Join Code</label>
            <input id="table-code" className="phone-input phone-join-code-input" value={code} readOnly />
          </div>
          {!table && !error && <p className="phone-join-code-hint" role="status">Finding the table…</p>}
          <a className="phone-button secondary table-join-change" href="#/phone">Enter Another Code</a>
        </div>}

        {table?.status === "lobby" && (
          <form className="phone-card phone-join-card phone-stack table-join-form" onSubmit={(event) => { event.preventDefault(); void join(); }}>
            {/* The chosen detective (Option A, owner item 60: the whole printed card in their frame and glow) beside the name. */}
            <div className="table-join-who" style={selected ? { "--suspect": pawnColors[selected.id] } as CSSProperties : undefined}>
              {selected ? <span className="table-join-cardframe table-join-chosen-card" key={selected.id}>
                <Card id={selected.id} size="fill" highResolution sizes="(min-width: 700px) 150px, 28vw" label="" />
              </span> : <span className="table-join-cardframe table-join-chosen-empty" aria-hidden="true">?</span>}
              <div className="table-join-who-text">
                <div className="phone-field">
                  <label htmlFor="name">Detective Name</label>
                  <input id="name" className="phone-input" autoComplete="nickname" maxLength={60} placeholder="Your name"
                    value={name} onChange={(event) => setName(event.target.value)} />
                </div>
                <p className="table-join-chosen-line" aria-live="polite">{selected
                  ? <>You will play <b style={{ color: pawnColors[selected.id] }}>{selected.name}</b></>
                  : "Choose your suspect below"}</p>
              </div>
            </div>

            <div className="phone-join-suspects">
              <div className="phone-section-title" id="choose-suspect">Choose Your Suspect</div>
              <div className="phone-grid phone-grid-suspects phone-join-suspect-grid" role="group" aria-labelledby="choose-suspect">
                {orderedSuspects.map((suspect) => {
                  const isTaken = taken.has(suspect.id);
                  return (
                    <button key={suspect.id} type="button" aria-label={`${suspect.name}${isTaken ? ", taken" : ""}`}
                      aria-pressed={suspectId === suspect.id}
                      className={`phone-option phone-option-suspect phone-join-suspect ${suspectId === suspect.id ? "selected" : ""}`}
                      style={{ "--suspect": pawnColors[suspect.id] } as CSSProperties}
                      disabled={isTaken} onClick={() => setSuspect(suspect.id)}>
                      {/* Option A (owner, Dec 5): the whole printed card, which already names the suspect, in their colour. */}
                      <span className="table-join-cardframe"><Card id={suspect.id} size="fill" sizes="(min-width: 700px) 150px, 19vw" label="" /></span>
                      {isTaken && <span className="phone-taken-badge">Taken</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            <button type="submit" className="phone-button" disabled={submitting || !name.trim() || !suspectId || full}>
              {submitting ? "Joining…" : "Join the Table"}
            </button>
            {full && <p className="phone-join-code-hint">All seats are taken.</p>}
          </form>
        )}

        {(unavailable || (table && table.status !== "lobby")) && (
          <div className="phone-card phone-join-card phone-stack">
            <p>{table?.status === "active" ? "This investigation has already started." : "This investigation has ended."}</p>
            <button className="phone-button secondary" type="button" onClick={returnToPhoneJoin}>Join a new game</button>
          </div>
        )}
        {(error || joinError) && (
          <div className="phone-card phone-join-card"><p role="alert" className="table-error">{joinError || error}</p></div>
        )}
      </div>
    </div>
  );
}
