"use client";
import { useEffect, useState } from "react";

// Keep development and preview visits out of the public site's GA4 stream.
const id =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ??
  (typeof window !== "undefined" && window.location.hostname === "www.whenly.fun"
    ? "G-4KHNP5N63K"
    : undefined);
const key = "whenly-ga-consent";
declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}
function preference() {
  try {
    return localStorage.getItem(key);
  } catch {
    return "no";
  }
}
function eligible() {
  return (
    id &&
    /^G-[A-Z0-9]+$/.test(id) &&
    !location.pathname.startsWith("/challenge/")
  );
}
function start() {
  if (!eligible() || preference() !== "yes" || window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer!.push(arguments);
  };
  window.gtag("js", new Date());
  window.gtag("config", id, {
    page_location: location.origin + location.pathname,
    page_referrer: "",
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement("script");
  script.async = true;
  script.referrerPolicy = "no-referrer";
  script.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.appendChild(script);
}
export function measure(
  event: string,
  fields?: Record<string, string | number>,
) {
  if (!eligible() || preference() !== "yes") return;
  start();
  window.gtag?.("event", "whenly_" + event, fields ?? {});
}
export function Analytics() {
  const [choice, setChoice] = useState<string | null>();
  const [settings, show] = useState(false);
  useEffect(() => {
    if (!eligible()) return;
    function sync() {
      const value = preference();
      if (value !== "yes" && window.gtag) {
        location.reload();
        return;
      }
      setChoice(value);
      start();
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  if (choice === undefined) return null;
  function choose(value: string) {
    try {
      localStorage.setItem(key, value);
    } catch {
      setChoice("no");
      return;
    }
    if (value === "no" && window.gtag) {
      location.reload();
      return;
    }
    setChoice(value);
    show(false);
    start();
  }
  return (
    <aside className="metrics-choice" aria-label="Analytics preferences">
      {choice && !settings ? (
        <button onClick={() => show(true)}>Analytics settings</button>
      ) : (
        <>
          <p>
            Allow Google Analytics cookies to measure visits and game progress?{" "}
            <a href="/privacy">Privacy policy</a>
          </p>
          <button onClick={() => choose("no")}>Decline</button>
          <button onClick={() => choose("yes")}>Allow analytics</button>
        </>
      )}
    </aside>
  );
}
