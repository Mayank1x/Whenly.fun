"use client";
import { useEffect, useState } from "react";

// Keep development and preview visits out of the public site's GA4 stream.
const id =
  process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ??
  (typeof window !== "undefined" &&
  window.location.hostname === "www.whenly.fun"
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
// Only fixed, coarse counters. Never send the URL, session or a player identifier.
export function count(event: "page_view" | "share_action") {
  if (
    location.hostname !== "www.whenly.fun" ||
    preference() === "no" ||
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
  )
    return;
  try {
    if (localStorage.getItem("whenly-metrics") === "no") return;
  } catch {
    return;
  }
  void fetch("/api/v1/metrics", {
    method: "POST",
    headers: { "X-Whenly": "1", "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
  }).catch(() => {});
}
let counted = false;
export function Analytics() {
  useEffect(() => {
    if (!counted) {
      counted = true;
      count("page_view");
    }
    if (!eligible()) return;
    function sync() {
      if (preference() !== "yes" && window.gtag) {
        location.reload();
        return;
      }
      start();
    }
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  return null;
}

export function PrivacyPreference() {
  const [enabled, setEnabled] = useState<boolean>();
  useEffect(() => {
    if (!eligible()) return;
    const sync = () => setEnabled(preference() === "yes");
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  if (enabled === undefined) return null;
  return (
    <label>
      <input
        type="checkbox"
        style={{ width: 20 }}
        checked={enabled}
        onChange={(e) => {
          const next = e.target.checked;
          try {
            localStorage.setItem(key, next ? "yes" : "no");
          } catch {
            return;
          }
          setEnabled(next);
          if (next) start();
          else location.reload();
        }}
      />{" "}
      Enable Google Analytics on this browser
    </label>
  );
}
