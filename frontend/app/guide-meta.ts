import { base } from "./site";
export function guideMeta(
  path: string,
  title: string,
  description: string,
  image: string,
) {
  const images = [
    { url: base + "/preview/" + image, width: 1200, height: 630, alt: title },
  ];
  return {
    title,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      images,
      siteName: "Whenly",
      url: path,
      type: "website",
    },
    twitter: {
      card: "summary_large_image" as const,
      title,
      description,
      images,
    },
  };
}
