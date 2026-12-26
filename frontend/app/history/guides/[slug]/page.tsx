import { notFound } from "next/navigation";
import { stories, subjects } from "../../../guides";
import { guideMeta } from "../../../guide-meta";
import { base } from "../../../site";
type Props = { params: Promise<{ slug: string }> };
export function generateStaticParams() {
  return stories.map(({ slug }) => ({ slug }));
}
function story(key: string) {
  return stories.find((s) => s.slug === key) ?? notFound();
}
export async function generateMetadata({ params }: Props) {
  const s = story((await params).slug);
  return guideMeta(
    "/history/guides/" + s.slug,
    s.title + " | Whenly",
    s.answer,
    s.slug,
  );
}
export default async function Guide({ params }: Props) {
  const s = story((await params).slug),
    subject = subjects[s.topic],
    next = stories[(stories.indexOf(s) + 1) % stories.length];
  return (
    <main>
      <article className="panel editorial">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              headline: s.title,
              description: s.answer,
              url: base + "/history/guides/" + s.slug,
              image: base + "/preview/" + s.slug,
              author: { "@type": "Organization", name: "Whenly", url: base },
              citation: s.sources.map((x) => x[1]),
            }),
          }}
        />
        <a href="/history">← All timelines</a>
        <h1 className="heading">{s.title}</h1>
        <p className="intro">{s.answer}</p>
        {s.steps.map(([year, title, text]) => (
          <div key={year}>
            <h2>
              {year} · {title}
            </h2>
            <p>{text}</p>
          </div>
        ))}
        <details className="guide">
          <summary>{s.question}</summary>
          <p>{s.solution}</p>
        </details>
        <h2>Sources</h2>
        {s.sources.map(([label, url]) => (
          <p key={url}>
            <a href={url}>{label}</a>
          </p>
        ))}
        <p className="back-game">
          <a href={"/categories/" + subject[0]}>Play the {subject[1]} quiz</a>
        </p>
        <p>
          Next read · <a href={"/history/guides/" + next.slug}>{next.title}</a>
        </p>
      </article>
    </main>
  );
}
