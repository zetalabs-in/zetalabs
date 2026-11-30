"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

const noopSub = () => () => {};

/** hours (0–24) on Kochi's clock */
function kochiHours(ts: number) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "numeric", minute: "numeric", hour12: false }).formatToParts(new Date(ts));
  const h = Number(p.find((x) => x.type === "hour")?.value ?? 12) % 24, m = Number(p.find((x) => x.type === "minute")?.value ?? 0);
  return h + m / 60;
}
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** darkness from Kochi's real sunrise/sunset: dawn fades in over the hour around sunrise, dusk over the hour after sunset */
function kochiDarkness(ts: number, rise: number, set: number) {
  const h = kochiHours(ts);
  return 1 - smooth(rise - 0.5, rise + 0.5, h) + smooth(set - 0.1, set + 0.9, h);
}
const hoursOf = (iso: string, fallback: number) => (iso && iso.length >= 16 ? Number(iso.slice(11, 13)) + Number(iso.slice(14, 16)) / 60 : fallback);
import * as THREE from "three";
import type { ChronicleEvent } from "@/lib/github-timeline";
import { dishes, frames, profile, skills, stats } from "@/content/portfolio";
import { World, FINALE, type RoomId } from "./world";
import { Sketch } from "./sketch";
import { ROOMS, type Hot } from "./house";
import { setHand } from "./ink";
import { Sfx, Music } from "./sound";
import ArchiveSheet from "./ArchiveSheet";
import { LogoMark } from "@/components/ui/logo";
import type { LiveData } from "@/app/api/live/route";

const SCROLL_VH = 1700;
const ORDER: { id: RoomId; name: string; short: string }[] = [
  { id: "yard", name: "Front yard", short: "Gate" },
  { id: "porch", name: "Sit-out", short: "Sit-out" },
  { id: "living", name: "Living room", short: "Living" },
  { id: "courtyard", name: "Nadumuttam", short: "Courtyard" },
  { id: "reading", name: "Reading room", short: "Reading" },
  { id: "projects", name: "Projects hall", short: "Projects" },
  { id: "kitchen", name: "Kitchen", short: "Kitchen" },
  { id: "dining", name: "Dining", short: "Dining" },
  { id: "plan", name: "Floor plan", short: "Plan" },
];
const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

type Modal =
  | { kind: "skill"; i: number }
  | { kind: "frame"; i: number }
  | { kind: "card"; i: number }
  | { kind: "archive" }
  | { kind: "news" }
  | null;

function Cutlery({ kind }: { kind: "fork" | "knife" | "spoon" }) {
  return (
    <svg viewBox="0 0 24 64" width="30" height="80" fill="#fff" stroke="#141414" strokeWidth="1.6" strokeLinejoin="round">
      {kind === "fork" && <path d="M4 1h2.6v15h2V1h2.8v15h2V1h2.6v15h2V1H20v17a6 6 0 0 1-4.2 5.7L15 24v38h-6V24l-.8-.3A6 6 0 0 1 4 18z" />}
      {kind === "knife" && <path d="M9 1c8 5 9 24 2 36H8V1zM8 37h5v25H8z" />}
      {kind === "spoon" && (<><ellipse cx="12" cy="14" rx="8.5" ry="13" /><rect x="10.2" y="27" width="3.6" height="35" rx="1.8" /></>)}
    </svg>
  );
}

/** little hand-drawn house that draws itself while textures are generated */
function LoaderArt() {
  return (
    <svg viewBox="0 0 240 170" className="h-40 w-56" fill="none" stroke="#141414" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <g className="draw">
        <path d="M20 150 H220" />
        <path d="M40 150 V90 H200 V150" />
        <path d="M24 94 L120 38 L216 94" />
        <path d="M70 66 L120 20 L170 66" />
        <path d="M105 150 V112 H135 V150" />
        <path d="M55 105 H85 V128 H55 Z M70 105 V128" />
        <path d="M155 105 H185 V128 H155 Z M170 105 V128" />
        <path d="M228 150 C226 110 224 80 214 52 M214 52 C200 44 192 48 186 56 M214 52 C224 40 234 42 238 48 M214 52 C210 38 200 32 192 34" />
      </g>
    </svg>
  );
}


const BOX = 'border-2 border-[#141414] bg-[#fffdf8] text-[#141414] shadow-[4px_4px_0_#141414]';
const HAND = { fontFamily: 'var(--hand)' };
function RoomCap({ id, children, className = '', tilt = -1 }: { id: RoomId; children: React.ReactNode; className?: string; tilt?: number }) {
  return (
    <section data-room={id} data-ui className={"fixed z-20 " + className} style={{ opacity: 0, visibility: "hidden" }}>
      <div className={BOX + " p-4 text-[14px] md:p-5 md:text-[15px]"} style={{ rotate: tilt + "deg" }}>{children}</div>
    </section>
  );
}
const Kicker = ({ children }: { children: React.ReactNode }) => <p className='font-mono text-[10px] uppercase tracking-[0.25em] text-[#c2502e]'>{children}</p>;
const H2 = ({ children }: { children: React.ReactNode }) => <h2 className='mt-1 text-4xl leading-none md:text-5xl' style={HAND}>{children}</h2>;
const Hint = ({ children }: { children: React.ReactNode }) => <p className='mt-3 font-mono text-[10px] uppercase tracking-widest text-neutral-500'>{children}</p>;

