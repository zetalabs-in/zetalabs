import * as THREE from "three";
import { P, T, labelTex, type Prop } from "./ink";
import type { ChronicleEvent } from "@/lib/github-timeline";
import { dishes, frames, magnets, skills, stats } from "@/content/portfolio";

/* ───── ink shader patch: every standard material can fade between drawing and full colour ───── */
export const inkU = { value: 1 };
export function inkify(mat: THREE.MeshStandardMaterial) {
  const local = { value: 1 };
  mat.userData.local = local;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uInk = inkU;
    s.uniforms.uLocal = local;
    // surface textures (floors, grass, tiles) fade their fine lines with distance so they don't crawl while moving
    const fade = mat.userData.fadeFar ? "inkL = mix(inkL, 1.0, 0.9 * smoothstep(7.0, 22.0, length(vViewPosition)));" : "";
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uInk; uniform float uLocal;")
      .replace(
        "#include <dithering_fragment>",
        `#include <dithering_fragment>
        #ifdef USE_MAP
          float inkL = dot(texture2D(map, vMapUv).rgb, vec3(0.299,0.587,0.114));
          ${fade}
        #else
          float inkL = 1.0;
        #endif
        gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(inkL), uInk*uLocal);`,
      );
  };
  mat.customProgramCacheKey = () => (mat.userData.fadeFar ? "ink-fade" : "ink");
  return mat;
}

export type HotKind = "book" | "frame" | "card" | "dish" | "lamp" | "cat" | "swing" | "fan" | "tv" | "magnet" | "pond" | "room" | "menu" | "cycle" | "rain" | "clock" | "well" | "archive" | "palm" | "radio" | "switch" | "bell" | "guitar" | "calendar" | "news" | "kettle" | "mailbox";
export interface Hot { obj: THREE.Object3D; id: string | number; kind: HotKind; hint: string; mats: THREE.MeshStandardMaterial[] }
export interface Dish { id: string; lid: THREE.Group; reveal: THREE.Object3D; open: number; target: number; lab: THREE.Sprite }

export const FY = 0.45; // plinth / floor height
export const H = 3.2; // wall height
const TK = 0.2; // wall thickness

export const ROOMS = [
  { id: "yard", name: "Front yard", rect: [-20, 6, 40, 16] },
  { id: "porch", name: "Sit-out", rect: [-4, 6, 8, 3.6] },
  { id: "living", name: "Living", rect: [-6, 1, 12, 5] },
  { id: "courtyard", name: "Nadumuttam", rect: [-6, -6, 12, 7] },
  { id: "reading", name: "Reading room", rect: [-12, -6, 6, 12] },
  { id: "projects", name: "Projects hall", rect: [-12, -10, 24, 4] },
  { id: "kitchen", name: "Kitchen", rect: [6, -6, 6, 6] },
  { id: "dining", name: "Dining", rect: [6, 0, 6, 6] },
] as const;

