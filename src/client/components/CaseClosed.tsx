import { useState } from "react";
import { ArrowLeft, BookOpen, CheckCircle } from "lucide-react";

type SolutionCard = { label: string; value: string; imageSrc?: string };

export function CaseWinner({ name }: { name: string }) {
  return (
    <div className="game-header-solved">
      <div className="game-header-solved-badge"><CheckCircle className="h-6 w-6" /><span>Case Solved</span></div>
      <div className="game-header-solved-winner">
        <span className="game-header-solved-winner-label">Winner</span>
        <span className="game-header-solved-winner-name">{name}</span>
      </div>
    </div>
  );
}

export function CaseClosed({ cards = [], closing, onReturn, returnLabel = "Return to Case Files" }: {
  cards?: SolutionCard[];
  closing?: string | null;
  onReturn: () => void;
  returnLabel?: string;
}) {
  return (
    <main className="game-solved">
      <div className="game-solved-inner">
        <div className="game-solved-header">
          <div className="game-solved-header-deco" aria-hidden="true">
            <span className="game-solved-header-deco-line" />
            <span className="game-solved-header-deco-diamond" />
            <span className="game-solved-header-deco-line" />
          </div>
          <h2 className="game-solved-title">Case Closed</h2>
          <p className="game-solved-subtitle">{cards.length ? "The mystery has been unraveled." : "The investigation has ended."}</p>
        </div>
        {cards.length > 0 && <div className="game-solved-cards">
          {cards.map((card, index) => <RevealCard key={card.label} index={index} {...card} />)}
        </div>}
        {closing && <div className="game-solved-narrative">
          <div className="game-solved-narrative-icon"><BookOpen className="w-5 h-5" /></div>
          <p className="game-solved-narrative-text">{closing}</p>
        </div>}
        <div className="game-solved-actions">
          <button className="game-solved-return-btn" onClick={onReturn} type="button">
            <ArrowLeft className="w-4 h-4" />{returnLabel}
          </button>
        </div>
      </div>
    </main>
  );
}

function RevealCard({
  label,
  value,
  index,
  imageSrc,
}: {
  label: string;
  value: string;
  index: number;
  imageSrc?: string;
}) {
  const [flipped, setFlipped] = useState(false);

  return (
    <button
      className={`reveal-card ${flipped ? "reveal-card-flipped" : ""}`}
      onClick={() => setFlipped((current) => !current)}
      aria-label={flipped ? `${label}: ${value}` : `Reveal ${label}`}
      aria-pressed={flipped}
      style={{ transitionDelay: `${index * 60}ms` }}
      type="button"
    >
      <div className="reveal-card-inner">
        <div className="reveal-card-face reveal-card-front">
          <span className="reveal-card-label">{label}</span>
          <span className="reveal-card-divider" aria-hidden="true" />
          <span className="reveal-card-hint">Tap to reveal</span>
        </div>
        <div className="reveal-card-face reveal-card-back">
          <span className="reveal-card-label">{label}</span>
          {imageSrc && (
            <div className="reveal-card-media">
              <img className="reveal-card-image" src={imageSrc} alt={flipped ? value : ""} />
            </div>
          )}
        </div>
      </div>
    </button>
  );
}
