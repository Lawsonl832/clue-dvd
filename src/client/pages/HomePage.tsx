import { useState, useEffect, type CSSProperties } from "react";
import { Plus, Trash2, Sparkles } from "lucide-react";
import { gameStore, type LocalGameListItem } from "../hooks/useGameStore";
import NewGameModal from "../components/NewGameModal";
import { useSavedTable } from "../table/useTable";
import { pawnColors } from "../table/data";
import "./home.css";

interface Props {
  onNavigate: (path: string) => void;
}

const statusLabel: Record<string, string> = {
  setup: "Setup",
  in_progress: "In Progress",
  solved: "Solved",
  abandoned: "Abandoned",
};

const spectrum = ["S01", "S02", "S03", "S04", "S05", "S06", "S07", "S08", "S09", "S10"];

export default function HomePage({ onNavigate }: Props) {
  const [games, setGames] = useState<LocalGameListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showNewGame, setShowNewGame] = useState(false);
  const tableCode = useSavedTable("host");

  const loadGames = () => {
    setLoading(true);
    try {
      setGames(gameStore.listGames());
    } catch (err) {
      console.error("Failed to load games:", err);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadGames();
  }, []);

  const handleGameCreated = (gameId: string) => {
    setShowNewGame(false);
    loadGames();
    onNavigate(`/game/${gameId}`);
  };

  const handleDeleteGame = (e: React.MouseEvent, gameId: string) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to delete this investigation?")) {
      gameStore.deleteGame(gameId);
      loadGames();
    }
  };

  const formatDate = (dateStr: string) =>
    new Date(dateStr).toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  const caseCount = games.length + (tableCode ? 1 : 0);

  return (
    <div className="home lux-stage">
      <div className="home-hero" aria-hidden="true" />
      <div className="home-scrim" aria-hidden="true" />
      <div className="lux-frame home-frame" aria-hidden="true">
        <span className="lux-fan tl" /><span className="lux-fan tr" /><span className="lux-fan bl" /><span className="lux-fan br" />
      </div>

      <header className="home-top">
        <img className="home-icon" src="/images/theme/app-icon-160.webp" alt="" width={44} height={44} />
        <span className="lux-eyebrow home-top-label">Scotland Yard · Digital Table</span>
      </header>

      <div className="home-column">
        <p className="lux-eyebrow home-kicker"><span className="lux-live-dot" aria-hidden="true" /> A Mystery at Tudor Mansion · 1926</p>
        <h1 className="home-lockup" aria-label="Clue DVD Game Master">
          <span className="home-clue">CLUE</span>
          <span className="home-lockup-side">
            <span className="home-dvd">DVD</span>
            <span className="home-gm">Game Master</span>
          </span>
        </h1>
        <div className="lux-rule home-rule" aria-hidden="true"><span>◆</span></div>
        <p className="home-pitch">
          <em>Inspector Brown needs your help.</em> Gather your fellow detectives on their phones and uncover{" "}
          <b>Who</b>, <b>What</b>, <b>Where</b>, and <b>When</b>.
        </p>
        <div className="home-ctas">
          <button type="button" className="lux-btn lux-btn-gold" onClick={() => onNavigate("/host-lobby")}>
            <span aria-hidden="true">✦</span> Start Phone Lobby
          </button>
          <button type="button" className="lux-btn lux-btn-plum" onClick={() => setShowNewGame(true)}>
            <Plus size={16} aria-hidden="true" /> New Game
          </button>
        </div>

        <section className="home-cases" aria-labelledby="home-cases-title">
          <div className="home-cases-head">
            <h2 id="home-cases-title" className="lux-eyebrow lux-fleuron">Your Investigations</h2>
            <span className="home-cases-count">{caseCount} {caseCount === 1 ? "case" : "cases"} on file</span>
          </div>

          <div className="home-case-list">
            {tableCode && (
              <button type="button" className="home-case home-case-live" onClick={() => onNavigate(`/table/host/${tableCode}`)}>
                <span className="home-case-row">
                  <span className="home-badge home-badge-live"><span className="lux-live-dot" aria-hidden="true" /> Digital Table</span>
                  <span className="home-case-meta">Code {tableCode}</span>
                </span>
                <span className="home-case-title">Resume the Table</span>
                <span className="home-case-sub">Detectives rejoin on their phones with the same code</span>
                <span className="home-case-foot"><span /><span className="home-case-link">Resume Table →</span></span>
              </button>
            )}

            {loading ? (
              <div className="home-case home-case-empty" role="status">Opening the case files…</div>
            ) : games.length === 0 && !tableCode ? (
              <div className="home-case home-case-empty">
                <span className="home-case-title">No Investigations Yet</span>
                <span className="home-case-sub">Begin your first mystery at Tudor Mansion.</span>
                <button type="button" className="home-case-link home-case-start" onClick={() => setShowNewGame(true)}>
                  <Sparkles size={14} aria-hidden="true" /> Start New Investigation →
                </button>
              </div>
            ) : (
              games.map((game) => (
                <div
                  key={game.id}
                  role="button"
                  tabIndex={0}
                  className="home-case"
                  onClick={() => onNavigate(`/game/${game.id}`)}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onNavigate(`/game/${game.id}`); } }}
                >
                  <span className="home-case-row">
                    <span className={`home-badge home-badge-${game.status}`}>
                      {game.status === "solved" ? "✓ " : game.status === "in_progress" ? <><span className="lux-live-dot" aria-hidden="true" /> </> : null}
                      {statusLabel[game.status] ?? game.status}
                    </span>
                    <span className="home-case-meta">
                      {formatDate(game.createdAt)}
                      <button type="button" className="home-case-delete" onClick={(e) => handleDeleteGame(e, game.id)} title="Delete game" aria-label="Delete game">
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    </span>
                  </span>
                  <span className="home-case-title">{game.theme?.name || "Mystery"}</span>
                  <span className="home-case-sub">
                    <span className="capitalize">{game.difficulty}</span> · {game.playerCount} Players · {game.cluesRevealed}/{game.totalClues} Clues
                  </span>
                  <span className="home-case-foot">
                    <span />
                    <span className="home-case-link">{game.status === "solved" ? "View Dossier →" : "Resume Table →"}</span>
                  </span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <aside className="home-facts lux-panel">
        <span className="lux-eyebrow lux-fleuron">10 Suspects · 11 Valuables · 11 Locations · 10 Times</span>
        <span className="home-facts-line">12,100 Possible Mysteries at Tudor Mansion</span>
      </aside>

      <footer className="home-foot">
        <span className="lux-eyebrow home-foot-place">Tudor Mansion · Hampshire · Est. 1926</span>
        <span className="lux-spectrum" aria-hidden="true">
          {spectrum.map((id) => <i key={id} style={{ background: pawnColors[id] } as CSSProperties} />)}
        </span>
        <span className="home-foot-quote">“Keep that Red Reader close at hand…”</span>
      </footer>

      {showNewGame && (
        <NewGameModal
          onClose={() => setShowNewGame(false)}
          onCreated={handleGameCreated}
          onTableCreated={(code) => { setShowNewGame(false); onNavigate(`/table/host/${code}`); }}
        />
      )}
    </div>
  );
}
