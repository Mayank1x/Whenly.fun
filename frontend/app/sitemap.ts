import { routes, base } from "./site";
import { subjects } from "./guides";
export default function sitemap() {
  return [...routes, ...subjects.map(([slug]) => "categories/" + slug)].map(
    (path) => ({ url: base + "/" + path }),
  );
}
