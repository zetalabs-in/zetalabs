import * as THREE from "three";

/* ───────────── canvas + hand-drawn pen helpers ───────────── */

export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

type Draw = (g: CanvasRenderingContext2D, w: number, h: number) => void;

export function canvasTex(w: number, h: number, draw: Draw, repeat: [number, number] = [1, 1], wrap = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (wrap) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 16; // clamped to the GPU max; keeps plank lines crisp at grazing angles
  return t;
}

const cache = new Map<string, THREE.CanvasTexture>();
function reuse(key: string, make: () => THREE.CanvasTexture, repeat: [number, number]) {
  let base = cache.get(key);
  if (!base) { base = make(); cache.set(key, base); }
  const t = base.clone();
  t.repeat.set(repeat[0], repeat[1]);
  t.needsUpdate = true;
  return t;
}

export const INK = "#141414";
export let HAND = "Caveat, 'Comic Sans MS', cursive";
export const setHand = (f: string) => { HAND = `${f}, 'Comic Sans MS', cursive`; };

/** jittery double-stroked line, looks drawn by hand */
export class Pen {
  r: () => number;
  constructor(public g: CanvasRenderingContext2D, seed = 1, public amp = 1.6) { this.r = rng(seed); }
  j() { return (this.r() - 0.5) * this.amp; }
  w(n: number) { this.g.lineWidth = n; this.g.strokeStyle = INK; this.g.lineCap = "round"; this.g.lineJoin = "round"; return this; }
  line(x1: number, y1: number, x2: number, y2: number, passes = 2) {
    const g = this.g;
    for (let k = 0; k < passes; k++) {
      g.beginPath();
      g.moveTo(x1 + this.j(), y1 + this.j());
      g.quadraticCurveTo((x1 + x2) / 2 + this.j() * 1.6, (y1 + y2) / 2 + this.j() * 1.6, x2 + this.j(), y2 + this.j());
      g.stroke();
    }
    return this;
  }
  rect(x: number, y: number, w: number, h: number, fill?: string) {
    if (fill) { this.g.fillStyle = fill; this.g.fillRect(x, y, w, h); }
    this.line(x, y, x + w, y).line(x + w, y, x + w, y + h).line(x + w, y + h, x, y + h).line(x, y + h, x, y);
    return this;
  }
  circle(x: number, y: number, r: number, fill?: string) {
    const g = this.g;
    if (fill) { g.fillStyle = fill; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    for (let k = 0; k < 2; k++) {
      g.beginPath();
      for (let a = 0; a <= 6.4; a += 0.25) {
        const rr = r + this.j() * 0.6;
        const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
        if (a === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.stroke();
    }
    return this;
  }
  ellipse(x: number, y: number, rx: number, ry: number, fill?: string) {
    const g = this.g;
    g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7);
    if (fill) { g.fillStyle = fill; g.fill(); }
    g.stroke();
    return this;
  }
  path(pts: [number, number][], close = false, fill?: string) {
    const g = this.g;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x + this.j(), y + this.j()) : g.moveTo(x, y)));
    if (close) g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    g.stroke();
    return this;
  }
  hatch(x: number, y: number, w: number, h: number, gap = 8, width = 1.4) {
    const g = this.g;
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    this.w(width);
    for (let k = -h; k < w; k += gap) this.line(x + k, y + h, x + k + h, y, 1);
    g.restore();
    return this;
  }
  text(t: string, x: number, y: number, size: number, align: CanvasTextAlign = "center", font = HAND, color = INK) {
    const g = this.g;
    g.fillStyle = color; g.textAlign = align; g.font = `700 ${size}px ${font}`;
    g.fillText(t, x, y);
    return this;
  }
}

const paper = (g: CanvasRenderingContext2D, w: number, h: number, c = "#ffffff") => { g.fillStyle = c; g.fillRect(0, 0, w, h); };

/* ───────────── surface textures (white paper + ink) ───────────── */

