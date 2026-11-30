// Pulls projects straight from GitHub (studio + personal account). Falls back to a bundled snapshot
// when the API is unreachable or rate limited.
import snapshot from "./github-snapshot.json";

export interface ChronicleEvent {
  name: string;
  owner: string;
  description: string;
  language: string;
  created: string; // ISO
  pushed: string; // ISO
  url: string;
  stars: number;
  commits: { msg: string; date: string }[];
}

export interface Portfolio {
  /** 2026 onwards: hung on the clothesline in the projects hall */
  recent: ChronicleEvent[];
  /** everything older: kept in the searchable archive trunk */
  archive: ChronicleEvent[];
}

export const OWNERS = ["zetalabs-in", "d3osaju"];
const CUTOFF = "2026-01-01T00:00:00Z";

interface Repo {
  name: string; description: string | null; language: string | null; created_at: string;
  pushed_at: string; html_url: string; stargazers_count: number; fork: boolean;
}

async function gh<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Accept: "application/vnd.github+json", ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) },
    next: { revalidate: 3600 },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  return res.json() as Promise<T>;
}

const split = (all: ChronicleEvent[]): Portfolio => {
  const sorted = [...all].sort((a, b) => +new Date(a.created) - +new Date(b.created));
  return {
    recent: sorted.filter((e) => e.created >= CUTOFF),
    archive: sorted.filter((e) => e.created < CUTOFF).reverse(), // newest first in the box
  };
};

export async function getPortfolio(): Promise<Portfolio> {
  try {
    const lists = await Promise.all(
      OWNERS.map(async (owner) =>
        (await gh<Repo[]>(`/users/${owner}/repos?per_page=100&type=owner`))
          // skip forks and the profile-README repo (named after the account)
          .filter((r) => !r.fork && r.name.toLowerCase() !== owner)
          .map((r): ChronicleEvent => ({
            name: r.name,
            owner,
            description: r.description ?? "",
            language: r.language ?? "Mixed",
            created: r.created_at,
            pushed: r.pushed_at,
            url: r.html_url,
            stars: r.stargazers_count,
            commits: [],
          })),
      ),
    );
    const all = lists.flat();
    if (!all.length) throw new Error("empty");
    const p = split(all);
    // recent commit messages only for the clothesline (keeps us well under the unauthenticated rate limit)
    await Promise.all(
      p.recent.map(async (e) => {
        try {
          const c = await gh<{ commit: { message: string; author: { date: string } } }[]>(`/repos/${e.owner}/${e.name}/commits?per_page=3`);
          e.commits = c.map((x) => ({ msg: x.commit.message.split("\n")[0].slice(0, 80), date: x.commit.author.date }));
        } catch { /* keep empty */ }
      }),
    );
    return p;
  } catch {
    return split(snapshot as ChronicleEvent[]);
  }
}
