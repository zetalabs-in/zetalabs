"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ChronicleEvent } from "@/lib/github-timeline";

const HAND = { fontFamily: "var(--hand)" };
const year = (e: ChronicleEvent) => new Date(e.created).getUTCFullYear();
const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

function Mark({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (<>{text.slice(0, i)}<mark className="bg-[#ffd84d] px-0.5 text-[#141414]">{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>);
}

const chip = (on: boolean) =>
  `whitespace-nowrap border-2 border-[#141414] px-2.5 py-0.5 font-mono text-[11px] transition ${on ? "bg-[#141414] text-white" : "bg-white hover:bg-[#fff3b0]"}`;

/** The archive trunk, opened: every project from before 2026, searchable. */
export default function ArchiveSheet({ items, onClose }: { items: ChronicleEvent[]; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [yr, setYr] = useState<number | null>(null);
  const [lang, setLang] = useState<string | null>(null);
  const [owner, setOwner] = useState<string | null>(null);
  const [sort, setSort] = useState<"new" | "stars">("new");
  const input = useRef<HTMLInputElement>(null);

  const years = useMemo(() => [...new Set(items.map(year))].sort((a, b) => b - a), [items]);
  const langs = useMemo(() => {
    const c = new Map<string, number>();
    items.forEach((e) => c.set(e.language, (c.get(e.language) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([l]) => l);
  }, [items]);
  const owners = useMemo(() => [...new Set(items.map((e) => e.owner))], [items]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return items
      .filter((e) => (yr ? year(e) === yr : true) && (lang ? e.language === lang : true) && (owner ? e.owner === owner : true))
      .filter((e) => !t || `${e.name} ${e.description} ${e.language} ${e.owner} ${year(e)}`.toLowerCase().includes(t))
      .sort((a, b) => (sort === "stars" ? b.stars - a.stars || +new Date(b.created) - +new Date(a.created) : +new Date(b.created) - +new Date(a.created)));
  }, [items, q, yr, lang, owner, sort]);

  useEffect(() => {
    input.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === "/" && document.activeElement !== input.current) { e.preventDefault(); input.current?.focus(); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);

  const reset = () => { setQ(""); setYr(null); setLang(null); setOwner(null); };

  return (
    <div data-ui className="fixed inset-0 z-[55] grid place-items-center bg-[#141414]/35 p-3 backdrop-blur-[2px] md:p-8" onClick={onClose}>
      <div
        role="dialog" aria-modal="true" aria-label="Project archive"
        className="sheet relative flex max-h-[88vh] w-full max-w-4xl flex-col border-2 border-[#141414] bg-[#fffdf8] text-[#141414] shadow-[6px_6px_0_#141414]"
        onClick={(e) => e.stopPropagation()}
      >
        <span className="tape -left-4 -top-3 -rotate-12" /><span className="tape -right-4 -top-3 rotate-12" />
        <header className="border-b-2 border-dashed border-neutral-300 p-5 pb-4 md:p-7 md:pb-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#c2502e]">the archive trunk · before 2026</p>
              <h3 className="mt-1 text-5xl leading-none md:text-6xl" style={HAND}>Old projects, kept safe.</h3>
            </div>
            <button onClick={onClose} className="text-4xl leading-none" style={HAND} aria-label="close archive">×</button>
          </div>
          <label className="mt-4 flex items-center gap-2 border-2 border-[#141414] bg-white px-3 py-2 shadow-[3px_3px_0_#141414] focus-within:shadow-[5px_5px_0_#141414]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#141414" strokeWidth="2.4" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="M20 20l-4.6-4.6" /></svg>
            <input
              ref={input}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && shown[0]) window.open(shown[0].url, "_blank", "noopener,noreferrer"); if (e.key === "Escape") { if (q) { e.stopPropagation(); setQ(""); } } }}
              placeholder={`search ${items.length} projects: name, language, idea…`}
              className="w-full bg-transparent text-base outline-none placeholder:text-neutral-400"
              aria-label="search the archive"
            />
            <kbd className="hidden rounded border border-neutral-400 px-1.5 font-mono text-[10px] text-neutral-500 sm:block">/</kbd>
          </label>
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <button className={chip(!yr)} onClick={() => setYr(null)}>all years</button>
            {years.map((y) => <button key={y} className={chip(yr === y)} onClick={() => setYr(yr === y ? null : y)}>{y}</button>)}
            <span className="mx-1 h-4 w-0.5 bg-neutral-300" />
            {owners.map((o) => <button key={o} className={chip(owner === o)} onClick={() => setOwner(owner === o ? null : o)}>@{o}</button>)}
            <span className="mx-1 h-4 w-0.5 bg-neutral-300" />
            <button className={chip(sort === "new")} onClick={() => setSort("new")}>newest</button>
            <button className={chip(sort === "stars")} onClick={() => setSort("stars")}>★ stars</button>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {langs.map((l) => <button key={l} className={chip(lang === l)} onClick={() => setLang(lang === l ? null : l)}>{l}</button>)}
          </div>
        </header>

        <div className="flex items-baseline justify-between px-5 pt-3 md:px-7">
          <p className="font-mono text-[11px] text-neutral-500">showing {shown.length} of {items.length}{q && <> · press enter to open the first</>}</p>
          {(q || yr || lang || owner) && <button onClick={reset} className="font-mono text-[11px] underline decoration-dashed underline-offset-4">clear filters</button>}
        </div>

        <ul className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 pt-3 sm:grid-cols-2 md:p-7 md:pt-3">
          {shown.map((e, i) => (
            <li key={`${e.owner}/${e.name}`} className="folder relative" style={{ rotate: `${((i * 37) % 5 - 2) * 0.35}deg`, animationDelay: `${Math.min(i, 12) * 25}ms` }}>
              <span className="absolute -top-3 left-3 border-2 border-b-0 border-[#141414] bg-[#f5e6c8] px-2 font-mono text-[10px] leading-5">{year(e)} · {fmt(e.created).split(" ")[0]}</span>
              <a href={e.url} target="_blank" rel="noreferrer" className="group block h-full border-2 border-[#141414] bg-[#f5e6c8]/60 p-4 shadow-[3px_3px_0_#141414] transition hover:-translate-y-0.5 hover:bg-[#fff3b0] hover:shadow-[5px_5px_0_#141414]">
                <div className="flex items-start justify-between gap-2">
                  <h4 className="text-3xl leading-none" style={HAND}><Mark text={e.name} q={q} /></h4>
                  {e.stars > 0 && <span className="shrink-0 border-2 border-[#141414] bg-[#ffd84d] px-1.5 font-mono text-[11px]">★ {e.stars}</span>}
                </div>
                <p className="mt-2 text-[14px] leading-snug text-neutral-800">{e.description ? <Mark text={e.description} q={q} /> : <span className="italic text-neutral-500">No description, just code.</span>}</p>
                <div className="mt-3 flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                  <span className="border border-[#141414] bg-white px-1.5 py-0.5"><Mark text={e.language} q={q} /></span>
                  <span className="border border-[#141414] bg-white px-1.5 py-0.5">@{e.owner}</span>
                  <span className="ml-auto opacity-60 transition group-hover:translate-x-0.5 group-hover:opacity-100">open ↗</span>
                </div>
              </a>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="col-span-full py-10 text-center">
              <p className="text-4xl" style={HAND}>Nothing in the trunk matches “{q}”.</p>
              <button onClick={reset} className="mt-3 font-mono text-xs underline decoration-dashed underline-offset-4">clear search</button>
            </li>
          )}
        </ul>
      </div>
      <style>{`.folder { animation: folderin .35s cubic-bezier(.2,.9,.3,1) both; } @keyframes folderin { from { opacity: 0; transform: translateY(10px); } } @media (prefers-reduced-motion: reduce) { .folder { animation: none; } }`}</style>
    </div>
  );
}
