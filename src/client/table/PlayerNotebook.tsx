import { CaseWinner } from "../components/CaseClosed";
import { ArtCard } from "./common";
import type { PublicTable } from "./api";
import { categories } from "./data";

export { PrivateNotes } from "./DetectiveNotes";

export function SolvedCase({ table }: { table: PublicTable }) {
  const winner = table.players.find(({ id }) => id === table.winnerPlayerId);
  const solution = table.revealedSolution;
  return (
    <section className="phone-stack table-phone-solved" aria-label="Case result">
      {winner ? <CaseWinner name={winner.name} /> : <p className="phone-subtitle">The investigation has ended.</p>}
      {solution && <div className="table-solution-grid">
        {categories.map(({ field, label }) => <div key={field}>
          <h2 className="phone-section-title">{label}</h2>
          <ArtCard id={solution[field]} />
        </div>)}
      </div>}
      {table.closing && <p className="game-solved-narrative">{table.closing}</p>}
      <a className="phone-button secondary" href="#/phone">Return to phone lobby</a>
    </section>
  );
}
