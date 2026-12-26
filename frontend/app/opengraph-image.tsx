import { makeCard } from "./card";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export default function Card() {
  return makeCard("Guess the year", "Daily history quiz   /   Three rounds");
}
