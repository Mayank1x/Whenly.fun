const productionHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
export const base = (
  process.env.SITE_URL ||
  (productionHost ? "https://" + productionHost : "http://localhost:3217")
).replace(/\/$/, "");
export const routes = [
  "",
  "practice",
  "categories",
  "leaderboard",
  "how-to-play",
  "about",
  "privacy",
  "terms",
  "contact",
];
