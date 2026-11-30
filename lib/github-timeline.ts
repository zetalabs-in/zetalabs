// Pulls the chronicle (timeline) straight from GitHub. Falls back to a snapshot when the API is unreachable / rate limited.
export interface ChronicleEvent {
  name: string;
  description: string;
  language: string;
  created: string; // ISO
  pushed: string; // ISO
  url: string;
  stars: number;
  commits: { msg: string; date: string }[];
}

const OWNER = "zetalabs-in";

const SNAPSHOT: ChronicleEvent[] = [
  { name: "Prism", description: "Learn and Earn : MLM based article publisher", language: "TypeScript", created: "2024-08-21T18:07:38Z", pushed: "2024-10-27T19:00:46Z", url: `https://github.com/${OWNER}/Prism`, stars: 0, commits: [] },
  { name: "syncolabs", description: "Synthetic Collaboration Lab: a decentralized, agent-powered platform for generating, validating and verifying synthetic datasets.", language: "JavaScript", created: "2025-03-30T17:29:29Z", pushed: "2025-03-31T10:51:37Z", url: `https://github.com/${OWNER}/syncolabs`, stars: 0, commits: [] },
  { name: "hirethemnow", description: "A C# build from the hiring-tools era.", language: "C#", created: "2025-09-25T18:58:44Z", pushed: "2025-10-22T15:47:16Z", url: `https://github.com/${OWNER}/hirethemnow`, stars: 0, commits: [] },
  { name: "kai", description: "Kai - The Linux AI Assistant", language: "Python", created: "2025-11-30T20:40:25Z", pushed: "2025-11-30T21:18:46Z", url: `https://github.com/${OWNER}/kai`, stars: 0, commits: [] },
  { name: "prophecy", description: "random qoutes for the belivers", language: "TypeScript", created: "2026-01-15T13:46:00Z", pushed: "2026-01-15T15:27:20Z", url: `https://github.com/${OWNER}/prophecy`, stars: 0, commits: [] },
  { name: "zetalabs", description: "The ZetaLabs home: security engineering collective, blog and this castle.", language: "TypeScript", created: "2026-01-15T15:58:11Z", pushed: "2026-06-18T14:00:54Z", url: `https://github.com/${OWNER}/zetalabs`, stars: 0, commits: [] },
  { name: "peekaboo", description: "cheat exams", language: "Python", created: "2026-02-14T01:56:00Z", pushed: "2026-02-14T01:58:26Z", url: `https://github.com/${OWNER}/peekaboo`, stars: 0, commits: [] },
];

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

export async function getChronicle(): Promise<ChronicleEvent[]> {
  try {
    const repos = (await gh<Repo[]>(`/users/${OWNER}/repos?per_page=100&type=owner`)).filter((r) => !r.fork);
    if (!repos.length) return SNAPSHOT;
    const events = await Promise.all(
      repos.map(async (r): Promise<ChronicleEvent> => {
        let commits: ChronicleEvent["commits"] = [];
        try {
          const c = await gh<{ commit: { message: string; author: { date: string } } }[]>(`/repos/${OWNER}/${r.name}/commits?per_page=3`);
          commits = c.map((x) => ({ msg: x.commit.message.split("\n")[0].slice(0, 80), date: x.commit.author.date }));
        } catch { /* keep empty */ }
        return {
          name: r.name,
          description: r.description ?? "A quiet experiment in the archive.",
          language: r.language ?? "Mixed",
          created: r.created_at, pushed: r.pushed_at, url: r.html_url, stars: r.stargazers_count, commits,
        };
      }),
    );
    return events.sort((a, b) => +new Date(a.created) - +new Date(b.created));
  } catch {
    return SNAPSHOT;
  }
}
