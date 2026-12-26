import { routes, base } from "./site";
import { subjects, stories } from "./guides";
export default function sitemap() {
  return [
    ...routes,
    "history",
    ...subjects.map(([slug]) => "categories/" + slug),
    ...stories.map((s) => "history/guides/" + s.slug),
  ].map((path) => ({ url: base + "/" + path }));
}
