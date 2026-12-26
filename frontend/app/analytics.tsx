"use client";
import { useEffect } from "react";

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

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
    window.gtag ||
    location.pathname.startsWith("/challenge/")
  )
    return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () {
    window.dataLayer!.push(arguments);
  };
  // Never infer consent from a visit. Configure before the tag loads.
  window.gtag("consent", "default", {
    analytics_storage: "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
  });
  window.gtag("set", "ads_data_redaction", true);
  window.gtag("js", new Date());
  window.gtag("config", id, {
    page_location: location.origin + "/",
    page_title: "Whenly",
    page_referrer: "",
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    allow_enhanced_conversions: false,
  });
  const tag = document.createElement("script");
  tag.async = true;
  tag.referrerPolicy = "no-referrer";
  tag.src = "https://www.googletagmanager.com/gtag/js?id=" + id;
  document.head.appendChild(tag);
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
