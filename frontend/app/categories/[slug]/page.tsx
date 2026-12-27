import { notFound } from "next/navigation";
import { subjects } from "../../guides";
import { guideMeta } from "../../guide-meta";
import Game from "../../game";
type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return subjects.map(([slug]) => ({ slug }));
}
function find(key: string) {
  return subjects.find((s) => s[0] === key) ?? notFound();
}
export async function generateMetadata({ params }: Props) {
  const [slug, name, lead] = find((await params).slug);
  return guideMeta(
    "/categories/" + slug,
    name + " Quiz – Guess the Year | Whenly",
    lead +
      " Guess the year from three " +
      name.toLowerCase() +
      " clues in a free practice round.",
    slug,
  );
}
export default async function Category({ params }: Props) {
  const subject = find((await params).slug),
    index = subjects.indexOf(subject),
    [, , lead] = subject;
  return (
    <>
      <Game practice categories fixedTopic={index} intro={lead} />
      <section className="game-guide">
        <p>
          <a href="/categories">Browse all categories</a> ·{" "}
          <a href="/">Daily puzzle</a>
        </p>
      </section>
    </>
  );
}
