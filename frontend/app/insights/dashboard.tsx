"use client";
import { useEffect, useState, useRef } from "react";
import {
  LockKeyhole,
  RefreshCw,
  Activity,
  Users,
  Timer,
  Eye,
  Trophy,
  RotateCcw,
} from "lucide-react";
import { api, usePlayer } from "../ui";
import styles from "./panel.module.css";

type Day = {
  day: string;
  views: number;
  players: number;
  returning: number;
  seconds: number;
  starters: number;
  solved: number;
};
type Snapshot = {
  days: Day[];
  minutes: { at: string; seconds: number }[];
  asOf: string;
  playersAsOf: string;
};
const number = (n: number) => n.toLocaleString("en-US");
const date = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
const time = (iso: string) => iso.slice(11, 16);
const duration = (s: number) =>
  Math.floor(s / 60) + "m " + Math.floor(s % 60) + "s";
const rate = (d: Day) =>
  d.starters ? Math.round((100 * d.solved) / d.starters) + "%" : "—";
const measures = {
  views: "Page views",
  players: "Active players",
  returning: "Returning players",
  solved: "Daily solves",
};
type Measure = keyof typeof measures;

export default function Dashboard() {
  const { player } = usePlayer();
  const [data, set] = useState<Snapshot>();
  const [error, fail] = useState("");
  const [access, status] = useState(0);
  const [busy, work] = useState(false);
  const [version, refresh] = useState(0);
  const [period, range] = useState(7);
  const [metric, select] = useState<Measure>("views");
  const [hover, point] = useState<number>();
  const redirecting = useRef(false);
  useEffect(() => {
    let active = true;
    let running = false;
    const controller = new AbortController();
    async function load() {
      if (document.hidden || running) return;
      running = true;
      work(true);
      try {
        const res = await fetch("/api/v1/insights", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!active || document.hidden) return;
        if (!res.ok) {
          set(undefined);
          status(res.status);
          fail(
            res.status === 403
              ? "This Google account doesn’t have owner access."
              : res.status === 401
                ? "Sign in with the Google account linked to your Whenly owner profile."
                : "Report unavailable. Please retry.",
          );
          return;
        }
        const body = await res.json();
        if (active && !document.hidden) {
          set(body);
          fail("");
          status(200);
        }
      } catch {
        if (active) {
          set(undefined);
          status(0);
          fail("Connection interrupted. Please retry.");
        }
      } finally {
        running = false;
        if (active) work(false);
      }
    }
    function visibility() {
      if (document.hidden) set(undefined);
      else void load();
    }
    function clear() {
      set(undefined);
    }
    void load();
    const timer = setInterval(load, 60000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", clear);
    window.addEventListener("pageshow", load);
    return () => {
      active = false;
      controller.abort();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", clear);
      window.removeEventListener("pageshow", load);
    };
  }, [version, player?.verified]);
  async function signIn() {
    if (redirecting.current) return;
    redirecting.current = true;
    try {
      await api("profile", {});
      location.assign("/api/v1/login?insights=1");
    } catch {
      redirecting.current = false;
      fail("Unable to start sign-in. Please try again.");
    }
  }
  const reload = () => refresh((v) => v + 1);
  if (!data)
    return (
      <main className={styles.gate}>
        <LockKeyhole />
        <h1>Whenly insights</h1>
        <p role="status">{error || "Checking access…"}</p>
        {access === 401 ? (
          <button onClick={signIn} className="primary">
            Continue with Google
          </button>
        ) : error ? (
          <button className="secondary" onClick={reload}>
            Retry
          </button>
        ) : null}
      </main>
    );
  const today = data.days.at(-1)!;
  const days = data.days.slice(-period);
  const live = data.minutes.slice(-5).reduce((n, m) => n + m.seconds, 0) / 300;
  const high = Math.max(1, ...days.map((d) => d[metric]));
  const peak = Math.max(60, ...data.minutes.map((m) => m.seconds));
  const index = hover ?? days.length - 1;
  const current = days[index] ?? today;
  const cards = [
    {
      label: "Page views",
      value: number(today.views),
      icon: Eye,
      detail: "Includes reloads",
    },
    {
      label: "Active players",
      value: number(today.players),
      icon: Users,
      detail: "Guessed or used a hint",
    },
    {
      label: "Returning players",
      value: number(today.returning),
      icon: RotateCcw,
      detail: "Also played yesterday",
    },
    {
      label: "Time per view",
      value: today.views ? duration(today.seconds / today.views) : "—",
      icon: Timer,
      detail: duration(today.seconds) + " focused in total",
    },
  ];
  return (
    <main className={styles.wrap}>
      <div className={styles.head}>
        <div>
          <small>OWNER ONLY · {date(today.day).toUpperCase()} UTC</small>
          <h1>Whenly insights</h1>
        </div>
        <button className="secondary" onClick={reload} disabled={busy}>
          <RefreshCw size={16} />
          {busy ? "Refreshing…" : "Refresh"}
        </button>
      </div>
      <div className={styles.kpis}>
        {cards.map(({ label, value, icon: Icon, detail }) => (
          <section className={styles.tile} key={label}>
            <span>
              <Icon size={17} />
              {label}
            </span>
            <b>{value}</b>
            <small>{detail}</small>
          </section>
        ))}
      </div>
      <div className={styles.split}>
        <section className={styles.tile}>
          <h2>
            <Activity size={18} /> Live traffic
          </h2>
          <b>{live.toFixed(2)}</b>
          <p>Estimated focused tabs · 5-minute average</p>
          <div className={styles.live}>
            {data.minutes.map((m) => (
              <i
                key={m.at}
                title={time(m.at) + " UTC · " + m.seconds + " focused seconds"}
                style={{
                  height: Math.max(4, (100 * m.seconds) / peak) + "%",
                  opacity: m.seconds ? 1 : 0.18,
                }}
              />
            ))}
          </div>
          <div className={styles.labels}>
            <small>30 min ago</small>
            <small>Last full minute</small>
          </div>
        </section>
        <section className={styles.tile}>
          <h2>
            <Trophy size={18} /> Daily completion
          </h2>
          <b>{rate(today)}</b>
          <p>
            {number(today.solved)} of {number(today.starters)} starters solved
            all rounds
          </p>
          <progress
            aria-label="Daily completion"
            value={today.solved}
            max={today.starters || 1}
          />
          <small>Opening a puzzle alone doesn’t count as a start.</small>
        </section>
      </div>
      <section className={styles.tile}>
        <div className={styles.controls}>
          <select
            aria-label="Chart metric"
            value={metric}
            onChange={(e) => select(e.target.value as Measure)}
          >
            {Object.entries(measures).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
          <div>
            {[7, 30].map((n) => (
              <button
                key={n}
                aria-pressed={period === n}
                onClick={() => {
                  range(n);
                  point(undefined);
                }}
              >
                {n} days
              </button>
            ))}
          </div>
        </div>
        <p>
          {date(current.day)} ·{" "}
          <strong>
            {number(current[metric])} {measures[metric].toLowerCase()}
          </strong>
        </p>
        <div className={styles.plot}>
          {days.map((d, i) => (
            <button
              key={d.day}
              aria-label={date(d.day) + " · " + d[metric]}
              aria-pressed={i === index}
              onFocus={() => point(i)}
              onClick={() => point(i)}
              onMouseEnter={() => point(i)}
            >
              <i
                style={{
                  height: Math.max(1.5, (100 * d[metric]) / high) + "%",
                  opacity: d[metric] ? 1 : 0.14,
                }}
              />
            </button>
          ))}
        </div>
        <div className={styles.labels}>
          <small>{date(days[0].day)}</small>
          <small>Today</small>
        </div>
        <details>
          <summary>Daily breakdown</summary>
          <div className={styles.table}>
            <table>
              <thead>
                <tr>
                  {[
                    "UTC",
                    "Views",
                    "Players",
                    "Returning",
                    "Solved / started",
                    "Time per view",
                  ].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {days
                  .slice()
                  .reverse()
                  .map((d) => (
                    <tr key={d.day}>
                      <td>{date(d.day)}</td>
                      <td>{number(d.views)}</td>
                      <td>{number(d.players)}</td>
                      <td>{number(d.returning)}</td>
                      <td>
                        {d.solved} / {d.starters}
                      </td>
                      <td>{d.views ? duration(d.seconds / d.views) : "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </details>
      </section>
      <p>
        Updated {time(data.asOf)} UTC · Player totals as of{" "}
        {time(data.playersAsOf)} UTC
      </p>
      <p>
        Traffic refreshes every minute while this page is visible. Focused tabs
        are estimated from reported seconds. Players are distinct game profiles,
        including guests. One person can have multiple profiles. Days start at
        midnight UTC. Dates without records show zero.
      </p>
    </main>
  );
}
