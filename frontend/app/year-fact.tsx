import type { GameData } from "./game";
import { Lightbulb } from "lucide-react";

export default function YearFact({ game }: { game: GameData }) {
  const fact = game.memory;
  if (!fact || game.mode !== "daily" || game.guesses.at(-1)?.hint !== "Correct")
    return null;
  return (
    <aside className="year-fact" aria-label="Year fact">
      <div>
        <Lightbulb size={17} aria-hidden="true" />
        {fact.recap ? "Remember" : "Also in"} {fact.year}
      </div>
      <p>{fact.text}</p>
    </aside>
  );
}
