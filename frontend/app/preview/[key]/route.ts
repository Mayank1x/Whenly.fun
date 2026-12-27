import { makeCard } from "../../card";
import { subjects } from "../../guides";
export const dynamicParams = false;
export const dynamic = "force-static";
export function generateStaticParams() {
  return [...subjects.map(([slug]) => slug)].map((key) => ({ key }));
}
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params,
    subject = subjects.find(([s]) => s === key);
  if (!subject) return new Response(null, { status: 404 });
  return makeCard(subject[1] + " quiz", "Guess the year   /   Three clues");
}