export function buildHouse(scene: THREE.Scene, events: ChronicleEvent[], archive: ChronicleEvent[] = []) {
  const g = new THREE.Group();
  scene.add(g);
  const roof = new THREE.Group();
  const ceilings = new THREE.Group();
  const finale = new THREE.Group();
  g.add(roof, ceilings, finale);
  finale.visible = false;
  const hots: Hot[] = [];
  const ticks: ((t: number, dt: number, cam: THREE.Camera) => void)[] = [];

  const M = (color: number, map?: THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) =>
    inkify(new THREE.MeshStandardMaterial({ color, map, roughness: 0.85, ...extra }));

  const mats = {
    wall: M(0xf2eee6, T.plaster([2, 2])),
    plinth: M(0xa0522d, T.laterite([6, 1])),
    wood: M(0x6b4226, T.wood([1, 1])),
    woodLight: M(0xa8784c, T.wood([1, 1])),
    teak: M(0x5a3418, T.wood([1, 2])),
    sofa: M(0x7d8a96, T.fabric([2, 2])),
    white: M(0xffffff),
    steel: M(0xc7ccd2, undefined, { metalness: 0.6, roughness: 0.35 }),
    brass: M(0xd4a640, undefined, { metalness: 0.7, roughness: 0.35 }),
    dark: M(0x2c2c2c),
    counter: M(0x3a3f45, T.stones([2, 2])),
    cloth: M(0xf5f1e8),
  };

  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const cyl = (rt: number, rb: number, h: number, m: THREE.Material, x: number, y: number, z: number, seg = 14, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const floor = (x0: number, z0: number, w: number, d: number, m: THREE.MeshStandardMaterial, y = FY, parent: THREE.Object3D = g) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x0 + w / 2, y, z0 + d / 2);
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const tiled = (fn: (r: [number, number]) => THREE.Texture, color: number, w: number, d: number, per = 2) => {
    const m = M(color, fn([w / per, d / per]));
    m.userData.fadeFar = true;
    return m;
  };

  /** 2D drawn cut-out, bottom anchored */
  const item = (pr: Prop, h: number, x: number, y: number, z: number, ry = 0, color = 0xffffff, parent: THREE.Object3D = g) => {
    const m = inkify(new THREE.MeshStandardMaterial({ map: pr.tex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, color, roughness: 0.9 }));
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(h * pr.aspect, h), m);
    mesh.geometry.translate(0, h / 2, 0);
    mesh.position.set(x, y, z);
    mesh.rotation.y = ry;
    mesh.userData.item = true;
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const hot = (obj: THREE.Object3D, kind: HotKind, id: string | number, hint: string) => {
    const ms: THREE.MeshStandardMaterial[] = [];
    obj.traverse((o) => { const m = (o as THREE.Mesh).material; if (m && (m as THREE.MeshStandardMaterial).isMeshStandardMaterial) ms.push(m as THREE.MeshStandardMaterial); });
    obj.userData.baseRot = obj.rotation.z;
    hots.push({ obj, kind, id, hint, mats: ms });
  };

  /** axis-aligned wall with openings: holes = [start, end, bottom, top] measured along the wall */
  const wall = (x1: number, z1: number, x2: number, z2: number, holes: [number, number, number, number][] = [], m = mats.wall) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const dx = (x2 - x1) / len, dz = (z2 - z1) / len;
    const ry = -Math.atan2(dz, dx);
    const seg = (a: number, b: number, y0: number, y1: number) => {
      if (b - a < 0.01 || y1 - y0 < 0.01) return;
      const c = (a + b) / 2;
      const mm = m.clone();
      mm.map = (m.map as THREE.Texture).clone();
      mm.map.repeat.set((b - a) / 2, (y1 - y0) / 2);
      mm.map.needsUpdate = true;
      inkify(mm);
      box(b - a, y1 - y0, TK, mm, x1 + dx * c, FY + (y0 + y1) / 2, z1 + dz * c, ry);
    };
    const hs = [...holes].sort((a, b) => a[0] - b[0]);
    let cur = 0;
    for (const [a, b, bot, top] of hs) {
      seg(cur, a, 0, H);
      seg(a, b, 0, bot);
      seg(a, b, top, H);
      cur = b;
    }
    seg(cur, len, 0, H);
  };

  /* ───────── ground, yard ───────── */
  floor(-60, -60, 120, 120, tiled(T.grass, 0x7fa65a, 120, 120, 4), -0.01);
  floor(-1.3, 10.8, 2.6, 12, tiled(T.stones, 0xb7b2a6, 2.6, 12, 1.6), 0.01);
  // plinth + steps
  box(24.4, FY - 0.03, 16.4, mats.plinth, 0, (FY - 0.03) / 2, -2); // top kept below the floor planes (no z-fighting)
  box(8.4, FY - 0.03, 3.8, mats.plinth, 0, (FY - 0.03) / 2, 7.9);
  for (let i = 0; i < 3; i++) box(3.2, FY / 3, 0.38, mats.plinth, 0, (FY / 3) * (i + 0.5), 10.95 - i * 0.38);
  // compound wall + padippura gate
  const cw = M(0xa0522d, T.laterite([4, 1]));
  const cwall = (x1: number, z1: number, x2: number, z2: number) => {
    const len = Math.hypot(x2 - x1, z2 - z1);
    box(len, 1.3, 0.35, cw, (x1 + x2) / 2, 0.65, (z1 + z2) / 2, -Math.atan2(z2 - z1, x2 - x1));
  };
  cwall(-20, 22, -2, 22); cwall(2, 22, 20, 22); cwall(-20, 22, -20, -16); cwall(20, 22, 20, -16); cwall(-20, -16, 20, -16);
  for (const s of [-1, 1]) { box(0.6, 2.6, 0.6, cw, s * 2.1, 1.3, 22); }
  box(4.8, 0.16, 0.9, mats.teak, 0, 2.7, 22);
  // gate leaves (open)
  for (const s of [-1, 1]) box(1.8, 1.4, 0.08, mats.teak, s * 2.6, 0.9, 22.9, s * 1.2);

  // well
  cyl(1.0, 1.0, 1.0, M(0xa0522d, T.laterite([3, 1])), -9, 0.5, 14, 20);
  cyl(0.85, 0.85, 1.02, M(0x1f3a4a), -9, 0.5, 14, 20);
  for (const s of [-1, 1]) box(0.12, 1.9, 0.12, mats.teak, -9 + s * 0.9, 1.9, 14);
  box(2, 0.12, 0.12, mats.teak, -9, 2.8, 14);
  cyl(0.18, 0.18, 0.2, mats.wood, -9, 2.65, 14).rotation.z = Math.PI / 2;
  hot(g.children[g.children.length - 1], "well", "well", "drop a coin in the well");

  // palms, banana, cycle, distant hills, sun, clouds
  const palms: [number, number, number][] = [[-14, 16, 10], [-17, 4, 11], [15, 15, 9.5], [17, -2, 11], [-16, -12, 10], [12, -14, 9], [7, 18, 8]];
  palms.forEach(([x, z, h], i) => {
    const a = item(P.palm(), h, x, 0, z, i * 0.7, 0x5f9b4b);
    const b = item(P.palm(), h, x, 0, z, i * 0.7 + Math.PI / 2, 0x5f9b4b);
    ticks.push((t) => { if (!a.userData.hovered && !b.userData.hovered) a.rotation.z = b.rotation.z = Math.sin(t * 0.6 + i) * 0.015; });
    hot(a, "palm", i, "shake the coconut tree");
    hot(b, "palm", i, "shake the coconut tree");
  });
  for (const [x, z] of [[-6, 18], [6, 12], [-12, 8], [11, 7]]) { item(P.banana(), 3, x, 0, z, 0.4, 0x6fae52); item(P.banana(), 3, x, 0, z, 0.4 + Math.PI / 2, 0x6fae52); }
  const cycle = item(P.cycle(), 1.05, 5.5, 0, 11.5, -0.5, 0x2f6fae);
  hot(cycle, "cycle", "cycle", "ring the bell");
  const hills = P.hills();
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const m = item(hills, 18, Math.sin(a) * 90, -2, Math.cos(a) * 90 - 10, a + Math.PI, 0x7aa36a);
    m.userData.noShadow = true;
  }
  item(P.sun(), 9, -40, 30, -70, 0.5, 0xffc94a);
  const clouds = [[-20, 26, -60], [10, 30, -70], [35, 24, -50], [-45, 22, -30]].map(([x, y, z]) => item(P.cloud(), 6, x, y, z, 0, 0xffffff));
  ticks.push((t) => clouds.forEach((c, i) => (c.position.x += Math.sin(t * 0.05 + i) * 0.004)));

  /* ───────── floors & ceilings ───────── */
  const planks = (w: number, d: number) => tiled(T.planks, 0xb07a4a, w, d, 3);
  floor(-12, 0, 24, 6, planks(24, 6));
  floor(-12, -10, 9, 10, planks(9, 10));
  floor(3, -10, 9, 10, planks(9, 10));
  floor(-3, -10, 6, 5, planks(6, 5));
  floor(6, -6, 6, 6, tiled(T.tiles, 0xe9e4da, 6, 6, 1.5), FY + 0.015);
  floor(-4, 6, 8, 3.6, tiled(T.tiles, 0xb85a3a, 8, 3.6, 1.2)); // red-oxide sit-out
  // sunken courtyard
  floor(-3, -5, 6, 5, tiled(T.stones, 0x9c968a, 6, 5, 1.5), FY - 0.3);
  for (const [w, d, x, z] of [[6, 0.3, 0, 0], [6, 0.3, 0, -5], [0.3, 5, -3, -2.5], [0.3, 5, 3, -2.5]] as const) box(w, 0.28, d, mats.plinth, x, FY - 0.16, z);
  const ceil = (x0: number, z0: number, w: number, d: number) => {
    const m = tiled(T.ceiling, 0x8a5a33, w, d, 2);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(x0 + w / 2, FY + H, z0 + d / 2);
    ceilings.add(mesh);
  };
  ceil(-12, 0, 24, 6); ceil(-12, -10, 9, 10); ceil(3, -10, 9, 10); ceil(-3, -10, 6, 5);

  /* ───────── walls ───────── */
  const D = 2.3; // door top
  wall(-12, 6, -4, 6, [[1.2, 3.6, 1.0, 2.5], [4.6, 7, 1.0, 2.5]]);
  wall(-4, 6, 4, 6, [[3.1, 4.9, 0, D]]);
  wall(4, 6, 12, 6, [[1.0, 3.4, 1.0, 2.5], [4.6, 7, 1.0, 2.5]]);
  wall(-12, -10, 12, -10);
  wall(-12, -10, -12, 6, [[11.3, 12.7, 1.0, 2.5]]);
  wall(12, -10, 12, 6, [[5.6, 7.6, 1.4, 2.6], [12.5, 14.5, 1.0, 2.5]]);
  wall(-6, -6, -6, 6, [[2.4, 4.4, 0, D]]); // living/veranda ↔ reading
  wall(6, -6, 6, 6, [[10.2, 11.8, 0, D]]); // dining ↔ living
  wall(-12, -6, -6, -6, [[1.8, 3.8, 0, D]]); // reading ↔ projects
  wall(-6, -6, 6, -6, [[5, 7, 0, D]]); // veranda ↔ projects
  wall(6, -6, 12, -6, [[2, 4, 0, D]]); // projects ↔ kitchen
  // windows (drawn) on outer openings
  const win = (x: number, z: number, ry: number, seed: number) => {
    const m = item(P.window(seed), 1.6, x, FY + 0.95, z, ry);
    return m;
  };
  win(-9.6, 6.0, 0, 1); win(-6.2, 6.0, 0, 2); win(6.2, 6.0, 0, 3); win(9.8, 6.0, 0, 4);
  win(12, 3.5, -Math.PI / 2, 9);
  win(12, -3.4, -Math.PI / 2, 7);
  win(-12, 2.0, Math.PI / 2, 8);
  // pillars on porch & courtyard
  const pillar = (x: number, z: number, y0 = FY, h = H) => { cyl(0.13, 0.15, h, mats.teak, x, y0 + h / 2, z, 12); box(0.4, 0.25, 0.4, mats.teak, x, y0 + 0.12, z); box(0.4, 0.2, 0.4, mats.teak, x, y0 + h - 0.1, z); };
  for (const x of [-3.8, -1.6, 1.6, 3.8]) pillar(x, 9.4);
  for (const [x, z] of [[-3, 0], [3, 0], [-3, -5], [3, -5]]) pillar(x, z);
  // porch benches (charupady)
  for (const s of [-1, 1]) {
    box(0.55, 0.08, 3.0, mats.teak, s * 3.7, FY + 0.5, 7.8);
    box(0.08, 0.6, 3.0, mats.teak, s * 3.96, FY + 0.9, 7.8);
    for (let k = 0; k < 7; k++) box(0.05, 0.55, 0.05, mats.teak, s * 3.96, FY + 0.88, 6.5 + k * 0.43);
    box(0.5, 0.5, 3.0, mats.teak, s * 3.72, FY + 0.25, 7.8);
  }
  // front door leaves
  for (const s of [-1, 1]) {
    const leaf = box(0.9, D, 0.08, mats.teak, s * 1.25, FY + D / 2, 5.55, s * -1.15);
    void leaf;
  }

  /* ───────── roof: Kerala nalukettu, sloping out to the eaves and in to the courtyard ───────── */
  const roofMat = inkify(new THREE.MeshStandardMaterial({ color: 0xb4532f, map: T.roof([1, 1]), side: THREE.DoubleSide, roughness: 0.8 }));
  roofMat.map!.repeat.set(0.5, 0.5);
  const quad = (pts: number[][]) => {
    const geo = new THREE.BufferGeometry();
    const v = [pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]].flat();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    const uv = [pts[0], pts[1], pts[2], pts[0], pts[2], pts[3]].flatMap((p) => [p[0] * 0.8, (p[2] + p[1] * 1.4) * 0.8]);
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, roofMat);
    m.castShadow = true;
    roof.add(m);
  };
  const eY = FY + H, rY = FY + H + 2.6, cY = FY + H + 0.9;
  const O = [-13.2, 7.2, 13.2, -11.2]; // eaves x0,z0,x1,z1
  const R = [-7.5, 3.2, 7.5, -8]; // ridge
  const I = [-3.1, 0.1, 3.1, -5.1]; // courtyard opening
  const ring = (a: number[], ay: number, b: number[], by: number) => {
    quad([[a[0], ay, a[1]], [a[2], ay, a[1]], [b[2], by, b[1]], [b[0], by, b[1]]]);
    quad([[a[2], ay, a[3]], [a[0], ay, a[3]], [b[0], by, b[3]], [b[2], by, b[3]]]);
    quad([[a[0], ay, a[3]], [a[0], ay, a[1]], [b[0], by, b[1]], [b[0], by, b[3]]]);
    quad([[a[2], ay, a[1]], [a[2], ay, a[3]], [b[2], by, b[3]], [b[2], by, b[1]]]);
  };
  ring(O, eY, R, rY);
  ring(I, cY, R, rY);
  // porch roof
  quad([[-4.8, eY - 0.35, 10.2], [4.8, eY - 0.35, 10.2], [4.8, eY + 1.1, 6.2], [-4.8, eY + 1.1, 6.2]]);
  // padippura gate roof
  quad([[-2.7, 2.75, 21.0], [2.7, 2.75, 21.0], [2.7, 3.55, 22], [-2.7, 3.55, 22]]);
  quad([[2.7, 2.75, 23.0], [-2.7, 2.75, 23.0], [-2.7, 3.55, 22], [2.7, 3.55, 22]]);
  // ridge finials
  for (const [x, z] of [[R[0], R[1]], [R[2], R[1]], [R[0], R[3]], [R[2], R[3]]]) cyl(0.06, 0.12, 0.7, mats.brass, x, rY + 0.3, z, 8, roof);

  /* ───────── SIT-OUT ───────── */
  item(P.nameplate(), 0.42, -2.1, FY + 1.6, 6.13, 0);
  // oonjal swing
  const swing = new THREE.Group();
  swing.position.set(-2.3, FY + H - 0.05, 7.7);
  g.add(swing);
  box(1.9, 0.07, 0.7, mats.teak, 0, -2.55, 0, 0, swing);
  box(1.9, 0.5, 0.05, mats.teak, 0, -2.28, -0.33, 0, swing);
  for (const sx of [-0.9, 0.9]) for (const sz of [-0.3, 0.3]) cyl(0.012, 0.012, 2.55, mats.steel, sx, -1.27, sz, 4, swing);
  const sign = item(P.swingSign(), 0.22, 0, -2.5, 0.37, 0, 0xffffff, swing);
  void sign;
  hot(swing, "swing", "swing", "give the oonjal a push");
  let swingV = 0, swingA = 0;
  ticks.push((t, dt) => { swingV += (-swingA * 4 - swingV * 0.35) * dt; swingA += swingV * dt; swing.rotation.x = swingA + Math.sin(t * 1.2) * 0.02; });
  // lamp
  const lampOff = P.lamp(false), lampOn = P.lamp(true);
  const lamp = item(lampOff, 0.85, 1.4, FY, 6.55, 0, 0xd4a640);
  hot(lamp, "lamp", "lamp", "light the nilavilakku");
  const lampLight = new THREE.PointLight(0xffb347, 0, 6, 1.5);
  lampLight.position.set(1.4, FY + 0.85, 6.8);
  g.add(lampLight);
  let lit = false;
  // cat
  const catSleep = P.cat(false), catAwake = P.cat(true);
  const cat = item(catSleep, 0.42, 2.6, FY, 8.6, -0.3, 0xe39a4c);
  hot(cat, "cat", "cat", "pet Kuttu the cat");
  for (const [x, z] of [[-3.2, 10.2], [3.2, 10.2], [-3.6, 6.4]]) item(P.pot(Math.round(x * 3 + z)), 0.95, x, z > 10 ? FY - 0.02 : FY, z, 0.3, 0xc0603a);
  item(P.hangingLamp(), 0.9, 0, FY + H - 0.9, 8.4, 0);

  /* ───────── LIVING ───────── */
  // bookshelf on west wall (skills)
  const shelfX = -5.7;
  // hollow shelf: back panel, two sides, top, and boards thick enough to read as solid lines at any distance
  box(0.04, 2.5, 3.6, M(0xf7f3ea), shelfX - 0.2, FY + 1.25, 3.6);
  for (const z of [1.83, 5.37]) box(0.44, 2.56, 0.07, mats.teak, shelfX, FY + 1.28, z);
  box(0.46, 0.08, 3.68, mats.teak, shelfX, FY + 2.56, 3.6);
  for (let k = 0; k < 4; k++) box(0.44, 0.07, 3.48, mats.teak, shelfX, FY + 0.14 + k * 0.72, 3.6);
  const bookColors = [0xc0392b, 0x2e86c1, 0x27ae60, 0xd68910, 0x8e44ad, 0x16a085, 0xcb4335, 0x2874a6, 0xb7950b, 0x6c3483, 0x117a65, 0xa04000];
  skills.forEach((s, i) => {
    const row = Math.floor(i / 4), col = i % 4;
    const z = 2.25 + col * 0.42 + row * 0.06 + (row % 2) * 0.9;
    const b = item(P.book(s.name, i), 0.6, shelfX + 0.1, FY + 0.18 + row * 0.72, z, Math.PI / 2, bookColors[i]);
    b.scale.set(1, 1, 1);
    b.userData.home = b.position.x;
    hot(b, "book", i, `read “${s.name}”`);
  });
  // books filler
  for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) box(0.3, 0.5 - (j % 2) * 0.08, 0.09, M(0xffffff), shelfX - 0.02, FY + 0.43 + k * 0.72 - (j % 2) * 0.04, 4.55 + j * 0.12);
  item(P.pot(7), 0.7, shelfX + 0.12, FY + 0.18 + 3 * 0.72, 4.8, Math.PI / 2, 0x5f9b4b);
  // tv wall
  box(0.1, 1.05, 1.8, mats.dark, 5.85, FY + 1.55, 2.6);
  const tvLines = [["My numbers", ...stats.map((s) => `${s.k}  ${s.v}`)], ["Repos on GitHub", `${events.length + archive.length} public`, `${events.length} this year`, `${archive.length} in the archive`]];
  const tvProps = tvLines.map((l) => P.tv(l));
  const tv = item(tvProps[0], 1.0, 5.78, FY + 1.03, 2.6, -Math.PI / 2);
  hot(tv, "tv", "tv", "change the channel");
  box(0.5, 0.45, 2.4, mats.teak, 5.65, FY + 0.22, 2.6);
  // sofa facing tv
  const sofa = new THREE.Group(); g.add(sofa); sofa.position.set(1.6, FY, 2.7);
  box(0.9, 0.42, 2.6, mats.sofa, 0, 0.21, 0, 0, sofa);
  box(0.25, 0.85, 2.6, mats.sofa, -0.35, 0.45, 0, 0, sofa);
  for (const s of [-1, 1]) box(0.9, 0.6, 0.22, mats.sofa, 0, 0.3, s * 1.3, 0, sofa);
  item(P.sofaCushion(), 0.5, -0.12, 0.42, -0.6, Math.PI / 2 - 0.2, 0xe0b04a, sofa);
  item(P.sofaCushion(), 0.5, -0.12, 0.42, 0.65, Math.PI / 2 + 0.2, 0xc0392b, sofa);
  // coffee table + rug
  floor(2.0, 1.4, 3.0, 2.6, inkify(new THREE.MeshStandardMaterial({ color: 0xd9c7a3, map: T.rug(), roughness: 1 })), FY + 0.025);
  box(1.0, 0.06, 1.4, mats.woodLight, 3.6, FY + 0.42, 2.7);
  for (const dx of [-0.4, 0.4]) for (const dz of [-0.6, 0.6]) box(0.05, 0.4, 0.05, mats.teak, 3.6 + dx, FY + 0.2, 2.7 + dz);
  item(P.mug(), 0.2, 3.5, FY + 0.45, 2.5, -Math.PI / 2, 0xffffff);
  item(P.fruit(), 0.24, 3.8, FY + 0.45, 2.15, -Math.PI / 2, 0xe67e22);
  // clock above door (real time)
  let clockProp = P.clock(new Date());
  const clock = item(clockProp, 0.6, 0, FY + 2.45, 5.88, Math.PI);
  hot(clock, "clock", "clock", "what time is it?");
  let lastMin = -1;
  ticks.push(() => {
    const d = new Date();
    if (d.getMinutes() !== lastMin) {
      lastMin = d.getMinutes();
      clockProp.tex.dispose();
      clockProp = P.clock(d);
      (clock.material as THREE.MeshStandardMaterial).map = clockProp.tex;
    }
  });
  // ceiling fan
  const fan = new THREE.Group(); fan.position.set(0, FY + H - 0.45, 3.4); g.add(fan);
  cyl(0.02, 0.02, 0.4, mats.dark, 0, 0.25, 0, 6, fan);
  cyl(0.16, 0.16, 0.12, mats.white, 0, 0, 0, 16, fan);
  for (let k = 0; k < 3; k++) { const b = box(0.7, 0.02, 0.14, mats.white, 0.42, 0, 0, 0, fan); b.geometry.translate(0, 0, 0); const piv = new THREE.Group(); piv.rotation.y = (k / 3) * Math.PI * 2; piv.add(b); fan.add(piv); }
  hot(fan, "fan", "fan", "switch the fan speed");
  let fanSpeed = 2.5;
  ticks.push((t, dt) => (fan.rotation.y += fanSpeed * dt));
  for (const [x, z] of [[-5.3, 1.5], [5.3, 5.4]]) item(P.pot(x * 10), 1.1, x, FY, z, 0.6, 0xc0603a);
  for (const x of [-9.6, -6.2, 6.2, 9.8]) item(P.curtain(), 1.7, x - 1.05, FY + 0.9, 5.86, Math.PI, 0xe6d7b8);

  /* ───────── NADUMUTTAM (courtyard) ───────── */
  const cyY = FY - 0.3;
  box(0.8, 0.5, 0.8, mats.plinth, 1.3, cyY + 0.25, -2.6);
  box(0.6, 0.4, 0.6, mats.white, 1.3, cyY + 0.7, -2.6);
  item(P.pot(11), 0.8, 1.3, cyY + 0.9, -2.6, 0.3, 0x5f9b4b);
  item(P.pot(11), 0.8, 1.3, cyY + 0.9, -2.6, 0.3 + Math.PI / 2, 0x5f9b4b);
  // pond with fish
  const pond = floor(-2.5, -3.6, 1.9, 2.2, inkify(new THREE.MeshStandardMaterial({ color: 0x4aa3c7, map: T.water([1, 1]), roughness: 0.2 })), cyY + 0.02);
  hot(pond, "pond", "pond", "feed the fish");
  const fishes = [0, 1, 2].map((k) => { const f = item(P.fish(), 0.22, -1.55, cyY + 0.04, -2.5, 0, [0xff7f2a, 0xffc04a, 0xff5a3a][k]); f.rotation.x = -Math.PI / 2; f.geometry.translate(0, -0.11, 0); return f; });
  let fishBoost = 0;
  ticks.push((t, dt) => {
    fishBoost = Math.max(0, fishBoost - dt);
    fishes.forEach((f, k) => {
      const a = t * (0.6 + k * 0.17 + fishBoost * 1.5) + k * 2.1;
      f.position.set(-1.55 + Math.cos(a) * 0.55, cyY + 0.04, -2.5 + Math.sin(a) * 0.7);
      f.rotation.z = -a - Math.PI / 2;
    });
  });
  // rain (ink streaks) – toggled from UI
  const RAIN = 700;
  const rp = new Float32Array(RAIN * 6);
  for (let i = 0; i < RAIN; i++) { const x = -3 + Math.random() * 6, z = -5 + Math.random() * 5, y = cyY + Math.random() * 9; rp.set([x, y, z, x - 0.02, y + 0.35, z], i * 6); }
  const rg = new THREE.BufferGeometry(); rg.setAttribute("position", new THREE.BufferAttribute(rp, 3));
  const rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0x3a4a5a, transparent: true, opacity: 0.7 }));
  rain.visible = false;
  rain.userData.noInk = true;
  g.add(rain);
  ticks.push((t, dt) => {
    if (!rain.visible) return;
    const a = rg.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < RAIN; i++) {
      let y = a.getY(i * 2) - dt * 9;
      if (y < cyY) y += 9;
      a.setY(i * 2, y); a.setY(i * 2 + 1, y + 0.35);
    }
    a.needsUpdate = true;
  });
  // veranda bits: brass bell, planters, a pinned notice
  for (const [x, z] of [[-5.4, -5.4], [5.4, -5.4], [-5.4, 0.4], [5.4, 0.4]]) item(P.pot(x + z), 0.9, x, FY, z, 0.8, 0xc0603a);

  /* ───────── READING ROOM (frames = about) ───────── */
  const framePos: [number, number, number][] = [[-11.88, -3.4, Math.PI / 2], [-11.88, -0.6, Math.PI / 2], [-11.88, 4.4, Math.PI / 2], [-10.4, 5.88, Math.PI], [-7.6, 5.88, Math.PI], [-6.12, 0.6, -Math.PI / 2]];
  const frameColors = [0xf1e3c6, 0xd5ead2, 0xd0dcef, 0xe7d3ef, 0xf3d6c8, 0xeeeeee];
  frames.forEach((f, i) => {
    const [x, z, ry] = framePos[i];
    const m = item(P.frame(f.kind, f.title), 1.3, x, FY + 1.0, z, ry, frameColors[i]);
    hot(m, "frame", i, `look at “${f.title}”`);
  });
  // desk + laptop + chair + armchair + lamp
  box(1.6, 0.06, 0.8, mats.woodLight, -8.4, FY + 0.76, 4.9);
  for (const dx of [-0.75, 0.75]) for (const dz of [-0.35, 0.35]) box(0.05, 0.76, 0.05, mats.teak, -8.4 + dx, FY + 0.38, 4.9 + dz);
  item(P.laptop(), 0.42, -8.4, FY + 0.79, 4.85, Math.PI, 0xffffff);
  item(P.mug(), 0.16, -7.85, FY + 0.79, 4.7, Math.PI, 0xffffff);
  box(0.5, 0.06, 0.5, mats.teak, -8.4, FY + 0.48, 4.1);
  box(0.5, 0.6, 0.05, mats.teak, -8.4, FY + 0.8, 3.86);
  for (const dx of [-0.22, 0.22]) for (const dz of [-0.22, 0.22]) box(0.04, 0.48, 0.04, mats.teak, -8.4 + dx, FY + 0.24, 4.1 + dz);
  const arm = new THREE.Group(); arm.position.set(-10.6, FY, -2.0); arm.rotation.y = 0.6; g.add(arm);
  box(0.9, 0.42, 0.9, mats.sofa, 0, 0.21, 0, 0, arm); box(0.9, 0.7, 0.2, mats.sofa, 0, 0.6, -0.4, 0, arm);
  for (const s of [-1, 1]) box(0.18, 0.55, 0.9, mats.sofa, s * 0.45, 0.35, 0, 0, arm);
  floor(-11.2, -4.2, 3.4, 3.4, inkify(new THREE.MeshStandardMaterial({ color: 0xc7a1a1, map: T.rug(), roughness: 1 })), FY + 0.025);
  cyl(0.02, 0.02, 1.6, mats.dark, -11.3, FY + 0.8, -0.9, 6);
  cyl(0.18, 0.28, 0.3, mats.white, -11.3, FY + 1.7, -0.9, 14);
  item(P.pot(23), 1.2, -11.4, FY, 5.4, 0.2, 0x5f9b4b);

  /* ───────── PROJECTS HALL (github timeline on a clothesline) ───────── */
  const n = events.length;
  const cardX = (i: number) => (n <= 1 ? 0 : -9.6 + (i * 19.2) / (n - 1));
  const lineY = FY + 2.3, lineZ = -9.55;
  const ropePts: THREE.Vector3[] = [];
  for (let k = 0; k <= 80; k++) { const x = -11.6 + (k / 80) * 23.2; const seg = ((x + 11.6) % 3.3) / 3.3; ropePts.push(new THREE.Vector3(x, lineY - Math.sin(seg * Math.PI) * 0.12, lineZ)); }
  const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ropePts), 160, 0.012, 5), M(0x8a6a4a));
  g.add(rope);
  const fmt = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
  const cards: THREE.Mesh[] = [];
  const cardTint = [0xfff4c2, 0xd7f0ff, 0xe3ffd9, 0xffe0e6, 0xeee0ff, 0xfff0dc, 0xdcfff6, 0xffffff];
  events.forEach((e, i) => {
    const x = cardX(i);
    const c = item(P.card(i, e.name, e.description, e.language, fmt(e.created)), 1.15, x, lineY - 1.22, lineZ + 0.03, 0, cardTint[i % cardTint.length]);
    c.geometry.translate(0, -0.0, 0);
    c.rotation.z = (Math.sin(i * 7.3) * 0.06);
    c.userData.baseRot = c.rotation.z;
    cards.push(c);
    hot(c, "card", i, `open ${e.name}`);
    // year tag on the wall when the year changes
    const y = new Date(e.created).getUTCFullYear();
    const prev = i ? new Date(events[i - 1].created).getUTCFullYear() : -1;
    if (y !== prev) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(String(y)), transparent: true, depthWrite: false }));
      s.position.set(x - 0.6, FY + 3.0, lineZ + 0.1);
      s.scale.set(0.9, 0.26, 1);
      g.add(s);
    }
  });
  ticks.push((t) => cards.forEach((c, i) => { if (!c.userData.hovered) c.rotation.z = c.userData.baseRot + Math.sin(t * 1.3 + i) * 0.02; }));
  floor(-11.6, -8.5, 23.2, 1.2, inkify(new THREE.MeshStandardMaterial({ color: 0x9c3b3b, map: T.rug(), roughness: 1 })), FY + 0.025);
  for (const x of [-11.4, 11.4]) item(P.pot(x), 1.1, x, FY, -6.6, 0.4, 0xc0603a);
  item(P.hangingLamp(), 0.8, -4, FY + H - 0.8, -8, 0); item(P.hangingLamp(), 0.8, 4, FY + H - 0.8, -8, 0);

  /* ───────── the archive trunk (projects before 2026) ───────── */
  const trunk = new THREE.Group();
  trunk.position.set(-10.75, FY, -9.35);
  g.add(trunk);
  const tw = 1.15, td = 0.62, th = 0.55;
  box(tw, th, td, mats.teak, 0, th / 2, 0, 0, trunk);
  box(tw + 0.04, 0.06, td + 0.04, mats.teak, 0, 0.03, 0, 0, trunk); // plinth rim
  for (const x of [-tw / 2 + 0.12, tw / 2 - 0.12]) box(0.06, th + 0.01, td + 0.015, mats.brass, x, th / 2, 0, 0, trunk); // straps
  for (const s of [-1, 1]) cyl(0.035, 0.035, 0.22, mats.brass, s * (tw / 2 + 0.02), th * 0.62, 0, 8, trunk).rotation.x = Math.PI / 2; // handles
  item(P.tag("ARCHIVE", `${archive.length} projects · before 2026`), 0.24, 0, 0.17, td / 2 + 0.012, 0, 0xf5e6c8, trunk);
  item(P.papers(), 0.3, 0, th - 0.18, -0.02, 0, 0xffffff, trunk);
  const lid = new THREE.Group();
  lid.position.set(0, th, -td / 2); // hinge along the back edge
  trunk.add(lid);
  box(tw + 0.02, 0.12, td + 0.02, mats.teak, 0, 0.06, td / 2, 0, lid);
  box(tw - 0.1, 0.05, td - 0.12, mats.teak, 0, 0.14, td / 2, 0, lid);
  for (const x of [-tw / 2 + 0.12, tw / 2 - 0.12]) box(0.06, 0.13, td + 0.035, mats.brass, x, 0.065, td / 2, 0, lid);
  box(0.12, 0.1, 0.03, mats.brass, 0, -0.02, td + 0.015, 0, lid); // latch
  hot(trunk, "archive", "archive", `open the archive (${archive.length} older projects)`);
  let trunkOpen = false, lidA = 0;
  ticks.push((t, dt) => {
    const target = trunkOpen ? 1.45 : trunk.userData.hovered ? 0.38 + Math.sin(t * 6) * 0.03 : 0;
    lidA += (target - lidA) * Math.min(1, dt * 6);
    lid.rotation.x = -lidA;
  });
  item(P.pot(41), 0.9, -11.6, FY, -8.2, 0.5, 0x5f9b4b);

  /* ───────── KITCHEN ───────── */
  box(0.65, 0.9, 5.4, mats.counter, 11.6, FY + 0.45, -3.2);
  box(0.66, 0.04, 5.42, M(0x2a2a2a), 11.6, FY + 0.92, -3.2);
  box(0.4, 0.7, 5.4, mats.woodLight, 11.78, FY + 2.35, -3.2);
  item(P.shelfJars(), 0.5, 11.86, FY + 1.35, -4.6, -Math.PI / 2, 0xd9a35a);
  const kettle = item(P.kettle(), 0.32, 11.5, FY + 0.94, -1.4, -Math.PI / 2, 0x9aa3ad);
  hot(kettle, "kettle", "kettle", "brew some chai");
  item(P.cooker(), 0.36, 11.5, FY + 0.94, -2.2, -Math.PI / 2, 0xc7ccd2);
  // island
  box(1.0, 0.9, 2.4, mats.counter, 8.6, FY + 0.45, -2.8);
  item(P.fruit(), 0.3, 8.6, FY + 0.9, -2.4, -Math.PI / 2, 0xf1c40f);
  item(P.mug(), 0.18, 8.5, FY + 0.9, -3.4, Math.PI / 2, 0xffffff);
  // fridge with magnets
  box(0.8, 1.9, 0.75, M(0xe8ebee), 6.55, FY + 0.95, -5.4);
  magnets.forEach((t, i) => {
    const m = item(P.magnet(t, i), 0.09, 6.96, FY + 0.95 + (i % 4) * 0.2, -5.6 + Math.floor(i / 4) * 0.34, Math.PI / 2, [0xe74c3c, 0x3498db, 0xf1c40f, 0x2ecc71][i % 4]);
    hot(m, "magnet", t, t);
  });
  // "now cooking" menu board
  const latest = [...events].sort((a, b) => +new Date(b.pushed) - +new Date(a.pushed))[0];
  let chai = 0;
  ticks.push((t, dt) => (chai = Math.max(0, chai - dt * 0.25)));
  const menu = item(P.tv(["Now cooking", latest?.name ?? "something", latest ? `last push ${fmt(latest.pushed)}` : ""]), 0.75, 6.12, FY + 1.35, -2.2, Math.PI / 2, 0xffffff);
  hot(menu, "menu", latest?.name ?? "", "see what's cooking");

  /* ───────── DINING (contact) ───────── */
  const tx = 9, tz = 3, tY = FY + 0.78;
  box(1.3, 0.06, 3.6, mats.teak, tx, tY, tz);
  for (const dx of [-0.55, 0.55]) for (const dz of [-1.6, 1.6]) box(0.07, 0.78, 0.07, mats.teak, tx + dx, FY + 0.39, tz + dz);
  box(0.5, 0.01, 3.5, M(0xb03a2e, T.fabric([1, 6])), tx, tY + 0.035, tz);
  for (let k = 0; k < 3; k++) for (const s of [-1, 1]) {
    const cz = tz - 1.2 + k * 1.2, cx = tx + s * 0.95;
    box(0.45, 0.05, 0.45, mats.teak, cx, FY + 0.46, cz);
    box(0.05, 0.6, 0.45, mats.teak, cx + s * 0.22, FY + 0.78, cz);
    for (const dx of [-0.2, 0.2]) for (const dz of [-0.2, 0.2]) box(0.04, 0.46, 0.04, mats.teak, cx + dx, FY + 0.23, cz + dz);
  }
  for (const z of [2.0, 4.0]) item(P.hangingLamp(), 0.75, tx, FY + H - 0.75, z, Math.PI / 2);
  box(0.45, 0.85, 2.2, mats.teak, 11.7, FY + 0.43, 3.2);
  item(P.fruit(), 0.3, 11.7, FY + 0.86, 2.6, -Math.PI / 2, 0xe67e22);
  item(P.pot(31), 1.0, 11.4, FY, 5.4, 0.4, 0x5f9b4b);
  const dishList: Dish[] = [];
  dishes.forEach((d, i) => {
    const z = tz - 1.5 + i * (3.0 / Math.max(1, dishes.length - 1)), x = tx + (i % 2 ? 0.28 : -0.28);
    const grp = new THREE.Group(); grp.position.set(x, tY + 0.04, z); g.add(grp);
    cyl(0.22, 0.17, 0.03, mats.white, 0, 0.015, 0, 24, grp);
    const pl = item(P.plate(d.glyph), 0.34, 0, 0.035, 0, 0, d.color, grp);
    pl.rotation.x = -Math.PI / 2; pl.geometry.translate(0, -0.17, 0);
    const lid = new THREE.Group(); grp.add(lid);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M(0xd9dde2, undefined, { metalness: 0.8, roughness: 0.25 }));
    lid.add(dome);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), mats.brass); knob.position.y = 0.21; lid.add(knob);
    const lab = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(d.label, d.handle.length > 22 ? d.handle.slice(0, 21) + "…" : d.handle), transparent: true, depthWrite: false }));
    lab.position.set(0, 0.52, 0); lab.scale.set(0.62, 0.18, 1); grp.add(lab);
    hot(grp, "dish", d.id, `open ${d.label}`);
    lab.material.opacity = 0;
    dishList.push({ id: d.id, lid, reveal: pl, open: 0, target: 0, lab });
  });
  ticks.push((t, dt) => dishList.forEach((d) => {
    d.open += (d.target - d.open) * Math.min(1, dt * 7);
    const o = d.lab.material.opacity;
    d.lab.material.opacity = o + ((d.target > 0.01 ? 1 : 0) - o) * Math.min(1, dt * 10);
    d.lab.visible = d.lab.material.opacity > 0.02;
    d.lid.position.y = d.open * 0.32;
    d.lid.position.z = -d.open * 0.16;
    d.lid.rotation.x = -d.open * 0.9;
  }));

  /* ───────── life: birds, butterfly, kettle steam ───────── */
  const birds = [0, 1, 2, 3, 4].map(() => item(P.bird(), 0.5, 0, 14, 0, 0, 0x333333));
  ticks.push((t, dt, cam) => birds.forEach((b, i) => {
    const a = t * 0.16 + i * 0.22;
    b.position.set(Math.cos(a) * (20 + i * 1.4), 13 + Math.sin(t * 0.7 + i) * 0.8 + i * 0.4, 6 + Math.sin(a) * (18 + i));
    b.quaternion.copy(cam.quaternion);
    b.scale.set(1, 0.45 + 0.55 * Math.abs(Math.sin(t * 5 + i * 1.7)), 1);
  }));
  const cyc = FY - 0.3;
  const fly = item(P.butterfly(), 0.28, 1.3, cyc + 1.4, -2.6, 0, 0xffb020);
  ticks.push((t, dt, cam) => {
    fly.position.set(1.3 + Math.sin(t * 0.7) * 1.3, cyc + 1.3 + Math.sin(t * 1.9) * 0.35, -2.6 + Math.sin(t * 0.43 + 1) * 1.2);
    fly.quaternion.copy(cam.quaternion);
    fly.scale.set(0.2 + 0.8 * Math.abs(Math.sin(t * 13)), 1, 1);
  });
  const steam = [0, 1, 2].map(() => {
    const s = item(P.steam(), 0.32, 11.5, FY + 1.25, -1.4, 0, 0xffffff);
    const m = s.material as THREE.MeshStandardMaterial;
    m.alphaTest = 0.02; m.depthWrite = false;
    s.userData.noInk = true;
    return s;
  });
  ticks.push((t, dt, cam) => steam.forEach((s, i) => {
    const ph = (t * (0.35 + chai * 0.9) + i / 3) % 1;
    s.position.y = FY + 1.22 + ph * 0.55;
    s.position.x = 11.5 - ph * 0.08;
    s.rotation.set(0, Math.atan2(cam.position.x - s.position.x, cam.position.z - s.position.z), Math.sin(t + i) * 0.2);
    (s.material as THREE.MeshStandardMaterial).opacity = Math.sin(ph * Math.PI) * 0.9;
  }));

  /* ───────── night: glows, stars, fireflies (rendered as a depth-tested overlay) ───────── */
  const spots: [number, number, number, number, number, number][] = [
    // x, y, z, size, colour, kind(0 glow / 1 sparkle)
    [0, FY + H - 0.75, 8.4, 2.6, 0xffb75a, 0], [1.4, FY + 0.95, 6.75, 1.4, 0xffc46a, 0],
    [-2.1, 3.0, 22.3, 2.0, 0xffb75a, 0], [2.1, 3.0, 22.3, 2.0, 0xffb75a, 0],
    [-9.6, FY + 1.75, 6.35, 2.6, 0xffc070, 0], [-6.2, FY + 1.75, 6.35, 2.6, 0xffc070, 0], [6.2, FY + 1.75, 6.35, 2.6, 0xffc070, 0], [9.8, FY + 1.75, 6.35, 2.6, 0xffc070, 0],
    [5.65, FY + 1.55, 2.6, 1.8, 0x8fb0ff, 0], [-11.3, FY + 1.75, -0.9, 2.4, 0xffc070, 0], [-8.4, FY + 1.0, 4.75, 1.0, 0x9fc0ff, 0],
    [-4, FY + H - 0.7, -8, 2.6, 0xffb75a, 0], [4, FY + H - 0.7, -8, 2.6, 0xffb75a, 0],
    [9, FY + H - 0.7, 2, 2.6, 0xffb75a, 0], [9, FY + H - 0.7, 4, 2.6, 0xffb75a, 0], [11.3, FY + 2.0, -3.2, 2.0, 0xffd090, 0],
    [1.3, cyc + 1.05, -2.25, 1.0, 0xffc46a, 0], [-40, 42, -90, 26, 0xdfe8ff, 0],
  ];
  const NF = 46, NS = 320;
  const total = spots.length + NF + NS;
  const fp = new Float32Array(total * 3), fs = new Float32Array(total), fc = new Float32Array(total * 3), fk = new Float32Array(total), fseed = new Float32Array(total);
  const col = new THREE.Color();
  let q = 0;
  for (const [x, y, z, s, c, k] of spots) { fp.set([x, y, z], q * 3); fs[q] = s; col.set(c); fc.set([col.r, col.g, col.b], q * 3); fk[q] = k; fseed[q] = Math.random(); q++; }
  const flyBase: THREE.Vector3[] = [];
  for (let i = 0; i < NF; i++) {
    const inCourt = i < 10;
    const v = inCourt ? new THREE.Vector3(-2.5 + Math.random() * 5, cyc + 0.6 + Math.random() * 1.6, -4.5 + Math.random() * 4) : new THREE.Vector3((Math.random() - 0.5) * 34, 0.5 + Math.random() * 2.2, 8 + Math.random() * 13);
    flyBase.push(v);
    fp.set([v.x, v.y, v.z], q * 3); fs[q] = 0.35; col.set(0xd8ff7a); fc.set([col.r, col.g, col.b], q * 3); fk[q] = 1; fseed[q] = Math.random(); q++;
  }
  for (let i = 0; i < NS; i++) {
    const th = Math.random() * Math.PI * 2, ph = Math.random() * 1.25;
    fp.set([Math.cos(th) * Math.sin(ph) * 160, 18 + Math.cos(ph) * 120, Math.sin(th) * Math.sin(ph) * 160], q * 3);
    fs[q] = 1.2 + Math.random() * 1.6; fc.set([1, 1, 1], q * 3); fk[q] = 1; fseed[q] = Math.random(); q++;
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute("position", new THREE.BufferAttribute(fp, 3));
  fg.setAttribute("aSize", new THREE.BufferAttribute(fs, 1));
  fg.setAttribute("aColor", new THREE.BufferAttribute(fc, 3));
  fg.setAttribute("aKind", new THREE.BufferAttribute(fk, 1));
  fg.setAttribute("aSeed", new THREE.BufferAttribute(fseed, 1));
  const fx = new THREE.Points(fg, new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uScale: { value: 400 }, uNight: { value: 0 }, uT: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute float aSize; attribute vec3 aColor; attribute float aKind; attribute float aSeed;
      uniform float uScale, uT; varying vec3 vC; varying float vK, vF;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position,1.0);
        gl_Position = projectionMatrix * mv;
        vC = aColor; vK = aKind;
        vF = aKind > 0.5 ? 0.45 + 0.55*sin(uT*(2.0+aSeed*3.0) + aSeed*40.0) : 0.9 + 0.1*sin(uT*7.0 + aSeed*20.0);
        gl_PointSize = min(aSize * uScale / -mv.z, 512.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDepth; uniform vec2 uRes; uniform float uNight; varying vec3 vC; varying float vK, vF;
      void main(){
        if (gl_FragCoord.z > texture2D(tDepth, gl_FragCoord.xy / uRes).r + 0.00002) discard;
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = vK > 0.5 ? smoothstep(1.0, 0.15, d) : exp(-d*d*3.5) * 0.8;
        gl_FragColor = vec4(vC * a * vF * uNight, 1.0);
      }`,
  }));
  fx.frustumCulled = false;
  ticks.push((t) => {
    const a = fg.attributes.position as THREE.BufferAttribute;
    flyBase.forEach((b, i) => {
      const k = spots.length + i;
      a.setXYZ(k, b.x + Math.sin(t * 0.4 + i) * 0.6, b.y + Math.sin(t * 0.9 + i * 2) * 0.3, b.z + Math.cos(t * 0.35 + i) * 0.6);
    });
    a.needsUpdate = true;
    (fx.material as THREE.ShaderMaterial).uniforms.uT.value = t;
  });
  const nightLights = ([[0, FY + H - 0.9, 8.4], [9, FY + 2.5, 3], [-11, FY + 1.7, -0.9], [0, FY + 2.5, -8]] as const).map(([x, y, z]) => {
    const l = new THREE.PointLight(0xffb060, 0, 9, 1.4); l.position.set(x, y, z); g.add(l); return l;
  });

  /* ───────── fun + live props ───────── */
  const today = new Date();
  const mk = (pr: Prop, hgt: number, x: number, y: number, z: number, ry: number, col: number, kind: HotKind, id: string, hint: string) => {
    const m = item(pr, hgt, x, y, z, ry, col);
    hot(m, kind, id, hint);
    return m;
  };
  const radio = mk(P.radio(), 0.28, 5.62, FY + 0.45, 3.45, -Math.PI / 2, 0xc2502e, "radio", "radio", "tune the radio (music)");
  const lightSwitch = mk(P.switchboard(false), 0.17, 1.45, FY + 1.05, 5.88, Math.PI, 0xffffff, "switch", "switch", "flip the lights (night)");
  mk(P.bell(), 0.13, 1.25, FY + 1.4, 6.13, 0, 0xffd84d, "bell", "bell", "ring the doorbell");
  const guitar = mk(P.guitar(), 1.12, -6.17, FY + 0.03, 3.35, -Math.PI / 2, 0xb5651d, "guitar", "guitar", "strum the guitar");
  guitar.rotation.z = 0.1; guitar.userData.baseRot = 0.1;
  ticks.push((t, dt) => { const s = guitar.userData.strum ?? 0; if (s > 0) { guitar.userData.strum = Math.max(0, s - dt * 1.2); guitar.rotation.z = 0.1 + Math.sin(t * 38) * 0.025 * s; } });
  const fmtDay = (d: Date) => [d.getDate(), d.toLocaleDateString("en-US", { month: "short" }), d.toLocaleDateString("en-US", { weekday: "long" })] as const;
  const calendar = mk(P.calendar(...fmtDay(today)), 0.42, 6.12, FY + 1.3, -0.85, Math.PI / 2, 0xffffff, "calendar", "calendar", "tear off a page");
  const news = item(P.newspaper("Fresh commits loading…", "", today.toDateString()), 0.42, 3.62, FY + 0.452, 3.0, 0, 0xf3ecd9);
  news.geometry.translate(0, -0.21, 0);
  news.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  hot(news, "news", "news", "read The Daily Commit");
  const mailbox = mk(P.mailbox(0), 1.25, 3.5, 0, 22.45, 0, 0xffffff, "mailbox", "mailbox", "check the mailbox");
  const swapMap = (m: THREE.Mesh, pr: Prop) => { (m.material as THREE.MeshStandardMaterial).map = pr.tex; };
  // coconuts: tap a palm and one drops, bounces and rolls to a stop
  const coconutMat = M(0x6b4a2a);
  const coconuts: { m: THREE.Mesh; v: THREE.Vector3; rest: boolean }[] = [];
  ticks.push((t, dt) => {
    for (const c of coconuts) {
      if (c.rest) continue;
      c.v.y -= 9.8 * dt;
      c.m.position.addScaledVector(c.v, dt);
      c.m.rotation.x += c.v.z * dt * 4; c.m.rotation.z -= c.v.x * dt * 4;
      if (c.m.position.y < 0.16) {
        c.m.position.y = 0.16;
        c.v.y = Math.abs(c.v.y) > 1.2 ? -c.v.y * 0.35 : 0;
        c.v.x *= 0.7; c.v.z *= 0.7;
        if (c.v.length() < 0.05) c.rest = true;
      }
    }
  });

  /* ───────── finale room labels (isometric floor-plan view) ───────── */
  for (const r of ROOMS) {
    if (r.id === "yard") continue;
    const [x0, z0, w, d] = r.rect;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex(r.name), transparent: true, depthWrite: false, depthTest: false }));
    s.position.set(x0 + w / 2, FY + 3.9, z0 + d / 2);
    s.scale.set(2.6, 0.75, 1);
    s.renderOrder = 10;
    s.userData.room = r.id;
    finale.add(s);
    hots.push({ obj: s, kind: "room", id: r.id, hint: `go to ${r.name}`, mats: [] });
  }

  // shadows off for big background items
  g.traverse((o) => { if (o.userData.noShadow) o.castShadow = false; });

  return {
    group: g, roof, ceilings, finale, hots, dishes: dishList, rain, cardX,
    toggleLamp() { lit = !lit; (lamp.material as THREE.MeshStandardMaterial).map = (lit ? lampOn : lampOff).tex; lampLight.intensity = lit ? 6 : 0; return lit; },
    wakeCat() { (cat.material as THREE.MeshStandardMaterial).map = catAwake.tex; window.setTimeout(() => ((cat.material as THREE.MeshStandardMaterial).map = catSleep.tex), 2600); },
    pushSwing() { swingV += 0.9; },
    fanToggle() { fanSpeed = fanSpeed > 4 ? 0 : fanSpeed + 2.5; return fanSpeed; },
    tvNext() { const m = tv.material as THREE.MeshStandardMaterial; m.map = m.map === tvProps[0].tex ? tvProps[1].tex : tvProps[0].tex; },
    feedFish() { fishBoost = 3; },
    setTrunk(open: boolean) { trunkOpen = open; },
    brewChai() { chai = 1; },
    setSwitch(on: boolean) { swapMap(lightSwitch, P.switchboard(on)); },
    dropCoconut(i: number) {
      const [x, z, hgt] = palms[i] ?? palms[0];
      let c = coconuts.length >= 14 ? coconuts.shift()! : null;
      if (!c) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), coconutMat); m.castShadow = true; g.add(m); c = { m, v: new THREE.Vector3(), rest: false }; }
      c.m.position.set(x + (Math.random() - 0.5) * 0.6, hgt * 0.68, z + (Math.random() - 0.5) * 0.6);
      c.v.set((Math.random() - 0.5) * 2, 0, (Math.random() - 0.5) * 2);
      c.rest = false;
      coconuts.push(c);
    },
    tearCalendar() {
      const d = new Date(Date.now() + 864e5 * (1 + Math.floor(Math.random() * 3)));
      swapMap(calendar, P.calendar(...fmtDay(d)));
      window.setTimeout(() => swapMap(calendar, P.calendar(...fmtDay(new Date()))), 2200);
    },
    strum() { guitar.rotation.z = 0.1; guitar.userData.strum = 1; },
    radio,
    /** called whenever /api/live refreshes */
    setLive(d: { commits: { repo: string; msg: string; at: string }[]; stars: number; weather: { local: string } | null }) {
      const c = d.commits[0];
      const ago = (iso: string) => { const m = Math.max(1, Math.round((Date.now() - +new Date(iso)) / 60000)); return m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`; };
      if (c) {
        swapMap(news, P.newspaper(`“${c.msg}”`, `in ${c.repo} · ${ago(c.at)}`, new Date().toDateString()));
        swapMap(menu, P.tv(["Now cooking", c.repo, ago(c.at)]));
      }
      swapMap(mailbox, P.mailbox(d.stars));
      if (d.weather) { const k = new Date(d.weather.local); if (!isNaN(+k)) swapMap(calendar, P.calendar(...fmtDay(k))); }
    },
    fx,
    setNight(n: number) {
      (fx.material as THREE.ShaderMaterial).uniforms.uNight.value = n;
      nightLights.forEach((l) => (l.intensity = n * 9));
      if (n > 0.6 && !lit) this.toggleLamp(); // evening lamp, Kerala style
    },
    tick(t: number, dt: number, cam: THREE.Camera) { ticks.forEach((f) => f(t, dt, cam)); },
  };
}
export type House = ReturnType<typeof buildHouse>;
