import Game from "./game";
import { subjects } from "./guides";
import { base } from "./site";
export default function Home() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "WebSite",
                name: "Whenly",
                alternateName: "Whenly.fun",
                url: base,
                inLanguage: "en",
                mainEntity: { "@id": base + "/#game" },
              },
              {
                "@type": "VideoGame",
                "@id": base + "/#game",
                name: "Whenly",
                url: base,
                description:
                  "Guess three mystery years from real events in a free daily history quiz.",
                inLanguage: "en",
                image: base + "/opengraph-image",
                genre: ["History quiz", "Trivia", "Puzzle"],
                gamePlatform: "Web browser",
                isAccessibleForFree: true,
              },
            ],
          }),
        }}
      />
      <Game />
      <section className="game-guide" aria-labelledby="daily-guide">
        <h2 id="daily-guide">Whenly · Daily Guess the Year Game</h2>
        <p>
          What year connects a movie release, a World Cup win and a space
          launch? In Whenly, every clue in a round points to the same year. You
          have five guesses. After each miss, the game tells you to go earlier
          or later.
        </p>
        <p>
          Solve Easy, Medium and Hard for up to 3,000 points. Easy gives you the
          decade. Each new round has a different year, and the daily quiz resets
          at midnight UTC. You can play free without an account.
        </p>
        <p>
          <a href="/how-to-play">How hints and scoring work</a> ·{" "}
          <a href="/practice">Practice guessing years</a>
        </p>
        <h2>
          <a href="/categories">Play by category</a>
        </h2>
        <p>
          Prefer a single subject? Choose a quiz and use up to three clues from
          that category.
        </p>
        <div className="subject-links">
          {subjects.map(([slug, name]) => (
            <a key={slug} href={"/categories/" + slug}>
              {name} quiz
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
