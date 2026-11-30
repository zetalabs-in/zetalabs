import * as THREE from "three";
import { buildHouse, inkU, FY, type House, type Hot } from "./house";
import type { ChronicleEvent } from "@/lib/github-timeline";

export const FINALE = 0.86; // scroll fraction where the walk ends and the floor-plan reveal begins
export type RoomId = "yard" | "porch" | "living" | "courtyard" | "reading" | "projects" | "kitchen" | "dining" | "plan";

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const E = FY + 1.6; // eye height

export interface Frame { room: RoomId; card: number; mix: number; finale: number; x: number; z: number; yaw: number }

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(64, 1, 0.2, 300); // tighter near/far = more depth precision, less floor flicker
  house: House;
  keys: { p: THREE.Vector3; l: THREE.Vector3; room: RoomId; card?: number }[] = [];
  posCurve: THREE.CatmullRomCurve3;
  lookCurve: THREE.CatmullRomCurve3;
  ranges: Record<string, [number, number]> = {};
  cardP: number[] = [];
  hemi = new THREE.HemisphereLight(0xffffff, 0xb9a88f, 1.5);
  sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
  ray = new THREE.Raycaster();
  hover: Hot | null = null;
  hl = new Map<Hot, number>();
  private pos = new THREE.Vector3();
  private look = new THREE.Vector3();
  private lastPos = new THREE.Vector3();
  private walked = 0;
  private hotByObj = new Map<THREE.Object3D, Hot>();
  userColour = 0;
  night = 0;
  lookRange = 1; // 1 = mouse parallax; touch drag-look can push further
  private bgInk = new THREE.Color(0xffffff);
  private bgCol = new THREE.Color(0x9da2a6);

  constructor(public events: ChronicleEvent[], archive: ChronicleEvent[] = []) {
    this.scene.background = new THREE.Color(0xffffff);
    this.scene.add(this.hemi, this.sun);
    this.sun.position.set(18, 30, 16);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const sc = this.sun.shadow.camera;
    sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 90;
    this.sun.shadow.bias = -0.0008;
    this.house = buildHouse(this.scene, events, archive);
    this.house.hots.forEach((h) => this.hotByObj.set(h.obj, h));

    const K = (p: THREE.Vector3, l: THREE.Vector3, room: RoomId) => this.keys.push({ p, l, room });
    // yard → sit-out
    K(V(0, E + 0.6, 36), V(0, 3.6, 6), "yard");
    K(V(0, E + 0.2, 26), V(0, 3.2, 6), "yard");
    K(V(0.6, E, 17), V(-1, 2.6, 6), "yard");
    K(V(0, E, 11.6), V(0, 2.4, 6), "porch");
    K(V(0.6, E, 8.6), V(-2.4, 1.4, 7.6), "porch");
    K(V(0.4, E, 7.4), V(-0.4, 1.5, 6), "porch");
    // living
    K(V(0, E, 5.2), V(0, 1.9, 1), "living");
    K(V(-1.2, E, 3.8), V(-6, 1.6, 3.6), "living");
    K(V(-3.4, E - 0.1, 3.6), V(-6, 1.35, 3.6), "living");
    K(V(-0.6, E, 3.0), V(6, 1.6, 2.6), "living");
    // courtyard
    K(V(0, E, 1.6), V(0, 0.4, -2.6), "courtyard");
    K(V(-1.7, E, 0.9), V(0.6, 0.5, -2.8), "courtyard");
    K(V(-4.6, E, -2.4), V(-9, 1.8, -2.6), "courtyard");
    // reading room
    K(V(-8.2, E, -1.4), V(-12, 1.9, -1.6), "reading");
    K(V(-8.4, E, 1.2), V(-12, 1.9, 3.4), "reading");
    K(V(-8.8, E, 2.0), V(-9, 1.8, 6), "reading");
    K(V(-8.0, E, 0.4), V(-6, 1.9, 0.6), "reading");
    K(V(-9.0, E, -3.6), V(-9.2, 1.6, -8), "reading");
    // projects hall – the archive trunk, then one stop per card
    K(V(-9.3, E, -7.4), V(-10.9, 0.95, -9.4), "projects");
    K(V(-9.2, E, -7.3), V(-7, 2.0, -9.5), "projects");
    events.forEach((_, i) => {
      const x = this.house.cardX(i);
      K(V(x - 1.1, E, -6.9), V(x + 0.4, FY + 1.5, -9.5), "projects");
      this.keys[this.keys.length - 1].card = i;
    });
    // kitchen
    K(V(9, E, -7.5), V(9, 1.7, -3), "kitchen");
    K(V(9.2, E, -4.4), V(12, 1.5, -3.0), "kitchen");
    K(V(8.6, E, -2.8), V(6.2, 1.6, -4.4), "kitchen");
    // dining
    K(V(9, E + 0.3, -0.6), V(9, 0.9, 3.0), "dining");
    K(V(9, E + 0.5, 0.2), V(9, FY + 0.8, 3.0), "dining");

    this.posCurve = new THREE.CatmullRomCurve3(this.keys.map((k) => k.p), false, "centripetal");
    this.lookCurve = new THREE.CatmullRomCurve3(this.keys.map((k) => k.l), false, "centripetal");
    const N = this.keys.length;
    const step = FINALE / (N - 1);
    this.keys.forEach((k, i) => {
      const p = i * step;
      const r = this.ranges[k.room];
      this.ranges[k.room] = r ? [r[0], p + step * 0.5] : [Math.max(0, p - step * 0.5), p + step * 0.5];
      if (k.card !== undefined) this.cardP[k.card] = p;
    });
    this.ranges.plan = [FINALE + 0.02, 1.01];
  }

  roomStart(id: RoomId) {
    if (id === "plan") return 1;
    const i = this.keys.findIndex((k) => k.room === id);
    return (Math.max(0, i) * FINALE) / (this.keys.length - 1);
  }

  resize(w: number, h: number) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  update(p: number, dt: number, t: number, ptr: { x: number; y: number }, reduced: boolean): Frame {
    const N = this.keys.length;
    const pos = this.pos, look = this.look;
    let room: RoomId;
    let finale = 0;
    if (p <= FINALE) {
      const u = Math.min(1, p / FINALE);
      this.posCurve.getPoint(u, pos);
      this.lookCurve.getPoint(u, look);
      room = this.keys[Math.min(N - 1, Math.round(u * (N - 1)))].room;
    } else {
      finale = (p - FINALE) / (1 - FINALE);
      const a = this.keys[N - 1];
      const e = sm(0, 1, finale);
      const th = 0.72 - finale * 0.35 + Math.sin(t * 0.08) * 0.03;
      const iso = V(Math.sin(th) * 33, 31, Math.cos(th) * 33 - 2);
      const up = V(a.p.x, a.p.y + 6 * sm(0, 0.25, finale), a.p.z);
      pos.copy(up).lerp(iso, sm(0.08, 1, finale));
      look.copy(a.l).lerp(V(0, FY, -2.2), sm(0.0, 0.7, finale));
      room = "plan";
      void e;
    }
    // walking bob
    const moved = pos.distanceTo(this.lastPos);
    this.lastPos.copy(pos);
    this.walked += moved;
    if (!reduced && finale === 0) pos.y += Math.sin(this.walked * 5.5) * 0.03 * Math.min(1, moved / Math.max(dt, 1e-3) / 2);

    const base = this.camera.aspect < 0.8 ? 80 : 64;
    const fov = base - (base - 38) * sm(0.2, 1, finale);
    if (Math.abs(this.camera.fov - fov) > 0.01) { this.camera.fov = fov; this.camera.updateProjectionMatrix(); }

    const dir = look.clone().sub(pos);
    const dist = dir.length();
    dir.normalize();
    const lookAmt = 1 - finale;
    dir.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(ptr.y * 0.1 * lookAmt * this.lookRange, -ptr.x * 0.32 * lookAmt * this.lookRange, 0, "YXZ")));
    this.camera.position.copy(pos);
    this.camera.lookAt(pos.x + dir.x * dist, pos.y + dir.y * dist, pos.z + dir.z * dist);

    // roof/ceilings lift away for the floor plan
    const open = finale > 0.03;
    this.house.roof.visible = !open;
    this.house.ceilings.visible = !open;
    this.house.finale.visible = finale > 0.6;
    this.house.finale.children.forEach((s) => (((s as THREE.Sprite).material as THREE.SpriteMaterial).opacity = sm(0.6, 0.85, finale)));

    // ink ↔ colour
    const mix = Math.max(this.userColour, sm(0.3, 0.85, finale));
    inkU.value = 1 - mix;
    this.house.setNight(this.night);
    this.hemi.intensity = 1.5 * (1 - 0.7 * this.night);
    this.sun.intensity = 2.6 * (1 - 0.85 * this.night);
    (this.scene.background as THREE.Color).copy(this.bgInk).lerp(this.bgCol, mix);

    // hover highlight: hovered thing blooms into colour, 2D props wiggle, books slide out
    for (const h of this.house.hots) {
      const target = h === this.hover ? 1 : 0;
      const v = (this.hl.get(h) ?? 0) + (target - (this.hl.get(h) ?? 0)) * Math.min(1, dt * 9);
      this.hl.set(h, v);
      if (v < 0.001 && target === 0) continue;
      h.mats.forEach((m) => (m.userData.local.value = 1 - v));
      if (h.kind === "book") h.obj.position.x = (h.obj.userData.home as number) + 0.16 * v;
      else if (h.obj.userData.item && !reduced) h.obj.rotation.z = (h.obj.userData.baseRot ?? 0) + Math.sin(t * 14) * 0.035 * v;
      h.obj.userData.hovered = v > 0.05;
    }

    this.house.tick(t, dt, this.camera);
    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    let card = 0, best = 1e9;
    if (room === "projects") this.events.forEach((_, i) => { const d = Math.abs(pos.x + 1.0 - this.house.cardX(i)); if (d < best) { best = d; card = i; } });
    return { room, card, mix, finale, x: pos.x, z: pos.z, yaw: Math.atan2(fwd.x, fwd.z) };
  }

  /** what the pointer is over (alpha-accurate for drawn props) */
  pick(ndc: THREE.Vector2): Hot | null {
    this.ray.setFromCamera(ndc, this.camera);
    const hits = this.ray.intersectObject(this.house.group, true);
    const shown = (o: THREE.Object3D | null): boolean => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
    for (const hit of hits) {
      if (hit.distance > 16 && !this.house.finale.visible) break;
      const o = hit.object;
      if (!shown(o) || o.userData.noInk) continue;
      const direct = this.hotByObj.get(o);
      const solid = direct && ["book", "frame", "card", "magnet", "tv", "menu", "clock", "radio", "switch", "bell", "calendar", "news", "mailbox"].includes(direct.kind);
      if (o.userData.item && hit.uv && !solid) {
        const img = ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).map?.image as HTMLCanvasElement | undefined;
        if (img?.getContext) {
          const a = img.getContext("2d")!.getImageData(Math.floor(hit.uv.x * (img.width - 1)), Math.floor((1 - hit.uv.y) * (img.height - 1)), 1, 1).data[3];
          if (a < 120) continue;
        }
      }
      let cur: THREE.Object3D | null = o;
      while (cur) { const h = this.hotByObj.get(cur); if (h) return h; cur = cur.parent; }
      return null; // first solid thing that isn't interactive blocks the ray
    }
    return null;
  }
}