const _planks = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 3).w(2.4);
  const rows = 6, rh = h / rows, r = rng(9);
  for (let i = 0; i <= rows; i++) p.line(0, i * rh, w, i * rh);
  for (let i = 0; i < rows; i++) {
    const off = r() * w;
    for (const x of [off % w, (off + w / 2) % w]) p.line(x, i * rh, x, (i + 1) * rh);
    p.w(1.2);
    for (let k = 0; k < 4; k++) {
      const y = i * rh + 12 + r() * (rh - 24);
      const x0 = r() * w * 0.6;
      p.line(x0, y, x0 + 60 + r() * 140, y + (r() - 0.5) * 6, 1);
    }
    if (r() > 0.5) p.ellipse(r() * w, i * rh + rh / 2, 9, 4);
    p.w(2.4);
  }
});
const _tiles = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 5).w(2.2);
  const n = 6, s = w / n;
  for (let i = 0; i <= n; i++) { p.line(i * s, 0, i * s, h); p.line(0, i * s, w, i * s); }
  g.fillStyle = INK;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if ((x + y) % 2 === 0) g.fillRect(x * s + s - 13, y * s + s - 13, 10, 10);
});
const _plaster = () => canvasTex(256, 256, (g, w, h) => {
  paper(g, w, h);
  const r = rng(4);
  for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + r() * 0.2})`; g.fillRect(r() * w, r() * h, 2, 2); }
});
const _rooftile = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 7).w(2.2);
  const rows = 8, rh = h / rows, cols = 8, cw = w / cols;
  for (let y = 0; y < rows; y++) {
    const off = (y % 2) * cw / 2;
    for (let x = -1; x <= cols; x++) {
      g.beginPath();
      g.arc(x * cw + off + cw / 2, y * rh + rh * 0.15, cw / 2, 0, Math.PI);
      g.stroke();
    }
    p.w(1).line(0, y * rh + rh * 0.62, w, y * rh + rh * 0.62, 1).w(2.2);
  }
});
const _grass = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 11, 1).w(1.6), r = rng(2);
  for (let i = 0; i < 160; i++) {
    const x = r() * w, y = r() * h;
    p.line(x, y, x - 4, y - 10, 1).line(x, y, x + 1, y - 13, 1).line(x, y, x + 6, y - 9, 1);
  }
});
const _stones = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 13).w(2.2), r = rng(8);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    const cx = x * 102 + 51 + (r() - 0.5) * 20, cy = y * 102 + 51 + (r() - 0.5) * 20;
    const pts: [number, number][] = [];
    for (let a = 0; a < 6; a++) { const ang = (a / 6) * Math.PI * 2 + r() * 0.4; const rr = 34 + r() * 12; pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]); }
    p.path(pts, true);
  }
});
const _laterite = () => canvasTex(512, 256, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 15).w(2), r = rng(3);
  const rows = 4, rh = h / rows;
  for (let y = 0; y <= rows; y++) p.line(0, y * rh, w, y * rh);
  for (let y = 0; y < rows; y++) for (let x = (y % 2) * 64; x < w; x += 128) p.line(x, y * rh, x, (y + 1) * rh);
  for (let i = 0; i < 120; i++) { g.fillStyle = INK; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 1.5, 0, 7); g.fill(); }
});
const _wood = () => canvasTex(256, 256, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 17, 1).w(1.3), r = rng(6);
  for (let i = 0; i < 14; i++) { const y = r() * h; p.line(0, y, w, y + (r() - 0.5) * 10, 1); }
});
const _fabric = () => canvasTex(256, 256, (g, w, h) => {
  paper(g, w, h);
  g.fillStyle = INK;
  for (let y = 8; y < h; y += 16) for (let x = (y / 16) % 2 ? 16 : 8; x < w; x += 16) { g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
});
const _ceiling = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 19).w(1.8);
  for (let x = 0; x <= w; x += 64) p.line(x, 0, x, h);
});
const _water = () => canvasTex(256, 256, (g, w, h) => {
  paper(g, w, h, "#ffffff");
  const p = new Pen(g, 21).w(1.6), r = rng(7);
  for (let i = 0; i < 24; i++) { const x = r() * w, y = r() * h; g.beginPath(); g.arc(x, y, 8 + r() * 10, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); }
  void p;
});
const _rug = () => canvasTex(512, 512, (g, w, h) => {
  paper(g, w, h);
  const p = new Pen(g, 23).w(3);
  p.rect(16, 16, w - 32, h - 32).w(1.6).rect(40, 40, w - 80, h - 80);
  for (let k = 0; k < 4; k++) p.path([[w / 2, 90 + k * 0], [w - 110, h / 2], [w / 2, h - 90], [110, h / 2]], true);
  p.circle(w / 2, h / 2, 60);
  for (let x = 30; x < w - 20; x += 22) { p.line(x, 4, x, 16, 1); p.line(x, h - 16, x, h - 4, 1); }
});

export const T = {
  planks: (r: [number, number]) => reuse("planks", _planks, r),
  tiles: (r: [number, number]) => reuse("tiles", _tiles, r),
  plaster: (r: [number, number]) => reuse("plaster", _plaster, r),
  roof: (r: [number, number]) => reuse("roof", _rooftile, r),
  grass: (r: [number, number]) => reuse("grass", _grass, r),
  stones: (r: [number, number]) => reuse("stones", _stones, r),
  laterite: (r: [number, number]) => reuse("laterite", _laterite, r),
  wood: (r: [number, number]) => reuse("wood", _wood, r),
  fabric: (r: [number, number]) => reuse("fabric", _fabric, r),
  ceiling: (r: [number, number]) => reuse("ceiling", _ceiling, r),
  water: (r: [number, number]) => reuse("water", _water, r),
  rug: () => reuse("rug", _rug, [1, 1]),
};

/* ───────────── 2D props (transparent, white-filled ink drawings) ───────────── */

export type Prop = { tex: THREE.CanvasTexture; aspect: number };
const W = "#ffffff";
const prop = (w: number, h: number, draw: (p: Pen, g: CanvasRenderingContext2D, w: number, h: number) => void, seed = 1): Prop => ({
  tex: canvasTex(w, h, (g) => { g.clearRect(0, 0, w, h); draw(new Pen(g, seed).w(5), g, w, h); }, [1, 1], false),
  aspect: w / h,
});

export const P = {
  palm: () => prop(512, 1024, (p, g, w, h) => {
    p.w(6);
    // trunk with rings
    const tx = (y: number) => w / 2 + Math.sin(y / 160) * 40;
    g.fillStyle = W;
    g.beginPath(); g.moveTo(tx(h) - 26, h); g.quadraticCurveTo(tx(h / 2) - 20, h / 2, tx(300) - 12, 300); g.lineTo(tx(300) + 12, 300); g.quadraticCurveTo(tx(h / 2) + 20, h / 2, tx(h) + 26, h); g.closePath(); g.fill(); g.stroke();
    p.w(2.5);
    for (let y = 330; y < h - 10; y += 34) p.line(tx(y) - 18, y, tx(y) + 18, y + 4, 1);
    p.w(5);
    const cx = tx(300), cy = 300;
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.42 + (k > 4 ? 0.3 : -0.3) * 0;
      const L = 240 + (k % 3) * 20;
      const ex = cx + Math.cos(a) * L * 1.1, ey = cy + Math.sin(a) * L * 0.55 + (Math.abs(k - 4) * 34);
      g.beginPath(); g.moveTo(cx, cy); g.quadraticCurveTo((cx + ex) / 2, Math.min(cy, ey) - 70, ex, ey); g.stroke();
      p.w(2.4);
      for (let s = 0.15; s < 1; s += 0.09) {
        const qx = cx + (ex - cx) * s, qy = cy + (ey - cy) * s - Math.sin(s * Math.PI) * 60;
        p.line(qx, qy, qx + 18 * Math.cos(a + 1.9), qy + 26, 1);
        p.line(qx, qy, qx + 18 * Math.cos(a - 1.9), qy + 26, 1);
      }
      p.w(5);
    }
    for (const [dx, dy] of [[-16, 10], [10, 14], [-2, 28]]) p.circle(cx + dx, cy + dy, 14, W);
  }, 31),
  banana: () => prop(512, 640, (p, g, w, h) => {
    p.w(5);
    p.path([[w / 2 - 20, h], [w / 2 - 14, h * 0.45], [w / 2 + 14, h * 0.45], [w / 2 + 20, h]], true, W);
    const leaves: [number, number, number][] = [[-1, 0.3, 0.5], [1, 0.25, 0.45], [-1, 0.05, 0.4], [1, 0.02, 0.35], [0, 0, 0.1]];
    for (const [s, y0, len] of leaves) {
      const sx = w / 2, sy = h * 0.46;
      const ex = sx + s * w * 0.42, ey = h * y0 + 20;
      g.fillStyle = W;
      g.beginPath(); g.moveTo(sx, sy); g.quadraticCurveTo(sx + s * 40 - 40 * (s === 0 ? 1 : 0), ey - 40, ex, ey); g.quadraticCurveTo(sx + s * 120, ey + 90, sx, sy); g.fill(); g.stroke();
      p.w(2);
      for (let k = 0.2; k < 0.95; k += 0.1) { const qx = sx + (ex - sx) * k, qy = sy + (ey - sy) * k; p.line(qx, qy, qx + s * 18, qy + 22, 1); }
      p.w(5);
      void len;
    }
  }, 33),
  pot: (seed = 1) => prop(320, 512, (p, g, w, h) => {
    p.w(5);
    p.path([[60, h - 190], [w - 60, h - 190], [w - 85, h - 8], [85, h - 8]], true, W);
    p.line(52, h - 190, w - 52, h - 190).w(2).line(70, h - 150, w - 70, h - 150);
    p.w(4);
    const r = rng(seed);
    for (let k = 0; k < 7; k++) {
      const bx = w / 2 + (k - 3) * 18, tx = bx + (k - 3) * 22 + (r() - 0.5) * 20, ty = 30 + r() * 80;
      g.fillStyle = W;
      g.beginPath(); g.moveTo(bx - 10, h - 192); g.quadraticCurveTo(tx - 22, (h - 192 + ty) / 2, tx, ty); g.quadraticCurveTo(tx + 20, (h - 192 + ty) / 2, bx + 10, h - 192); g.fill(); g.stroke();
      p.w(1.5).line(bx, h - 200, tx, ty + 20, 1).w(4);
    }
  }, seed),
  lamp: (lit: boolean) => prop(256, 640, (p, g, w, h) => {
    // nilavilakku – brass oil lamp
    p.w(5);
    p.ellipse(w / 2, h - 30, 100, 22, W);
    p.path([[w / 2 - 30, h - 40], [w / 2 - 12, h - 220], [w / 2 + 12, h - 220], [w / 2 + 30, h - 40]], true, W);
    p.ellipse(w / 2, h - 220, 70, 14, W);
    p.path([[w / 2 - 8, h - 225], [w / 2 - 6, h - 420], [w / 2 + 6, h - 420], [w / 2 + 8, h - 225]], true, W);
    p.ellipse(w / 2, h - 430, 80, 18, W);
    p.path([[w / 2 - 18, h - 440], [w / 2, h - 520], [w / 2 + 18, h - 440]], false, W);
    p.circle(w / 2, h - 528, 10, W);
    p.w(2).line(w / 2 - 60, h - 434, w / 2 + 60, h - 426, 1);
    for (const dx of [-62, 0, 62]) {
      if (lit) {
        g.fillStyle = "#ffcc55";
        g.beginPath(); g.moveTo(w / 2 + dx, h - 448); g.quadraticCurveTo(w / 2 + dx - 14, h - 470, w / 2 + dx, h - 500); g.quadraticCurveTo(w / 2 + dx + 14, h - 470, w / 2 + dx, h - 448); g.fill();
        p.w(3);
        g.beginPath(); g.moveTo(w / 2 + dx, h - 448); g.quadraticCurveTo(w / 2 + dx - 14, h - 470, w / 2 + dx, h - 500); g.quadraticCurveTo(w / 2 + dx + 14, h - 470, w / 2 + dx, h - 448); g.stroke();
      } else p.w(3).line(w / 2 + dx, h - 448, w / 2 + dx + 2, h - 462, 1);
    }
  }, 41),
  cat: (awake = false) => prop(512, 300, (p, g, w, h) => {
    p.w(5);
    p.ellipse(w / 2, h - 90, 170, 70, W);
    p.circle(w / 2 + 150, h - 130, 62, W);
    p.path([[w / 2 + 108, h - 170], [w / 2 + 112, h - 230], [w / 2 + 145, h - 188]], false, W);
    p.path([[w / 2 + 160, h - 190], [w / 2 + 200, h - 228], [w / 2 + 200, h - 168]], false, W);
    g.beginPath(); g.moveTo(w / 2 - 160, h - 80); g.quadraticCurveTo(w / 2 - 260, h - 30, w / 2 - 120, h - 26); g.stroke();
    p.w(3);
    if (awake) { p.circle(w / 2 + 132, h - 136, 7, INK); p.circle(w / 2 + 172, h - 136, 7, INK); }
    else { p.line(w / 2 + 120, h - 136, w / 2 + 142, h - 132, 1); p.line(w / 2 + 160, h - 132, w / 2 + 182, h - 136, 1); }
    p.line(w / 2 + 150, h - 116, w / 2 + 152, h - 110, 1);
    for (const s of [-1, 1]) p.line(w / 2 + 150 + s * 20, h - 112, w / 2 + 150 + s * 70, h - 118 + s * 4, 1);
    for (let k = 0; k < 4; k++) p.line(w / 2 - 80 + k * 40, h - 150, w / 2 - 70 + k * 40, h - 130, 1);
  }, 43),
  cycle: () => prop(640, 400, (p, g, w, h) => {
    p.w(5);
    p.circle(130, h - 110, 100); p.circle(w - 130, h - 110, 100);
    p.w(2); for (let a = 0; a < 6.28; a += 0.5) { p.line(130, h - 110, 130 + Math.cos(a) * 96, h - 110 + Math.sin(a) * 96, 1); p.line(w - 130, h - 110, w - 130 + Math.cos(a) * 96, h - 110 + Math.sin(a) * 96, 1); }
    p.w(6).path([[130, h - 110], [280, h - 110], [w - 210, h - 260], [250, h - 260], [130, h - 110]]);
    p.line(280, h - 110, 230, h - 300).line(200, h - 300, 270, h - 300).line(w - 210, h - 260, w - 130, h - 110).line(w - 210, h - 260, w - 230, h - 330).line(w - 270, h - 335, w - 190, h - 325);
    p.circle(280, h - 110, 20, W);
  }, 45),
  shelfJars: () => prop(768, 320, (p, g, w, h) => {
    p.w(5).line(10, h - 12, w - 10, h - 12);
    const r = rng(5);
    let x = 30;
    while (x < w - 90) {
      const jw = 60 + r() * 50, jh = 110 + r() * 120;
      p.w(4).rect(x, h - 14 - jh, jw, jh, W);
      p.rect(x - 4, h - 14 - jh - 18, jw + 8, 18, W);
      p.w(2);
      const k = Math.floor(r() * 3);
      if (k === 0) for (let i = 0; i < 9; i++) p.circle(x + 12 + r() * (jw - 24), h - 30 - r() * (jh - 40), 6);
      else if (k === 1) for (let yy = h - 30; yy > h - jh; yy -= 14) p.line(x + 8, yy, x + jw - 8, yy - 4, 1);
      else p.rect(x + 10, h - 14 - jh * 0.6, jw - 20, jh * 0.3);
      x += jw + 18;
    }
  }, 51),
  kettle: () => prop(400, 360, (p, g, w, h) => {
    p.w(5);
    p.path([[90, h - 20], [70, 140], [w - 120, 140], [w - 100, h - 20]], true, W);
    p.ellipse(w / 2 - 25, 140, 115, 18, W);
    p.circle(w / 2 - 25, 110, 18, W);
    g.beginPath(); g.moveTo(w - 112, 190); g.quadraticCurveTo(w - 20, 210, w - 30, 120); g.stroke();
    g.beginPath(); g.moveTo(90, 160); g.quadraticCurveTo(20, 200, 82, 260); g.stroke();
    p.w(2).line(100, 230, w - 140, 226, 1);
  }, 53),
  fruit: () => prop(512, 300, (p) => {
    p.w(5);
    p.path([[30, 150], [482, 150], [400, 280], [112, 280]], true, W);
    p.circle(170, 120, 52, W); p.circle(280, 105, 58, W); p.circle(370, 128, 46, W);
    p.w(3);
    for (let k = 0; k < 3; k++) { const g = p.g; g.beginPath(); g.moveTo(140 + k * 20, 60); g.quadraticCurveTo(250 + k * 10, 0, 360, 70 + k * 8); g.stroke(); }
  }, 55),
  clock: (d: Date) => prop(320, 320, (p, g, w, h) => {
    p.w(6).circle(w / 2, h / 2, 140, W).w(3).circle(w / 2, h / 2, 124);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; p.w(i % 3 ? 3 : 6).line(w / 2 + Math.cos(a) * 104, h / 2 + Math.sin(a) * 104, w / 2 + Math.cos(a) * 118, h / 2 + Math.sin(a) * 118, 1); }
    const hr = ((d.getHours() % 12) + d.getMinutes() / 60) / 12, mn = d.getMinutes() / 60;
    const hand = (f: number, L: number, wd: number) => { const a = f * Math.PI * 2 - Math.PI / 2; p.w(wd).line(w / 2, h / 2, w / 2 + Math.cos(a) * L, h / 2 + Math.sin(a) * L, 1); };
    hand(hr, 62, 9); hand(mn, 96, 5);
    p.circle(w / 2, h / 2, 8, INK);
    void g;
  }, 57),
  window: (seed = 1) => prop(512, 640, (p, g, w, h) => {
    // outside view: hills, palm and sky, framed with shutters
    g.fillStyle = W; g.fillRect(40, 40, w - 80, h - 80);
    p.w(3);
    g.beginPath(); g.moveTo(40, 380); g.quadraticCurveTo(160, 250, 300, 360); g.quadraticCurveTo(400, 300, w - 40, 340); g.stroke();
    p.circle(360, 160, 40);
    for (let k = 0; k < 3; k++) { const cx = 120 + k * 150, cy = 120 + (k % 2) * 40; g.beginPath(); g.arc(cx, cy, 22, Math.PI, 0); g.arc(cx + 30, cy, 16, Math.PI, 0); g.stroke(); }
    g.beginPath(); g.moveTo(140, h - 40); g.quadraticCurveTo(150, 380, 180, 300); g.stroke();
    for (let k = 0; k < 6; k++) { const a = -Math.PI + k * 0.6; g.beginPath(); g.moveTo(180, 300); g.quadraticCurveTo(180 + Math.cos(a) * 50, 270, 180 + Math.cos(a) * 90, 300 + Math.abs(Math.sin(a)) * 30); g.stroke(); }
    p.w(8).rect(40, 40, w - 80, h - 80).w(5).line(w / 2, 40, w / 2, h - 40).line(40, h / 2, w - 40, h / 2);
    p.w(4).rect(10, 20, 30, h - 40, W).rect(w - 40, 20, 30, h - 40, W);
    for (let y = 40; y < h - 40; y += 22) { p.w(1.5).line(14, y, 36, y + 6, 1); p.line(w - 36, y, w - 14, y + 6, 1); }
  }, 59 + seed),
  curtain: () => prop(256, 640, (p, g, w, h) => {
    p.w(4);
    g.fillStyle = W;
    g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, 10); g.quadraticCurveTo(w - 60, h / 2, w - 30, h - 10); g.lineTo(30, h - 10); g.quadraticCurveTo(60, h / 2, 10, 10); g.fill(); g.stroke();
    p.w(2);
    for (let x = 40; x < w - 30; x += 30) p.line(x, 14, x + 10, h - 14, 1);
    for (let y = 40; y < h; y += 46) for (let x = 40; x < w - 30; x += 46) p.circle(x, y, 5);
  }, 61),
  frame: (kind: string, title: string) => prop(480, 600, (p, g, w, h) => {
    p.w(7).rect(14, 14, w - 28, h - 28, W).w(3).rect(44, 44, w - 88, h - 150);
    const cx = w / 2, cy = 44 + (h - 150) / 2;
    p.w(4);
    if (kind === "portrait") {
      p.circle(cx, cy - 40, 70, W);
      g.beginPath(); g.arc(cx, cy + 150, 130, Math.PI, 0); g.stroke();
      p.circle(cx - 24, cy - 50, 6, INK).circle(cx + 24, cy - 50, 6, INK);
      g.beginPath(); g.arc(cx, cy - 22, 24, 0.2, Math.PI - 0.2); g.stroke();
      p.w(3).rect(cx - 52, cy - 64, 44, 30).rect(cx + 8, cy - 64, 44, 30).line(cx - 8, cy - 50, cx + 8, cy - 50);
    } else if (kind === "map") {
      g.beginPath(); g.moveTo(cx - 40, cy - 160); g.quadraticCurveTo(cx + 60, cy - 60, cx + 20, cy + 40); g.quadraticCurveTo(cx - 10, cy + 120, cx - 20, cy + 170); g.quadraticCurveTo(cx - 80, cy + 60, cx - 60, cy - 20); g.quadraticCurveTo(cx - 90, cy - 100, cx - 40, cy - 160); g.stroke();
      p.circle(cx - 30, cy + 110, 10, INK).text("Kerala, India", cx + 60, cy + 115, 30);
    } else if (kind === "shield") {
      p.path([[cx, cy - 150], [cx + 130, cy - 100], [cx + 110, cy + 60], [cx, cy + 160], [cx - 110, cy + 60], [cx - 130, cy - 100]], true);
      p.text("Z", cx, cy + 40, 150, "center", "Georgia, serif");
    } else if (kind === "brain") {
      for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.28; p.circle(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110, 14, k % 3 ? W : INK); p.w(1.5).line(cx, cy, cx + Math.cos(a) * 96, cy + Math.sin(a) * 96, 1).w(4); }
      p.circle(cx, cy, 34, W);
    } else if (kind === "code") {
      p.text("</>", cx, cy + 40, 150, "center", "ui-monospace, monospace");
    } else {
      p.text("“Break in to", cx, cy - 40, 52).text("keep them out.”", cx, cy + 20, 52);
    }
    p.text(title, w / 2, h - 52, 40);
  }, 63),
  card: (i: number, name: string, desc: string, lang: string, date: string) => prop(480, 600, (p, g, w, h) => {
    // polaroid-ish project card hung on the line
    g.save(); g.translate(w / 2, 20); g.restore();
    p.w(5).rect(14, 14, w - 28, h - 28, W);
    p.w(3).rect(40, 70, w - 80, 250);
    const r = rng(i * 7 + 3);
    // tiny sketched "screenshot"
    p.w(2).rect(60, 90, w - 120, 26);
    for (let k = 0; k < 6; k++) p.line(66, 140 + k * 26, 66 + 80 + r() * (w - 220), 140 + k * 26, 1);
    p.circle(w - 110, 240, 34);
    p.text(`#${String(i + 1).padStart(2, "0")} · ${date}`, 44, 52, 30, "left");
    p.text(name.length > 15 ? name.slice(0, 14) + "…" : name, w / 2, 380, 64);
    g.font = `600 26px ${HAND}`; g.fillStyle = INK; g.textAlign = "left";
    const words = desc.split(" "); let line = "", y = 428;
    for (const wd of words) { const t = line ? line + " " + wd : wd; if (g.measureText(t).width > w - 90 && line) { g.fillText(line, 44, y); y += 30; line = wd; if (y > 500) break; } else line = t; }
    if (y <= 500) g.fillText(line, 44, y);
    p.w(3).rect(44, h - 80, g.measureText(`◆ ${lang}`).width + 40, 40, W).text(`◆ ${lang}`, 64, h - 50, 30, "left");
    // clothes peg
    p.w(4).rect(w / 2 - 14, -2, 28, 52, W);
  }, 67 + i),
  nameplate: () => prop(1024, 300, (p, g, w, h) => {
    p.w(7).rect(20, 20, w - 40, h - 40, W).w(3).rect(40, 40, w - 80, h - 80);
    p.text("Welcome to my home", w / 2, h / 2 + 10, 96);
    p.text("— deo.saju · ZetaLabs —", w / 2, h / 2 + 74, 50);
    for (const x of [64, w - 64]) p.circle(x, 64, 8, INK);
  }, 71),
  tv: (lines: string[]) => prop(800, 470, (p, g, w, h) => {
    p.w(8).rect(10, 10, w - 20, h - 20, W).w(3).rect(34, 34, w - 68, h - 68);
    lines.forEach((t, i) => p.text(t, w / 2, 130 + i * 92, i === 0 ? 70 : 54));
  }, 73),
  laptop: () => prop(640, 420, (p, g, w, h) => {
    p.w(6).rect(80, 20, w - 160, 300, W).w(3).rect(100, 40, w - 200, 260);
    const r = rng(9);
    for (let k = 0; k < 8; k++) { const ind = (k % 3) * 24; p.w(3).line(120 + ind, 70 + k * 28, 120 + ind + 60 + r() * 220, 70 + k * 28, 1); }
    p.w(6).path([[40, h - 20], [80, 320], [w - 80, 320], [w - 40, h - 20]], true, W);
  }, 75),
  mug: () => prop(256, 256, (p, g) => {
    p.w(5).rect(40, 70, 130, 160, W);
    g.beginPath(); g.arc(178, 150, 36, -Math.PI / 2, Math.PI / 2); g.stroke();
    p.w(3); for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(70 + k * 34, 60); g.quadraticCurveTo(60 + k * 34, 30, 76 + k * 34, 10); g.stroke(); }
  }, 77),
  cooker: () => prop(400, 400, (p) => {
    p.w(5).rect(70, 140, 260, 220, W).ellipse(200, 140, 130, 22, W);
    p.rect(120, 110, 160, 20, W).circle(200, 96, 14, W);
    p.line(330, 150, 390, 130).line(390, 130, 392, 150);
  }, 79),
  fish: () => prop(256, 128, (p) => {
    p.w(5).ellipse(110, 64, 80, 36, W).path([[186, 64], [240, 30], [240, 98]], true, W).circle(70, 56, 6, INK);
  }, 81),
  cloud: () => prop(512, 256, (p, g) => {
    p.w(5);
    g.fillStyle = W;
    g.beginPath(); g.arc(150, 160, 60, Math.PI * 0.5, Math.PI * 1.5); g.arc(230, 100, 75, Math.PI, 0); g.arc(340, 130, 60, Math.PI * 1.2, Math.PI * 0.2); g.lineTo(150, 220); g.fill(); g.stroke();
  }, 83),
  hills: () => prop(2048, 400, (p, g, w, h) => {
    p.w(6);
    g.fillStyle = W;
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 64) g.lineTo(x, 140 + Math.sin(x / 260) * 70 + Math.sin(x / 90) * 18);
    g.lineTo(w, h); g.fill(); g.stroke();
    for (let k = 0; k < 18; k++) { const x = (k / 18) * w + 40; const y = 140 + Math.sin(x / 260) * 70 + Math.sin(x / 90) * 18; p.w(3).line(x, y, x, y - 50, 1); for (let a = -2; a <= 2; a++) p.line(x, y - 50, x + a * 18, y - 40 + Math.abs(a) * 6, 1); }
  }, 85),
  sun: () => prop(256, 256, (p) => {
    p.w(5).circle(128, 128, 54, W);
    for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.28; p.line(128 + Math.cos(a) * 72, 128 + Math.sin(a) * 72, 128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104, 1); }
  }, 87),
  book: (title: string, seed: number) => prop(96, 480, (p, g, w, h) => {
    p.w(5).rect(8, 8, w - 16, h - 16, W).w(3).line(8, 60, w - 8, 60, 1).line(8, h - 60, w - 8, h - 60, 1);
    if (seed % 3 === 0) p.hatch(10, 10, w - 20, 48, 9, 1.4);
    g.save(); g.translate(w / 2 + 12, h / 2); g.rotate(-Math.PI / 2);
    g.fillStyle = INK; g.textAlign = "center"; g.font = `700 ${title.length > 12 ? 32 : 40}px ${HAND}`;
    g.fillText(title, 0, 0); g.restore();
  }, 89 + seed),
  magnet: (t: string, seed: number) => prop(256, 128, (p) => {
    p.w(5).rect(10, 14, 236, 100, W).text(t, 128, 82, 48);
  }, 91 + seed),
  plate: (glyph: string) => prop(256, 256, (p) => {
    p.w(5).circle(128, 128, 116, W).w(2).circle(128, 128, 90);
    p.text(glyph, 128, 150, glyph.length > 2 ? 56 : 76, "center", "ui-monospace, monospace");
  }, 93),
  swingSign: () => prop(512, 200, (p, g, w, h) => {
    p.w(5).rect(10, 10, w - 20, h - 20, W).text("push me ↝", w / 2, h / 2 + 22, 72);
  }, 95),
  hangingLamp: () => prop(256, 512, (p, g, w, h) => {
    p.w(4).line(w / 2, 0, w / 2, 260);
    p.w(5).path([[w / 2 - 30, 260], [w / 2 + 30, 260], [w / 2 + 100, h - 60], [w / 2 - 100, h - 60]], true, W);
    p.w(2); for (let x = -80; x <= 80; x += 20) p.line(w / 2 + x * 0.35, 266, w / 2 + x, h - 66, 1);
  }, 97),
  sofaCushion: () => prop(256, 256, (p) => { p.w(5).rect(20, 20, 216, 216, W).w(2).hatch(30, 30, 196, 196, 14, 1.4); }, 99),
  bird: () => prop(256, 128, (p, g) => {
    p.w(7);
    g.beginPath(); g.moveTo(16, 86); g.quadraticCurveTo(70, 18, 128, 76); g.quadraticCurveTo(186, 18, 240, 86); g.stroke();
  }, 101),
  butterfly: () => prop(256, 256, (p, g) => {
    p.w(5);
    for (const s of [-1, 1]) {
      g.fillStyle = W;
      g.beginPath(); g.ellipse(128 + s * 56, 96, 54, 42, s * 0.5, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(128 + s * 42, 168, 34, 30, -s * 0.4, 0, 7); g.fill(); g.stroke();
      p.circle(128 + s * 62, 92, 12);
    }
    p.w(8).line(128, 70, 128, 200).w(3).line(128, 72, 106, 26).line(128, 72, 150, 26);
  }, 103),
  radio: () => prop(512, 340, (p, g) => {
    p.w(6).rect(20, 70, 472, 250, W);
    g.beginPath(); g.moveTo(120, 70); g.lineTo(200, 8); g.stroke(); // antenna
    p.w(3);
    for (let y = 100; y < 300; y += 16) p.line(44, y, 250, y, 1); // speaker grille
    p.w(5).circle(380, 160, 58, W).w(3).circle(380, 160, 40);
    p.line(380, 160, 405, 130);
    p.w(4).rect(300, 250, 160, 44, W);
    for (let k = 0; k < 7; k++) p.w(2).line(312 + k * 22, 256, 312 + k * 22, 270, 1);
    p.circle(200, 98, 6, INK);
  }, 111),
  switchboard: (on: boolean) => prop(256, 320, (p) => {
    p.w(6).rect(20, 20, 216, 280, W).w(3).rect(60, 70, 136, 180);
    p.w(5).rect(98, on ? 92 : 150, 60, 78, on ? "#ffd84d" : W);
    p.text(on ? "ON" : "OFF", 128, 290, 30);
  }, 113),
  bell: () => prop(256, 256, (p) => {
    p.w(6).rect(40, 30, 176, 196, W).w(4).circle(128, 128, 52, W).w(3).circle(128, 128, 30, "#ffd84d");
    p.text("ring", 128, 214, 34);
  }, 115),
  guitar: () => prop(320, 900, (p, g) => {
    p.w(6);
    g.fillStyle = W;
    g.beginPath(); g.ellipse(160, 700, 140, 170, 0, 0, 7); g.fill(); g.stroke();
    g.beginPath(); g.ellipse(160, 470, 100, 110, 0, 0, 7); g.fill(); g.stroke();
    p.circle(160, 620, 46, INK);
    p.rect(136, 40, 48, 400, W).rect(128, 0, 64, 70, W);
    p.w(2);
    for (let y = 80; y < 420; y += 42) p.line(136, y, 184, y, 1);
    for (const x of [146, 156, 166, 176]) p.line(x, 20, x, 800, 1);
    p.w(5).rect(100, 790, 120, 18, W);
  }, 117),
  calendar: (day: number, month: string, weekday: string) => prop(320, 400, (p, g) => {
    p.w(6).rect(16, 40, 288, 344, W);
    g.fillStyle = "#c2502e"; g.fillRect(19, 43, 282, 80); p.w(6).rect(16, 40, 288, 84);
    p.text(month.toUpperCase(), 160, 100, 54, "center", undefined, "#ffffff");
    p.text(String(day), 160, 290, 170);
    p.text(weekday, 160, 352, 44);
    for (const x of [70, 250]) p.w(5).circle(x, 40, 14, W);
  }, 119),
  newspaper: (headline: string, sub: string, date: string) => prop(768, 520, (p, g) => {
    p.w(6).rect(12, 12, 744, 496, W);
    p.text("The Daily Commit", 384, 92, 84);
    p.w(3).line(40, 116, 728, 116).line(40, 124, 728, 124);
    g.fillStyle = INK; g.font = "600 22px ui-monospace, monospace"; g.textAlign = "center";
    g.fillText(`${date} · live from github`, 384, 154);
    g.textAlign = "left"; g.font = `700 46px ${HAND}`;
    const words = headline.split(" "); let line = "", y = 222;
    for (const w of words) { const t = line ? line + " " + w : w; if (g.measureText(t).width > 680 && line) { g.fillText(line, 44, y); y += 50; line = w; if (y > 330) break; } else line = t; }
    if (y <= 330) g.fillText(line, 44, y);
    g.font = `600 30px ${HAND}`; g.fillText(sub, 44, 400);
    p.w(2); for (let k = 0; k < 3; k++) p.line(44, 430 + k * 22, 724 - k * 120, 430 + k * 22, 1);
  }, 121),
  mailbox: (n: number) => prop(320, 420, (p, g) => {
    p.w(6);
    g.fillStyle = "#c2502e"; g.beginPath(); g.moveTo(30, 260); g.lineTo(30, 120); g.arc(160, 120, 130, Math.PI, 0); g.lineTo(290, 260); g.closePath(); g.fill(); g.stroke();
    p.w(5).rect(70, 140, 180, 26, INK);
    p.rect(140, 260, 40, 150, W);
    p.text(`★ ${n}`, 160, 232, 64, "center", undefined, "#ffffff");
    p.w(5).rect(250, 30, 16, 90, "#ffd84d");
  }, 123),
  tag: (title: string, sub: string) => prop(640, 260, (p) => {
    p.w(6).rect(16, 16, 608, 228, W).w(2.5).rect(34, 34, 572, 192);
    p.text(title, 320, 120, 78).text(sub, 320, 186, 40);
    p.circle(60, 60, 9, INK).circle(580, 60, 9, INK);
  }, 107),
  papers: () => prop(512, 256, (p) => {
    p.w(4);
    for (let k = 0; k < 6; k++) {
      const x = 30 + k * 75, y = 30 + (k % 3) * 16;
      p.rect(x, y, 120, 210, W);
      p.w(1.6); for (let l = 0; l < 6; l++) p.line(x + 14, y + 30 + l * 26, x + 100, y + 30 + l * 26, 1); p.w(4);
    }
  }, 109),
  steam: () => prop(128, 256, (p, g) => {
    p.w(5);
    g.beginPath(); g.moveTo(64, 250); g.bezierCurveTo(18, 190, 110, 150, 64, 100); g.bezierCurveTo(26, 60, 96, 40, 64, 6); g.stroke();
  }, 105),
};

// every prop except the live clock is drawn once and shared (big first-load win)
{
  const PP = P as unknown as Record<string, (...a: unknown[]) => Prop>;
  for (const k of Object.keys(PP)) {
    if (k === "clock") continue;
    const f = PP[k];
    const memo = new Map<string, Prop>();
    PP[k] = (...a: unknown[]) => {
      const key = JSON.stringify(a);
      let v = memo.get(key);
      if (!v) { v = f(...a); memo.set(key, v); }
      return v;
    };
  }
}

/** text helper for floating handwritten labels */
export function labelTex(text: string, sub = "", w = 768, h = 220) {
  return canvasTex(w, h, (g) => {
    g.clearRect(0, 0, w, h);
    const p = new Pen(g, text.length).w(5);
    p.rect(10, 10, w - 20, h - 20, "#ffffff");
    p.text(text, w / 2, sub ? h * 0.52 : h * 0.66, sub ? 84 : 96);
    if (sub) p.text(sub, w / 2, h * 0.84, 44);
  }, [1, 1], false);
}
