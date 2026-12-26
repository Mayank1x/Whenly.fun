import { makeCard } from "../../card";
import { subjects, stories } from "../../guides";
export const dynamicParams = false;
export const dynamic = "force-static";
export function generateStaticParams() {
  return [
    "history",
    ...subjects.map(([slug]) => slug),
    ...stories.map((s) => s.slug),
  ].map((key) => ({ key }));
}
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params,
    subject = subjects.find(([s]) => s === key),
    story = stories.find((s) => s.slug === key);
  return subject
    ? makeCard(subject[1] + " quiz", "Guess the year   /   Three clues")
    : makeCard(
        story?.title ?? "History in three dates",
        "Timelines   /   Quick quiz",
      );
}
