"use client";
import { useEffect } from "react";

function skipMeasurement() {
  if (
    navigator.doNotTrack === "1" ||
    ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl)
  )
    return true;
  try {
    return (
      localStorage.getItem("whenly-ga-consent") === "no" ||
      localStorage.getItem("whenly-metrics") === "no"
    );
  } catch {
    return true;
  }
}

function startGoogle(production: boolean) {
  const id =
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ??
    (production ? "G-4KHNP5N63K" : undefined);
  if (
    !id ||
    !/^G-[A-Z0-9]+$/.test(id) ||
    location.pathname.startsWith("/challenge/") ||
    document.getElementById("traffic-frame")
  )
    return;
  // Google's automatic page view can ignore page_location overrides.
  // Isolate the tag from the game DOM, title, address and link interactions.
  const frame = document.createElement("iframe");
  frame.hidden = true;
  frame.id = "traffic-frame";
  frame.title = "Site traffic";
  frame.referrerPolicy = "no-referrer";
  frame.src = "/traffic.html#" + id;
  document.body.appendChild(frame);
}

function count(
  body: { event: "page_view" } | { event: "visible_time"; seconds: number },
) {
  void fetch("/api/v1/metrics", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Whenly": "1" },
    credentials: "omit",
    referrerPolicy: "no-referrer",
    keepalive: true,
    body: JSON.stringify(body),
  }).catch(() => {});
}
let counted = false;
export function Analytics() {
  useEffect(() => {
    if (skipMeasurement()) return;
    const production = location.hostname === "www.whenly.fun";
    startGoogle(production);
    if (!production) return;
    if (!counted) {
      counted = true;
      count({ event: "page_view" });
    }
    // Record only seconds in a visible, focused tab. No persistent session key.
    let since: number | undefined;
    let timer: number | undefined;
    function flush() {
      if (since === undefined) return;
      const now = performance.now();
      const seconds = Math.min(60, Math.floor((now - since) / 1000));
      since = now;
      if (seconds > 0 && !skipMeasurement())
        count({ event: "visible_time", seconds });
    }
    function stop() {
      window.clearInterval(timer);
      flush();
      since = undefined;
    }
    function sync() {
      if (document.hidden || !document.hasFocus()) return stop();
      if (since !== undefined) return;
      since = performance.now();
      timer = window.setInterval(flush, 60000);
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", stop);
    window.addEventListener("pageshow", sync);
    window.addEventListener("blur", stop);
    window.addEventListener("focus", sync);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", stop);
      window.removeEventListener("pageshow", sync);
      window.removeEventListener("blur", stop);
      window.removeEventListener("focus", sync);
    };
  }, []);
  return null;
}
