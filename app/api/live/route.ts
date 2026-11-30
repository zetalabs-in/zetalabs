// Live data for the house: latest GitHub activity across both accounts + Kochi's real weather & time.
// Cached on the server so every visitor shares one fetch (keeps us far below GitHub's anonymous rate limit).
import { NextResponse } from "next/server";
import { OWNERS } from "@/lib/github-timeline";

export const revalidate = 900; // 15 min

type Ev = { type: string; repo: { name: string }; created_at: string; payload: { action?: string; ref_type?: string; pull_request?: { title?: string; number?: number } } };
type Repo = { name: string; full_name: string; pushed_at: string; stargazers_count: number; fork: boolean };
type Commit = { commit: { message: string; author: { date: string } }; html_url: string };

export interface LiveData {
  updated: string;
  commits: { repo: string; msg: string; at: string; url: string }[];
  feed: { text: string; repo: string; at: string }[];
  stars: number;
  repos: number;
  weather: { temp: number; code: number; isDay: boolean; rain: boolean; label: string; local: string; sunrise: string; sunset: string } | null;
}

async function gh<T>(path: string): Promise<T> {
  const r = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
    next: { revalidate },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r.json() as Promise<T>;
}

const WMO: Record<number, string> = {
  0: "clear sky", 1: "mostly clear", 2: "partly cloudy", 3: "overcast", 45: "foggy", 48: "foggy",
  51: "light drizzle", 53: "drizzle", 55: "heavy drizzle", 61: "light rain", 63: "rain", 65: "heavy rain",
  80: "rain showers", 81: "rain showers", 82: "monsoon downpour", 95: "thunderstorm", 96: "thunderstorm", 99: "thunderstorm",
};

function describe(e: Ev): string | null {
  const repo = e.repo.name.split("/")[1];
  switch (e.type) {
    case "PushEvent": return `pushed to ${repo}`;
    case "CreateEvent": return e.payload.ref_type === "repository" ? `started a new project: ${repo}` : null;
    case "PullRequestEvent": return `${e.payload.action === "closed" ? "closed" : e.payload.action} PR #${e.payload.pull_request?.number ?? ""} in ${repo}`;
    case "WatchEvent": return `starred ${e.repo.name}`;
    case "ForkEvent": return `forked ${e.repo.name}`;
    case "ReleaseEvent": return `released ${repo}`;
    case "IssuesEvent": return `${e.payload.action} an issue in ${repo}`;
    default: return null;
  }
}

export async function GET() {
  const out: LiveData = { updated: new Date().toISOString(), commits: [], feed: [], stars: 0, repos: 0, weather: null };

  await Promise.all([
    // activity feed
    (async () => {
      const lists = await Promise.allSettled(OWNERS.map((o) => gh<Ev[]>(`/users/${o}/events/public?per_page=30`)));
      const evs = lists.flatMap((l) => (l.status === "fulfilled" ? l.value : []));
      evs.sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at));
      const seen = new Set<string>();
      for (const e of evs) {
        const text = describe(e);
        if (!text) continue;
        const key = `${text}@${e.created_at.slice(0, 10)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.feed.push({ text, repo: e.repo.name, at: e.created_at });
        if (out.feed.length >= 8) break;
      }
    })(),
    // repos → stars + latest commit messages from the most recently pushed repos
    (async () => {
      const lists = await Promise.allSettled(OWNERS.map((o) => gh<Repo[]>(`/users/${o}/repos?per_page=100&type=owner&sort=pushed`)));
      const repos = lists.flatMap((l) => (l.status === "fulfilled" ? l.value : [])).filter((r) => !r.fork);
      out.repos = repos.length;
      out.stars = repos.reduce((s, r) => s + r.stargazers_count, 0);
      const top = repos.sort((a, b) => +new Date(b.pushed_at) - +new Date(a.pushed_at)).slice(0, 2);
      const cs = await Promise.allSettled(top.map((r) => gh<Commit[]>(`/repos/${r.full_name}/commits?per_page=3`)));
      cs.forEach((c, i) => {
        if (c.status !== "fulfilled") return;
        for (const x of c.value) out.commits.push({ repo: top[i].name, msg: x.commit.message.split("\n")[0].slice(0, 90), at: x.commit.author.date, url: x.html_url });
      });
      out.commits.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    })().catch(() => {}),
    // Kochi weather (Open-Meteo, no key)
    (async () => {
      const r = await fetch(
        "https://api.open-meteo.com/v1/forecast?latitude=9.93&longitude=76.27&current=temperature_2m,weather_code,is_day,precipitation&daily=sunrise,sunset&forecast_days=1&timezone=Asia%2FKolkata",
        { next: { revalidate: 900 } },
      );
      if (!r.ok) return;
      const j = (await r.json()) as { current: { time: string; temperature_2m: number; weather_code: number; is_day: number; precipitation: number }; daily?: { sunrise: string[]; sunset: string[] } };
      const c = j.current;
      out.weather = {
        temp: Math.round(c.temperature_2m),
        code: c.weather_code,
        isDay: c.is_day === 1,
        rain: c.precipitation > 0.05 || (c.weather_code >= 51 && c.weather_code <= 99 && c.weather_code !== 71),
        label: WMO[c.weather_code] ?? "fair",
        local: c.time,
        sunrise: j.daily?.sunrise?.[0] ?? "",
        sunset: j.daily?.sunset?.[0] ?? "",
      };
    })().catch(() => {}),
  ]).catch(() => {});

  return NextResponse.json(out, { headers: { "Cache-Control": "public, s-maxage=900, stale-while-revalidate=1800" } });
}
