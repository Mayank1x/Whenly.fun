import { stories } from "../guides";
import { guideMeta } from "../guide-meta";
export const metadata = guideMeta(
  "/history",
  "History Timelines and Mini Quizzes | Whenly",
  "Explore the history behind familiar clues, compare dates and test yourself with a short question after each timeline.",
  "history",
);
export default function History() {
  return (
    <main>
      <article className="panel editorial">
        <h1 className="heading">History in three dates</h1>
        <p className="intro">
          A launch, a discovery and a public announcement can happen years
          apart. Follow each timeline, then try the question at the end.
        </p>
        {stories.map((s) => (
          <div key={s.slug}>
            <h2>
              <a href={"/history/guides/" + s.slug}>{s.title}</a>
            </h2>
            <p>{s.answer}</p>
          </div>
        ))}
        <p className="back-game">
          <a href="/archive">Explore past daily puzzles</a> ·{" "}
          <a href="/categories">Play by category</a>
        </p>
      </article>
    </main>
  );
}