export default function Experience({ events, archive, hand }: { events: ChronicleEvent[]; archive: ChronicleEvent[]; hand: string }) {
  const mount = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const wipe = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const you = useRef<SVGGElement>(null);
  const world = useRef<World | null>(null);
  const jumpRef = useRef<{ to: number; t: number } | null>(null);

  const [room, setRoom] = useState<RoomId>("yard");
  const [card, setCard] = useState(0);
  const [hover, setHover] = useState<Hot | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [colour, setColour] = useState(false);
  const [mapOpen, setMapOpen] = useState(true);
  const [rain, setRain] = useState(false);
  const [bubble, setBubble] = useState<{ text: string; x: number; y: number; id: number } | null>(null);
  const [ranges, setRanges] = useState<Record<string, [number, number]>>({});
  const [dayMode, setDayMode] = useState<"auto" | "day" | "night">("auto");
  const [sun, setSun] = useState({ rise: 6.4, set: 18.1 }); // typical Kochi times until the live feed answers
  const [sound, setSound] = useState(false);
  const [music, setMusic] = useState(false);
  const [live, setLive] = useState<LiveData | null>(null);
  const liveRef = useRef<LiveData | null>(null);
  const rainTouched = useRef(false);
  // day/night follows Kochi's real clock; the button cycles auto → day → night
  const toggleNight = useCallback(() => setDayMode((m) => (m === "auto" ? "day" : m === "day" ? "night" : "auto")), []);
  const toggleRain = useCallback(() => { rainTouched.current = true; setRain((v) => !v); }, []);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const kochiDark = useMemo(() => kochiDarkness(now, sun.rise, sun.set), [now, sun]);
  const nightTarget = dayMode === "auto" ? kochiDark : dayMode === "night" ? 1 : 0;
  const night = nightTarget > 0.5;
  // live data: GitHub activity + Kochi weather, refreshed every 5 minutes while the tab is visible
  useEffect(() => {
    let last = 0;
    const pull = async () => {
      if (document.hidden) return;
      try {
        const r = await fetch("/api/live", { cache: "no-store" });
        if (!r.ok) return;
        const d = (await r.json()) as LiveData;
        last = Date.now();
        liveRef.current = d;
        setLive(d);
        world.current?.house.setLive(d);
        if (d.weather) {
          setSun({ rise: hoursOf(d.weather.sunrise, 6.4), set: hoursOf(d.weather.sunset, 18.1) });
          if (!rainTouched.current) setRain(d.weather.rain);
        }
      } catch { /* offline: keep what we have */ }
    };
    void pull();
    const t = setInterval(pull, 5 * 60 * 1000);
    const vis = () => { if (!document.hidden && Date.now() - last > 5 * 60 * 1000) void pull(); };
    document.addEventListener("visibilitychange", vis);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", vis); };
  }, []);
  const musicRef = useRef<Music | null>(null);
  useEffect(() => {
    if (!music) { musicRef.current?.stop(); return; }
    if (!musicRef.current) musicRef.current = new Music(sfx.current);
    musicRef.current.start();
  }, [music]);
  useEffect(() => () => musicRef.current?.stop(), []);
  const touch = useSyncExternalStore(noopSub, () => window.matchMedia("(pointer: coarse)").matches, () => false);
  const [looking, setLooking] = useState(false);
  const sfx = useRef(new Sfx());
  const nightRef = useRef(0);
  useEffect(() => { nightRef.current = nightTarget; }, [nightTarget]);
  useEffect(() => { sfx.current.chime(); world.current?.house.setSwitch(night); }, [night]);
  useEffect(() => { sfx.current.enable(sound); try { localStorage.setItem("home-sound", sound ? "1" : "0"); } catch { /* private mode */ } }, [sound]);

  const modalRef = useRef<Modal>(null);
  useEffect(() => { modalRef.current = modal; world.current?.house.setTrunk(modal?.kind === "archive"); }, [modal]);

  const n = events.length;
  const latest = useMemo(() => [...events].sort((a, b) => +new Date(b.pushed) - +new Date(a.pushed))[0], [events]);

  const jump = useCallback((p: number) => { jumpRef.current = { to: p, t: 0 }; }, []);
  const goRoom = useCallback((id: RoomId) => { const w = world.current; if (w) jump(id === "plan" ? 1 : w.roomStart(id) + 0.002); }, [jump]);
  const say = useCallback((text: string, x: number, y: number) => setBubble({ text, x, y, id: Math.random() }), []);

  useEffect(() => { if (!bubble) return; const t = setTimeout(() => setBubble(null), 1800); return () => clearTimeout(t); }, [bubble]);
  useEffect(() => { if (world.current) world.current.userColour = colour ? 1 : 0; }, [colour]);
  useEffect(() => { if (world.current) world.current.house.rain.visible = rain; sfx.current.setRain(rain); }, [rain]);
  useEffect(() => { document.body.classList.remove("crt-overlay"); return () => document.body.classList.add("crt-overlay"); }, []);

  // keyboard: ← → / j k rooms, c colour, m map, esc close
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tg = e.target as HTMLElement;
      if (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA") return;
      if (e.key === "Escape") return setModal(null);
      if (modalRef.current) return;
      const i = ORDER.findIndex((o) => o.id === room);
      if (e.key === "ArrowRight" || e.key === "k") goRoom(ORDER[Math.min(ORDER.length - 1, i + 1)].id);
      else if (e.key === "ArrowLeft" || e.key === "j") goRoom(ORDER[Math.max(0, i - 1)].id);
      else if (e.key === "c") setColour((c) => !c);
      else if (e.key === "m") setMapOpen((m) => !m);
      else if (e.key === "n") toggleNight();
      else if (e.key === "o") setSound((v) => !v);
      else if (e.key === "p") setMusic((v) => !v);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [room, goRoom, toggleNight]);

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let sketch: Sketch | null = null;
    const cleanups: (() => void)[] = [];
    let cancelled = false;

    (async () => {
      setHand(hand);
      try { await Promise.all([document.fonts.load(`700 40px ${hand}`), document.fonts.load(`600 26px ${hand}`)]); } catch { /* fall back */ }
      await new Promise((r) => setTimeout(r, 30));
      if (cancelled) return;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
      } catch { setFailed(true); return; }
      const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
      const dpr = Math.min(window.devicePixelRatio, mobile ? 1.25 : 1.6);
      renderer.setPixelRatio(dpr);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.shadowMap.autoUpdate = false;
      el.appendChild(renderer.domElement);
      const w = new World(events, archive);
      world.current = w;
      w.userColour = 0;
      if (process.env.NODE_ENV !== "production") (window as unknown as { __home: World }).__home = w;
      setRanges({ ...w.ranges });
      if (liveRef.current) w.house.setLive(liveRef.current);
      sketch = new Sketch(renderer, el.clientWidth * dpr, el.clientHeight * dpr, mobile ? 0 : 4);
      if (mobile) w.sun.shadow.mapSize.set(1024, 1024);
      if (window.innerWidth < 768) setMapOpen(false);

      const size = () => {
        renderer!.setSize(el.clientWidth, el.clientHeight);
        sketch!.setSize(el.clientWidth * dpr, el.clientHeight * dpr);
        w.resize(el.clientWidth, el.clientHeight);
      };
      size();
      window.addEventListener("resize", size);
      cleanups.push(() => window.removeEventListener("resize", size));

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const ptr = { x: 0, y: 0 }, sm = { x: 0, y: 0 };
      const ndc = new THREE.Vector2(9, 9);
      let cx = -200, cy = -200;
      const onMove = (e: PointerEvent) => {
        cx = e.clientX; cy = e.clientY;
        if (e.pointerType !== "touch") { ptr.x = (cx / innerWidth) * 2 - 1; ptr.y = -(cy / innerHeight) * 2 + 1; }
        const overUi = (e.target as HTMLElement).closest?.("[data-ui]");
        ndc.set(overUi || e.pointerType === "touch" ? 9 : (cx / innerWidth) * 2 - 1, overUi || e.pointerType === "touch" ? 9 : -(cy / innerHeight) * 2 + 1);
      };
      const onLeave = () => ndc.set(9, 9);
      const onClick = (e: MouseEvent) => {
        if ((e.target as HTMLElement).closest("[data-ui]") || modalRef.current) return;
        const tap = new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
        cx = e.clientX; cy = e.clientY;
        const h = w.pick(tap);
        if (!h) return;
        const H = w.house;
        const S = sfx.current;
        switch (h.kind) {
          case "book": S.page(); setModal({ kind: "skill", i: h.id as number }); break;
          case "frame": S.page(); setModal({ kind: "frame", i: h.id as number }); break;
          case "card": S.page(); setModal({ kind: "card", i: h.id as number }); break;
          case "archive": S.whoosh(); setModal({ kind: "archive" }); break;
          case "palm": S.whoosh(); H.dropCoconut(h.id as number); setTimeout(() => S.thud(), 650); say("thunk! a coconut 🥥", cx, cy); break;
          case "radio": S.tune(); setMusic((m) => !m); say(musicRef.current?.playing ? "radio off" : "now playing: veranda lo-fi · raga Mohanam", cx, cy); break;
          case "switch": S.flick(); setDayMode(nightRef.current > 0.5 ? "day" : "night"); break;
          case "bell": S.dingDong(); H.wakeCat(); say("ding dong! Kuttu is up", cx, cy); break;
          case "guitar": S.strum(); H.strum(); say("♪ a little Mohanam riff", cx, cy); break;
          case "calendar": S.rip(); H.tearCalendar(); say("too far ahead, back to today", cx, cy); break;
          case "news": S.page(); setModal({ kind: "news" }); break;
          case "kettle": S.pour(); H.brewChai(); say("chai is ready ☕ strong, extra sugar", cx, cy); break;
          case "mailbox": S.pop(); say(liveRef.current ? liveRef.current.stars + " GitHub stars in the mailbox ★" : "checking the post…", cx, cy); break;
          case "menu": { const i = events.findIndex((x) => x.name === h.id); if (i >= 0) setModal({ kind: "card", i }); break; }
          case "lamp": S.chime(); say(H.toggleLamp() ? "ശുഭം. lamp lit ✦" : "lamp out", cx, cy); break;
          case "cat": S.meow(); H.wakeCat(); say("meow~ (Kuttu says hi)", cx, cy); break;
          case "swing": S.whoosh(); H.pushSwing(); say("wheee", cx, cy); break;
          case "fan": { S.tap(); const s = H.fanToggle(); say(s === 0 ? "fan off" : `fan speed ${Math.round(s / 2.5)}`, cx, cy); break; }
          case "tv": S.tap(); H.tvNext(); say("click. new channel", cx, cy); break;
          case "pond": S.plop(); H.feedFish(); say("the fish are excited", cx, cy); break;
          case "cycle": S.bell(); say("tring tring!", cx, cy); break;
          case "well": S.plop(); say("plop! wish granted ✨", cx, cy); break;
          case "clock": say(new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) + " here", cx, cy); break;
          case "magnet": S.pop(); say(String(h.id), cx, cy); break;
          case "room": goRoom(h.id as RoomId); break;
          case "dish": {
            const d = dishes.find((x) => x.id === h.id)!;
            const dd = H.dishes.find((x) => x.id === d.id)!;
            dd.target = 1;
            S.pop();
            cursor.current?.classList.add("stab");
            setTimeout(() => cursor.current?.classList.remove("stab"), 450);
            say(`serving ${d.label}…`, cx, cy);
            setTimeout(() => { if (d.href.startsWith("mailto:")) window.location.href = d.href; else window.open(d.href, "_blank", "noopener,noreferrer"); }, 900);
            setTimeout(() => (dd.target = 0), 3500);
            break;
          }
        }
      };
      // touch: press & hold, then drag to look around (page scroll stays normal otherwise)
      let hold: number | null = null, holding = false, sx = 0, sy = 0;
      const onTS = (e: TouchEvent) => {
        if ((e.target as HTMLElement).closest("[data-ui]")) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY;
        hold = window.setTimeout(() => { holding = true; setLooking(true); w.lookRange = 2.2; navigator.vibrate?.(8); }, 260);
      };
      const onTM = (e: TouchEvent) => {
        const tx = e.touches[0].clientX, ty = e.touches[0].clientY;
        if (!holding) { if (hold && Math.hypot(tx - sx, ty - sy) > 10) { clearTimeout(hold); hold = null; } return; }
        e.preventDefault();
        ptr.x = Math.max(-1, Math.min(1, -(tx - sx) / (innerWidth * 0.5)));
        ptr.y = Math.max(-1, Math.min(1, (ty - sy) / (innerHeight * 0.5)));
      };
      const onTE = () => { if (hold) clearTimeout(hold); hold = null; if (holding) { holding = false; setLooking(false); w.lookRange = 1; ptr.x = 0; ptr.y = 0; } };
      window.addEventListener("touchstart", onTS, { passive: true });
      window.addEventListener("touchmove", onTM, { passive: false });
      window.addEventListener("touchend", onTE);
      cleanups.push(() => { window.removeEventListener("touchstart", onTS); window.removeEventListener("touchmove", onTM); window.removeEventListener("touchend", onTE); });
      // keyboard walking: W/S along the path, A/D to look, Shift to run
      const held = new Set<string>();
      const kd = (e: KeyboardEvent) => {
        const tg = e.target as HTMLElement;
        if (tg.tagName === "INPUT" || tg.tagName === "TEXTAREA" || e.metaKey || e.ctrlKey || e.altKey) return;
        const k = e.key.toLowerCase();
        if (["w", "a", "s", "d", "shift"].includes(k)) held.add(k);
      };
      const ku = (e: KeyboardEvent) => held.delete(e.key.toLowerCase());
      const kb = () => held.clear();
      window.addEventListener("keydown", kd);
      window.addEventListener("keyup", ku);
      window.addEventListener("blur", kb);
      cleanups.push(() => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); window.removeEventListener("blur", kb); });
      let keyLook = 0;
      window.addEventListener("pointermove", onMove);
      document.addEventListener("pointerleave", onLeave);
      window.addEventListener("click", onClick);
      cleanups.push(() => { window.removeEventListener("pointermove", onMove); document.removeEventListener("pointerleave", onLeave); window.removeEventListener("click", onClick); });

      
      const clock = new THREE.Clock();
      let pS = 0;
      let last = { room: "" as string, card: -1 };
      let lastHover: Hot | null = null;
      let shadowsDone = false;
      let first = true;
      let nightV = 0;

      const tick = () => {
        raf = requestAnimationFrame(tick);
        const rawDt = clock.getDelta();
        const dt = Math.min(rawDt, 0.05);
        const t = clock.elapsedTime;
        const max = document.documentElement.scrollHeight - innerHeight;
        const target = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
        pS += (target - pS) * (1 - Math.exp(-dt * (reduced ? 20 : 4.2)));
        if (Math.abs(target - pS) < 0.00003) pS = target;

        let white = 0;
        const j = jumpRef.current;
        if (j) {
          j.t = Math.min(2, j.t + dt * 2.6);
          const k = j.t <= 1 ? j.t : 2 - j.t;
          white = k * k * (3 - 2 * k);
          if (j.t >= 1 && j.to >= 0) { window.scrollTo({ top: j.to * max, behavior: "instant" as ScrollBehavior }); pS = j.to; j.to = -1; }
          if (j.t >= 2) jumpRef.current = null;
        }

        sm.x += (ptr.x - sm.x) * 0.05;
        sm.y += (ptr.y - sm.y) * 0.05;
        const walk = (held.has("w") ? 1 : 0) - (held.has("s") ? 1 : 0);
        if (walk && !modalRef.current && !jumpRef.current) window.scrollBy({ top: walk * innerHeight * (held.has("shift") ? 2.8 : 1.1) * Math.min(rawDt, 0.25), behavior: "instant" as ScrollBehavior });
        const turn = (held.has("d") ? 1 : 0) - (held.has("a") ? 1 : 0);
        keyLook += (turn * 2.4 - keyLook) * Math.min(1, dt * 2.6);
        if (musicRef.current) musicRef.current.night = nightV;
        nightV += (nightRef.current - nightV) * Math.min(1, dt * 1.5);
        w.night = nightV;
        const f = w.update(pS, dt, t, { x: sm.x + keyLook, y: sm.y }, reduced);

        const h = jumpRef.current ? null : w.pick(ndc);
        w.hover = h;
        if (h !== lastHover) { lastHover = h; setHover(h); }
        if (f.room === "dining") for (const d of w.house.dishes) if (d.target < 1) d.target = h?.kind === "dish" && h.id === d.id ? 0.35 : 0;

        const dining = f.room === "dining";
        el.style.cursor = dining && h?.kind === "dish" ? "none" : h ? "pointer" : "default";
        if (cursor.current) { cursor.current.style.opacity = dining && h?.kind === "dish" ? "1" : "0"; cursor.current.style.transform = `translate(${cx}px,${cy}px)`; }
        if (tip.current) { tip.current.style.transform = `translate(${cx + 18}px,${cy + 18}px)`; tip.current.style.opacity = h ? "1" : "0"; }
        if (wipe.current) wipe.current.style.opacity = String(white);
        if (bar.current) bar.current.style.transform = `scaleX(${pS})`;
        if (you.current) you.current.setAttribute("transform", `translate(${f.x} ${-f.z}) rotate(${(Math.atan2(-Math.cos(f.yaw), Math.sin(f.yaw)) * 180) / Math.PI})`);

        for (const s of Array.from(root.current?.querySelectorAll<HTMLElement>("[data-room]") ?? [])) {
          const r = w.ranges[s.dataset.room!];
          if (!r) continue;
          const e = 0.008;
          const k = Math.min(1, Math.max(0, Math.min(r[0] <= 0 ? 1 : (pS - r[0]) / e, (r[1] - pS) / e)));
          s.style.opacity = String(k);
          s.style.visibility = k < 0.01 ? "hidden" : "visible";
          s.style.transform = `translateY(${(1 - k) * 14}px)`;
          s.style.pointerEvents = "none"; // captions never block the scene…
          s.dataset.live = k > 0.6 ? "1" : "0"; // …but their buttons/links stay clickable
        }

        if (f.room !== last.room || f.card !== last.card) { last = { room: f.room, card: f.card }; setRoom(f.room); setCard(f.card); }
        // shadows only matter once colour shows
        if (f.mix > 0.01) { renderer!.shadowMap.needsUpdate = !shadowsDone; shadowsDone = true; }
        sketch!.render(w.scene, w.camera, f.mix, nightV, 1, w.house.fx);
        if (first) { first = false; setTimeout(() => setReady(true), 250); }
      };
      tick();
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      cleanups.forEach((c) => c());
      sketch?.dispose();
      if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
    };
  }, [events, archive, hand, goRoom, say, toggleNight]);

  const ev = events[Math.min(card, n - 1)];
  const dishHover = hover?.kind === "dish" ? dishes.find((d) => d.id === hover.id) : undefined;
  const box = "border-2 border-[#141414] bg-[#fffdf8] text-[#141414] shadow-[4px_4px_0_#141414]";
  const btnBase = "whitespace-nowrap border-2 border-[#141414] shadow-[4px_4px_0_#141414] px-3 py-1.5 text-xs font-semibold md:px-4 md:py-2 md:text-sm transition hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#141414] active:translate-y-0 active:shadow-[2px_2px_0_#141414]";
  const btn = `${btnBase} bg-[#fffdf8] text-[#141414]`;
  const btnDark = `${btnBase} bg-[#141414] text-white`;
  const hand2 = HAND;

  return (
    <div ref={root} className={`transition-colors duration-700 ${night ? "text-[#eef1fb]" : "text-[#141414]"}`} style={{ height: `${SCROLL_VH}vh`, ["--hand" as string]: hand }}>
      <div ref={mount} className="fixed inset-0 z-0 bg-white" />
      <div ref={wipe} className="pointer-events-none fixed inset-0 z-30 bg-[#fbf9f5]" style={{ opacity: 0 }} />

      {/* loader */}
      <div className={`fixed inset-0 z-[60] grid place-items-center bg-[#fbf9f5] transition-[clip-path,opacity] duration-[1100ms] ease-[cubic-bezier(.7,0,.2,1)] ${ready ? "pointer-events-none" : ""}`} style={{ clipPath: ready ? "circle(0% at 50% 50%)" : "circle(150% at 50% 50%)" }}>
        <div className="text-center">
          <LoaderArt />
          <p className="mt-2 text-4xl" style={hand2}>{failed ? "Your browser can't draw this house (no WebGL)." : "sketching the house…"}</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.3em] text-neutral-500">{profile.name} · {profile.location}</p>
        </div>
      </div>

      {/* cutlery cursor + tooltip + bubbles */}
      <div ref={cursor} className="pointer-events-none fixed left-0 top-0 z-50 opacity-0 transition-opacity">
        <div className="cutlery" style={{ transform: `translate(-12px,-4px) rotate(${dishHover?.tool === "knife" ? -25 : -38}deg)`, transformOrigin: "50% 6%" }}><Cutlery kind={dishHover?.tool ?? "spoon"} /></div>
      </div>
      <div ref={tip} className="pointer-events-none fixed left-0 top-0 z-50 opacity-0 transition-opacity duration-150">
        {hover && <div className={`${box} whitespace-nowrap px-3 py-1 text-xl leading-none shadow-[3px_3px_0_#141414]`} style={hand2}>{hover.hint}</div>}
      </div>
      {looking && <div className={`${box} pointer-events-none fixed left-1/2 top-20 z-50 -translate-x-1/2 px-3 py-1 text-xl`} style={hand2}>looking around…</div>}
      {bubble && (
        <div key={bubble.id} className="bubble pointer-events-none fixed z-50" style={{ left: bubble.x, top: bubble.y - 70 }}>
          <div className={`${box} rounded-2xl px-4 py-2 text-2xl leading-none`} style={hand2}>{bubble.text}</div>
        </div>
      )}

      {/* top bar */}
      <header data-ui className="fixed inset-x-0 top-0 z-40 flex items-start justify-between p-4 md:p-6">
        <button onClick={() => goRoom("yard")} className="group text-left">
          <span className="flex items-center gap-2">
            <LogoMark className="h-8 w-8 shrink-0 transition-transform group-hover:-rotate-6 md:h-9 md:w-9" />
            <span className="block whitespace-nowrap text-2xl leading-none md:text-3xl" style={hand2}>{profile.name.toLowerCase()}&apos;s home</span>
          </span>
          <span key={room} className="roomname mt-1 inline-block font-mono text-[10px] uppercase tracking-[0.25em] opacity-70">
            <span className="hidden sm:inline">you are in · </span>{ORDER.find((o) => o.id === room)?.name}
          </span>
          {live?.weather && (
            <span className="mt-1.5 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.15em] opacity-80" title={"live from Kochi · updated " + new Date(live.updated).toLocaleTimeString()}>
              <span className="relative inline-flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#2e9b57] opacity-60" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#2e9b57]" /></span>
              Kochi · {live.weather.temp}°C · {live.weather.label} · {new Date(now).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })}
            </span>
          )}
        </button>
        <div className="flex items-center gap-2 md:gap-3">
          <button onClick={() => setColour((c) => !c)} className={`${btn} hidden items-center gap-2 sm:flex`} aria-pressed={colour} title="toggle ink / colour (c)">
            <span className={`inline-block h-3 w-3 rounded-full border-2 border-[#141414] ${colour ? "bg-[#c2502e]" : "bg-white"}`} />
            {colour ? "colour" : "ink"}
          </button>
          <button onClick={toggleNight} className={btn} title={dayMode === "auto" ? "following Kochi's clock: click for day, again for night (n)" : "click to cycle (n)"}>
            {dayMode === "auto" ? (night ? "☾ auto" : kochiDark > 0.05 ? "◐ auto" : "☀ auto") : dayMode === "day" ? "☀ day" : "☾ night"}
          </button>
          <button onClick={() => setMusic((v) => !v)} className={`${btn} flex items-center gap-1.5`} aria-pressed={music} title="music (p)">
            <span className={`inline-flex h-3 items-end gap-[2px] ${music ? "eq" : ""}`} aria-hidden>{[0, 1, 2].map((i) => <span key={i} className="w-[3px] bg-current" style={{ height: music ? undefined : 4, animationDelay: `${i * 0.15}s` }} />)}</span>
            {music ? "music" : "music"}
          </button>
          <button onClick={() => setSound((v) => !v)} className={`${btn} hidden sm:block`} aria-pressed={sound} title="sound effects (o)">{sound ? "fx on" : "fx off"}</button>
          <button onClick={() => setMapOpen((m) => !m)} className={btn} title="floor plan (m)">{mapOpen ? "hide map" : "map"}</button>
        </div>
      </header>

      {/* room rail */}
      <nav data-ui className={`${box} fixed left-4 top-1/2 z-40 hidden -translate-y-1/2 py-3 pl-6 pr-4 transition-opacity lg:block ${room === "plan" ? "pointer-events-none opacity-0" : ""}`} aria-label="rooms">
        <ol className="relative space-y-2.5 border-l-2 border-[#141414] pl-4">
          {ORDER.map((o) => (
            <li key={o.id}>
              <button onClick={() => goRoom(o.id)} className={`group relative -ml-[25px] flex items-center gap-3 text-left ${room === o.id ? "" : "opacity-60 hover:opacity-100"}`}>
                <span className={`h-3.5 w-3.5 rounded-full border-2 border-[#141414] transition ${room === o.id ? "scale-125 bg-[#ffd84d]" : "bg-white"}`} />
                <span className={`text-xl leading-none transition ${room === o.id ? "translate-x-1" : ""}`} style={hand2}>{o.short}</span>
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* minimap */}
      {mapOpen && (
        <aside data-ui className={`${box} fixed bottom-6 right-4 z-40 w-[220px] p-3 md:right-6 md:w-[260px]`} style={{ rotate: "0.6deg" }}>
          <div className="mb-1 flex items-baseline justify-between">
            <span className="text-2xl leading-none" style={hand2}>floor plan</span>
            <span className="font-mono text-[9px] uppercase tracking-widest text-neutral-500">{touch ? "tap a room" : "W walk · A/D look"}</span>
          </div>
          <svg viewBox="-12.6 -10.4 25.2 21" className="w-full" style={{ overflow: "visible" }}>
            <rect x="-12" y="-6" width="24" height="16" fill="#fff" stroke="#141414" strokeWidth="0.25" />
            {ROOMS.filter((r) => r.id !== "yard").map((r) => {
              const [x0, z0, w, d] = r.rect;
              const on = room === r.id;
              return (
                <g key={r.id} className="cursor-pointer" onClick={() => goRoom(r.id as RoomId)}>
                  <rect x={x0} y={-(z0 + d)} width={w} height={d} fill={on ? "#ffd84d" : "#fff"} stroke="#141414" strokeWidth="0.14" className="transition-colors hover:fill-[#fff3b0]" />
                  <text x={x0 + w / 2} y={-(z0 + d / 2) + 0.4} textAnchor="middle" fontSize="1.15" style={hand2}>{r.name}</text>
                </g>
              );
            })}
            <rect x="-3" y="0" width="6" height="5" fill="none" stroke="#141414" strokeWidth="0.1" strokeDasharray="0.4 0.3" />
            <g ref={you}>
              <path d="M0 0 L3.2 -1.5 L3.2 1.5 Z" fill="#c2502e" opacity="0.28" />
              <circle r="0.55" fill="#c2502e" stroke="#141414" strokeWidth="0.15" />
            </g>
          </svg>
        </aside>
      )}

      {/* progress */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 h-1.5 bg-transparent">
        <div ref={bar} className="h-full origin-left bg-[#141414]" style={{ transform: "scaleX(0)" }} />
      </div>

      {/* ───────── room captions ───────── */}
      <section data-room="yard" className="pointer-events-none fixed inset-x-0 top-24 z-20 flex flex-col items-center px-6 text-center">
        <p className="font-mono text-[11px] uppercase tracking-[0.35em] text-[#c2502e]">{profile.role}</p>
        <p className="mt-1 text-[clamp(3.2rem,8.5vw,7.5rem)] leading-[0.9]" style={hand2}>Welcome to my home!</p>
        <p className="mt-2 max-w-lg text-[15px] leading-relaxed">I&apos;m <b>Deo Saju</b> ({profile.name}), a developer from {profile.location}. Walk through this hand-drawn house: every room is part of my work, and almost everything in it does something.</p>
        <p className="mt-5 inline-flex items-center gap-3 border-2 border-[#141414] bg-[#fffdf8] px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.3em] shadow-[3px_3px_0_#141414]">{touch ? <>swipe up to walk in · hold &amp; drag to look</> : <><span className="mouse" /> scroll or hold W to walk in</>}</p>
      </section>

      <RoomCap id="porch" className="bottom-4 left-3 right-3 md:right-auto md:bottom-10 max-w-md md:left-48" tilt={-1.2}>
        <Kicker>01 · the sit-out</Kicker>
        <H2>Come in, sit for a bit.</H2>
        <p className="mt-3 text-[15px] leading-relaxed">{profile.about}</p>
        <Hint>try it: push the swing · light the lamp · pet the cat</Hint>
      </RoomCap>

      <RoomCap id="living" className="bottom-4 left-3 right-3 md:right-auto md:bottom-10 max-w-sm md:left-48" tilt={0.8}>
        <Kicker>02 · living room</Kicker>
        <H2>The bookshelf is my skill tree.</H2>
        <p className="mt-3 text-[15px]">{skills.length} books, one per skill. Hover a spine to pull it out, then click to read it. The TV has my numbers.</p>
        <Hint>hover · click · the fan and clock work too</Hint>
      </RoomCap>

      <RoomCap id="courtyard" className="bottom-4 left-3 right-3 md:right-auto md:bottom-10 max-w-md md:left-48" tilt={-0.6}>
        <Kicker>03 · nadumuttam</Kicker>
        <H2>The open-sky courtyard.</H2>
        <div className="mt-4 grid grid-cols-3 gap-3">
          {stats.map((s) => (<div key={s.k} className="border-2 border-[#141414] bg-white p-2 text-center"><div className="text-3xl leading-none" style={hand2}>{s.k}</div><div className="mt-1 font-mono text-[9px] uppercase leading-tight text-neutral-600">{s.v}</div></div>))}
        </div>
        <button onClick={toggleRain} className={`${btn} mt-4`}>{rain ? "☀ stop the monsoon" : "☂ bring the monsoon"}</button>
        <Hint>feed the fish in the pond</Hint>
      </RoomCap>

      <RoomCap id="reading" className="bottom-4 left-3 right-3 md:right-auto md:bottom-10 max-w-sm md:left-48" tilt={1}>
        <Kicker>04 · reading room</Kicker>
        <H2>The walls tell the story.</H2>
        <p className="mt-3 text-[15px]">Six frames: who I am, where I&apos;m from, what I break and what I build. Click any frame to look closer.</p>
      </RoomCap>

      <section data-room="projects" data-ui className="fixed inset-x-0 bottom-6 z-20 px-4 md:pl-48 md:pr-[300px]" style={{ opacity: 0, visibility: "hidden" }}>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 md:flex-row md:items-end">
          {ev && (
            <div key={ev.name} className={`${box} cardin w-full p-5 md:max-w-md`} style={{ rotate: "-0.8deg" }}>
              <Kicker>05 · projects · {String(card + 1).padStart(2, "0")}/{String(n).padStart(2, "0")} · {fmt(ev.created)}</Kicker>
              <h3 className="mt-1 text-5xl leading-none" style={hand2}>{ev.name}</h3>
              <p className="mt-2 text-[15px]">{ev.description}</p>
              <div className="mt-3 flex flex-wrap gap-2 font-mono text-[11px]">
                <span className="border-2 border-[#141414] bg-[#ffd84d] px-2 py-0.5">{ev.language}</span>
                <span className="border-2 border-[#141414] px-2 py-0.5">@{ev.owner}</span>
                <span className="border-2 border-[#141414] px-2 py-0.5">last push {fmt(ev.pushed)}</span>
              </div>
              <div className="mt-4 flex gap-2">
                <button onClick={() => setModal({ kind: "card", i: card })} className={btn}>details</button>
                <a href={ev.url} target="_blank" rel="noreferrer" className={btnDark}>GitHub ↗</a>
                <button onClick={() => setModal({ kind: "archive" })} className={btn}>archive ({archive.length})</button>
              </div>
            </div>
          )}
          <div className={`${box} hidden flex-1 p-3 md:block`}>
            <div className="mb-1 flex items-baseline justify-between"><span className="text-2xl leading-none" style={hand2}>timeline</span><span className="font-mono text-[9px] uppercase tracking-widest text-neutral-500">2026 · live from GitHub · older ones are in the trunk</span></div>
            <div className="relative flex items-center justify-between gap-1 overflow-x-auto pt-2">
              <div className="absolute inset-x-2 top-[19px] h-0.5 bg-[#141414]" />
              {events.map((e, i) => (
                <button key={e.name} onClick={() => world.current && jump(world.current.cardP[i] ?? 0)} className="group relative flex min-w-[46px] flex-col items-center" title={e.name}>
                  <span className={`h-4 w-4 rotate-45 border-2 border-[#141414] transition ${i === card ? "scale-125 bg-[#c2502e]" : "bg-white group-hover:bg-[#ffd84d]"}`} />
                  <span className="mt-1.5 text-lg leading-none" style={hand2}>{e.name.length > 9 ? e.name.slice(0, 8) + "…" : e.name}</span>
                  <span className="font-mono text-[9px] text-neutral-500">{new Date(e.created).getUTCFullYear()}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <RoomCap id="kitchen" className="bottom-4 left-3 right-3 md:right-auto md:bottom-10 max-w-sm md:left-48" tilt={-1}>
        <Kicker>06 · kitchen</Kicker>
        <H2>Now cooking…</H2>
        {latest && <p className="mt-3 text-[15px]"><b>{latest.name}</b>, last stirred {fmt(latest.pushed)}. {latest.commits[0] ? <>Latest: <i>“{latest.commits[0].msg}”</i></> : latest.description}</p>}
        <Hint>the fridge magnets are my stack · click the menu board</Hint>
      </RoomCap>

      <RoomCap id="dining" className="bottom-4 left-3 right-3 md:right-auto md:bottom-10 max-w-sm md:left-48" tilt={0.6}>
        <Kicker>07 · dining · contact</Kicker>
        <H2>Stay for dinner?</H2>
        <p className="mt-2 text-[15px]">Each covered dish is a way to reach me. Hover one to pick up the cutlery, then click to lift the lid.</p>
        <ul className="mt-3 divide-y-2 divide-dashed divide-neutral-300">
          {dishes.map((d) => (
            <li key={d.id}>
              <a href={d.href} target={d.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer" className={`flex items-baseline justify-between gap-3 py-1.5 transition hover:translate-x-1 ${hover?.id === d.id ? "translate-x-1" : ""}`}>
                <span className="text-2xl leading-none" style={hand2}>{d.label}</span>
                <span className="truncate font-mono text-[11px] text-neutral-600">{d.handle}</span>
              </a>
            </li>
          ))}
        </ul>
      </RoomCap>

      <section data-room="plan" data-ui className="fixed left-4 top-24 z-20 max-w-xs md:left-6" style={{ opacity: 0, visibility: "hidden" }}>
        <div className={`${box} p-5`} style={{ rotate: "-1deg" }}>
          <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#c2502e]">the whole house</p>
          <h2 className="mt-1 text-5xl leading-[0.9]" style={hand2}>Thanks for visiting!</h2>
          <p className="mt-2 text-[14px]">That&apos;s my home, drawn in plan. Click any room label to walk back in.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => goRoom("dining")} className={btnDark}>say hello</button>
            <button onClick={() => goRoom("projects")} className={btn}>projects</button>
            <button onClick={() => goRoom("yard")} className={btn}>walk in again</button>
          </div>
        </div>
      </section>

      {/* modals */}
      {modal?.kind === "archive" && <ArchiveSheet items={archive} onClose={() => setModal(null)} />}
      {modal?.kind === "news" && (
        <div data-ui className="fixed inset-0 z-[55] grid place-items-center bg-[#141414]/30 p-4 backdrop-blur-[2px]" onClick={() => setModal(null)}>
          <div className={box + " sheet relative max-h-[86vh] w-full max-w-xl overflow-y-auto p-7"} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="The Daily Commit">
            <span className="tape -left-4 -top-3 -rotate-12" /><span className="tape -right-4 -top-3 rotate-12" />
            <p className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#c2502e]">live · refreshes every few minutes</p>
            <h3 className="mt-1 border-b-4 border-double border-[#141414] pb-2 text-6xl leading-none" style={hand2}>The Daily Commit</h3>
            {!live && <p className="mt-4 text-2xl" style={hand2}>the paper boy is on his way…</p>}
            {live && (<>
              <p className="mt-4 text-2xl" style={hand2}>latest commits</p>
              <ul className="mt-1 divide-y-2 divide-dashed divide-neutral-300">
                {live.commits.slice(0, 6).map((c, i) => (
                  <li key={i}><a href={c.url} target="_blank" rel="noreferrer" className="flex items-baseline gap-3 py-2 hover:bg-[#fff3b0]">
                    <span className="w-24 shrink-0 font-mono text-[10px] text-neutral-500">{fmt(c.at)}</span>
                    <span className="flex-1 text-[14px]">{c.msg}</span>
                    <span className="shrink-0 border border-[#141414] px-1.5 font-mono text-[10px]">{c.repo}</span>
                  </a></li>
                ))}
              </ul>
              <p className="mt-5 text-2xl" style={hand2}>around the house lately</p>
              <ul className="mt-1 space-y-1 font-mono text-[12px]">
                {live.feed.map((f, i) => <li key={i} className="flex gap-3"><span className="w-24 shrink-0 text-neutral-500">{fmt(f.at)}</span><span>{f.text}</span></li>)}
              </ul>
              <div className="mt-5 flex flex-wrap gap-2 font-mono text-[11px]">
                <span className="border-2 border-[#141414] bg-[#ffd84d] px-2 py-0.5">★ {live.stars} stars</span>
                <span className="border-2 border-[#141414] px-2 py-0.5">{live.repos} repos</span>
                {live.weather && <span className="border-2 border-[#141414] px-2 py-0.5">Kochi {live.weather.temp}°C, {live.weather.label}</span>}
                <span className="px-2 py-0.5 text-neutral-500">updated {new Date(live.updated).toLocaleTimeString()}</span>
              </div>
            </>)}
            <button onClick={() => setModal(null)} className="absolute right-4 top-3 text-3xl leading-none" style={hand2} aria-label="close">×</button>
          </div>
        </div>
      )}
      {modal && modal.kind !== "archive" && modal.kind !== "news" && (
        <div data-ui className="fixed inset-0 z-[55] grid place-items-center bg-[#141414]/30 p-6 backdrop-blur-[2px]" onClick={() => setModal(null)}>
          <div className={`${box} sheet relative w-full max-w-lg p-8`} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
            <span className="tape -left-4 -top-3 -rotate-12" /><span className="tape -right-4 -top-3 rotate-12" />
            {modal.kind === "skill" && (<>
              <Kicker>from the bookshelf · {modal.i + 1}/{skills.length}</Kicker>
              <h3 className="mt-1 text-6xl leading-none" style={hand2}>{skills[modal.i].name}</h3>
              <p className="mt-4 text-[16px] leading-relaxed">{skills[modal.i].blurb}</p>
              <div className="mt-6 flex gap-2">
                <button className={btn} onClick={() => setModal({ kind: "skill", i: (modal.i + skills.length - 1) % skills.length })}>← prev book</button>
                <button className={btn} onClick={() => setModal({ kind: "skill", i: (modal.i + 1) % skills.length })}>next book →</button>
              </div>
            </>)}
            {modal.kind === "frame" && (<>
              <Kicker>on the wall · {modal.i + 1}/{frames.length}</Kicker>
              <h3 className="mt-1 text-6xl leading-none" style={hand2}>{frames[modal.i].title}</h3>
              <p className="mt-4 text-[16px] leading-relaxed">{frames[modal.i].text}</p>
              <div className="mt-6 flex gap-2">
                <button className={btn} onClick={() => setModal({ kind: "frame", i: (modal.i + frames.length - 1) % frames.length })}>← prev</button>
                <button className={btn} onClick={() => setModal({ kind: "frame", i: (modal.i + 1) % frames.length })}>next →</button>
              </div>
            </>)}
            {modal.kind === "card" && events[modal.i] && (() => { const e = events[modal.i]; return (<>
              <Kicker>project {modal.i + 1}/{n} · started {fmt(e.created)}</Kicker>
              <h3 className="mt-1 text-6xl leading-none" style={hand2}>{e.name}</h3>
              <p className="mt-3 text-[16px] leading-relaxed">{e.description}</p>
              <div className="mt-3 flex flex-wrap gap-2 font-mono text-[11px]">
                <span className="border-2 border-[#141414] bg-[#ffd84d] px-2 py-0.5">{e.language}</span>
                <span className="border-2 border-[#141414] px-2 py-0.5">@{e.owner}</span>
                <span className="border-2 border-[#141414] px-2 py-0.5">last push {fmt(e.pushed)}</span>
                {e.stars > 0 && <span className="border-2 border-[#141414] px-2 py-0.5">★ {e.stars}</span>}
              </div>
              {e.commits.length > 0 && (<div className="mt-4"><p className="text-2xl" style={hand2}>recent commits</p>
                <ul className="mt-1 space-y-1 font-mono text-[12px]">{e.commits.map((c, i) => <li key={i} className="flex gap-2"><span className="text-neutral-500">{fmt(c.date)}</span><span className="truncate">{c.msg}</span></li>)}</ul></div>)}
              <div className="mt-6 flex flex-wrap gap-2">
                <a href={e.url} target="_blank" rel="noreferrer" className={btnDark}>open on GitHub ↗</a>
                <button className={btn} onClick={() => setModal({ kind: "card", i: (modal.i + 1) % n })}>next project →</button>
              </div>
            </>); })()}
            <button onClick={() => setModal(null)} className="absolute right-4 top-3 text-3xl leading-none" style={hand2} aria-label="close">×</button>
          </div>
        </div>
      )}

      <style>{`
        .draw path { stroke-dasharray: 600; stroke-dashoffset: 600; animation: draw 2.2s cubic-bezier(.6,0,.2,1) infinite alternate; }
        .draw path:nth-child(2){animation-delay:.15s}.draw path:nth-child(3){animation-delay:.3s}.draw path:nth-child(4){animation-delay:.45s}.draw path:nth-child(5){animation-delay:.6s}.draw path:nth-child(6){animation-delay:.75s}.draw path:nth-child(7){animation-delay:.9s}.draw path:nth-child(8){animation-delay:1.05s}
        @keyframes draw { to { stroke-dashoffset: 0; } }
        .stab .cutlery { animation: stab .45s ease-out; }
        @keyframes stab { 45% { transform: translate(-12px,16px) rotate(-6deg) scale(1.15); } }
        .bubble { animation: pop .35s cubic-bezier(.2,1.6,.4,1) both; }
        @keyframes pop { from { transform: scale(.4) rotate(-8deg); opacity: 0; } }
        .roomname { animation: slidein .5s cubic-bezier(.2,.9,.3,1) both; }
        @keyframes slidein { from { transform: translateY(6px); opacity: 0; } }
        .cardin { animation: cardin .45s cubic-bezier(.2,.9,.3,1) both; }
        @keyframes cardin { from { transform: translateY(10px) rotate(-3deg); opacity: 0; } }
        .sheet { animation: sheet .35s cubic-bezier(.2,1.2,.4,1) both; }
        @keyframes sheet { from { transform: translateY(20px) rotate(-2deg) scale(.96); opacity: 0; } }
        .eq > span { animation: eq .9s ease-in-out infinite alternate; }
        @keyframes eq { 0% { height: 3px; } 50% { height: 11px; } 100% { height: 5px; } }
        [data-room][data-live="1"] a, [data-room][data-live="1"] button, [data-room][data-live="1"] input { pointer-events: auto; }
        .tape { position:absolute; width:84px; height:26px; background: rgba(255,216,77,.75); border:1.5px solid rgba(20,20,20,.35); }
        .mouse { width:16px; height:26px; border:2px solid #141414; border-radius:10px; position:relative; }
        .mouse::after { content:""; position:absolute; left:50%; top:5px; width:2px; height:6px; background:#141414; transform:translateX(-50%); animation: wheel 1.4s ease-in-out infinite; }
        @keyframes wheel { 50% { transform: translate(-50%, 7px); opacity:.2; } }
        @media (prefers-reduced-motion: reduce) { .draw path, .bubble, .roomname, .cardin, .sheet, .mouse::after { animation: none !important; stroke-dashoffset: 0; } }
      `}</style>
      <span className="hidden">{FINALE}{Object.keys(ranges).length}</span>
    </div>
  );
}
