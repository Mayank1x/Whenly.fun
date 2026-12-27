import { useEffect, useRef } from "react";

export function playTime(ms: number) {
  const seconds = Math.floor(ms / 1000);
  if (seconds < 60) return seconds === 0 && ms > 0 ? "<1s" : seconds + "s";
  const hours = Math.floor(seconds / 3600);
  return (
    (hours ? hours + "h " : "") +
    (Math.floor(seconds / 60) % 60) +
    "m " +
    (seconds % 60) +
    "s"
  );
}

// Only visibility and activity signals go to the game server. The server
// tracks elapsed time and enforces the idle cutoff, even if a tab crashes.
export function useGameClock(id: string | undefined, timing: boolean) {
  const previous = useRef<string | undefined>(undefined);
  useEffect(() => {
    const restored = previous.current !== id;
    previous.current = id;
    if (!id || !timing) return;
    let hidden = document.hidden;
    let sent = Date.now();
    let pending: ReturnType<typeof setTimeout> | undefined;
    function signal(paused: boolean) {
      clearTimeout(pending);
      pending = undefined;
      sent = Date.now();
      void fetch("/api/v1/games/" + id + "/clock", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", "X-Whenly": "1" },
        body: JSON.stringify({ paused }),
      }).catch(() => {
        /* The next game action also advances the clock. */
      });
    }
    function visibility(next: boolean) {
      if (next === hidden) return;
      hidden = next;
      signal(hidden);
    }
    const sync = () => visibility(document.hidden);
    const hide = () => visibility(true);
    function activity() {
      if (hidden) return;
      // Coalesce rapid gestures. Resume immediately after an idle interval.
      if (Date.now() - sent >= 55000) signal(false);
      else if (!pending) pending = setTimeout(() => signal(false), 2000);
    }
    if (hidden || restored) signal(hidden);
    document.addEventListener("visibilitychange", sync);
    window.addEventListener("pagehide", hide);
    window.addEventListener("pageshow", sync);
    const inputs = ["pointerdown", "keydown", "input", "scroll"];
    for (const type of inputs)
      window.addEventListener(type, activity, { passive: true });
    return () => {
      clearTimeout(pending);
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pagehide", hide);
      window.removeEventListener("pageshow", sync);
      for (const type of inputs) window.removeEventListener(type, activity);
      if (!hidden) signal(true);
    };
  }, [id, timing]);
}
