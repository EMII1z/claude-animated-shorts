// Timeline of "La Guerra del Emú" (60 s, 30 fps, 1080x1920). Shots are timed to voice/words.json.
// Three scenarios: 1) Campion, 1932: the army arrives (day). 2) The battle (dusty day). 3) The emu victory (golden sunset).
export const FPS = 30;
export const TOTAL = 1800;
export type V3 = [number, number, number];
export type Light = "day" | "golden";
export type SetId = 1 | 2 | 3;

export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
export const smooth = (x: number) => { const u = clamp01(x); return u * u * (3 - 2 * u); };
/** symmetric smootherstep glide (0..1) */
export const glide = (u: number) => { const x = clamp01(u); return x * x * x * (x * (6 * x - 15) + 10); };
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
export const lin = (pts: [number, number][], x: number) => {
  if (x <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0); }
  return pts[pts.length - 1][1];
};

export type ShotDef = { id: number; a: number; b: number; set: SetId; light: Light };
export const SHOTS: ShotDef[] = [
  { id: 1, a: 0, b: 95, set: 1, light: "day" },      // aerial: Campion, 1932
  { id: 2, a: 95, b: 215, set: 1, light: "day" },    // the army truck arrives
  { id: 3, a: 215, b: 370, set: 1, light: "day" },   // two Lewis guns, 10,000 rounds
  { id: 4, a: 370, b: 445, set: 1, light: "day" },   // 20,000 emus in the wheat
  { id: 5, a: 445, b: 480, set: 1, light: "day" },   // Meredith: "Parece una masacre"
  { id: 6, a: 480, b: 640, set: 2, light: "day" },   // emus sprint and scatter
  { id: 7, a: 640, b: 722, set: 2, light: "day" },   // soldiers fire the Lewis gun
  { id: 8, a: 722, b: 790, set: 2, light: "day" },   // deadpan emu close-up: "¡Doce!"
  { id: 9, a: 790, b: 1045, set: 2, light: "day" },  // machine gun on a truck cannot catch the emu
  { id: 10, a: 1045, b: 1134, set: 2, light: "day" }, // the gun jams
  { id: 11, a: 1134, b: 1188, set: 3, light: "golden" }, // the army leaves, the emus celebrate
  { id: 12, a: 1188, b: 1410, set: 3, light: "golden" }, // Meredith's final tally: 986 emus / 9,860 shots
  { id: 13, a: 1410, b: 1560, set: 3, light: "golden" }, // farmers: a tall fence and a bounty
  { id: 14, a: 1560, b: TOTAL, set: 3, light: "golden" }, // the emu bolts: "correr, corren muchísimo"
];
export const XFADE: Record<number, number> = { 11: 8, 12: 8, 13: 8 };
export const FLASH_AT = 215;

export const shotAt = (f: number) => SHOTS.find((s) => f >= s.a && f < s.b) ?? SHOTS[SHOTS.length - 1];
export const layersAt = (f: number): { id: number; alpha: number }[] => {
  for (const s of SHOTS) {
    const x = XFADE[s.id];
    if (x && f >= s.a - x / 2 && f < s.a + x / 2) return [{ id: s.id - 1, alpha: 1 }, { id: s.id, alpha: (f - (s.a - x / 2) + 1) / (x + 1) }];
  }
  return [{ id: shotAt(f).id, alpha: 1 }];
};

// ---------------- camera ----------------
export type Cam = { pos: V3; look: V3; fov: number; roll: number };
const mixCam = (a: Cam, b: Cam, k: number): Cam => ({
  pos: a.pos.map((v, i) => lerp(v, b.pos[i], k)) as V3, look: a.look.map((v, i) => lerp(v, b.look[i], k)) as V3,
  fov: lerp(a.fov, b.fov, k), roll: lerp(a.roll, b.roll, k),
});
type Frame = { pos: V3; look: V3; fov: number; roll?: number };
/** shot framing: one or more keys {f, dur, cut, cam}; each non-cut key glides in and holds (with a slow creep) */
type Key = { f: number; dur?: number; cut?: boolean; c: Frame };
const push = (c: Frame, k: number): Cam => {
  const p = c.pos.map((v, i) => lerp(v, c.look[i], 1 - k)) as V3;
  return { pos: p, look: c.look, fov: c.fov * (0.985 + 0.015 * k), roll: c.roll ?? 0 };
};
const run = (keys: Key[], f: number): Cam => {
  let cur: Cam = { ...keys[0].c, roll: keys[0].c.roll ?? 0 };
  let keyStartFrame = keys[0].f;
  for (let i = 1; i < keys.length; i++) {
    const k = keys[i];
    if (f < k.f) break;
    const to: Cam = { ...k.c, roll: k.c.roll ?? 0 };
    if (k.cut) cur = to;
    else cur = mixCam(cur, to, glide((f - k.f) / (k.dur ?? 24)));
    keyStartFrame = k.f;
  }
  // hold creep: 0.12 %/f push toward the look point (no static holds)
  return push(cur, Math.exp(-0.0012 * Math.max(0, f - keyStartFrame)));
};

// per-shot framings (world units in metres); see world.ts for the set layouts
const CAMS: Record<number, Key[]> = {
  1: [{ f: 0, c: { pos: [26, 22, 40], look: [0, 3, 0], fov: 44 } }, { f: 2, dur: 93, c: { pos: [15, 11, 30], look: [1, 2.4, 6], fov: 42 } }],
  2: [{ f: 93, c: { pos: [-0.5, 1.7, 22], look: [1.2, 1.9, 10], fov: 40 } }, { f: 95, dur: 30, c: { pos: [0.4, 1.6, 20], look: [1.2, 1.75, 10], fov: 40 } }],
  3: [{ f: 214, cut: true, c: { pos: [1.3, 1.05, 18.6], look: [0.8, 1.1, 13.2], fov: 40, roll: -0.035 } }, { f: 240, dur: 40, c: { pos: [1.9, 1.0, 17.0], look: [1.0, 1.08, 13.2], fov: 40, roll: 0.03 } }],
  4: [{ f: 368, cut: true, c: { pos: [0.4, 1.85, 16.4], look: [-1.0, 3.1, -8], fov: 44, roll: 0.03 } }, { f: 400, dur: 30, c: { pos: [0.9, 1.75, 15.4], look: [-0.6, 2.9, -8], fov: 42, roll: -0.02 } }],
  5: [{ f: 443, cut: true, c: { pos: [4.4, 1.62, 16.6], look: [4.4, 1.52, 13.2], fov: 34, roll: 0.03 } }],
  6: [{ f: 478, cut: true, c: { pos: [-1.2, 0.95, 13.5], look: [-2.4, 1.35, 1.5], fov: 42, roll: -0.04 } }, { f: 500, dur: 60, c: { pos: [0.8, 1.0, 12.0], look: [-1.0, 1.35, 1.0], fov: 42, roll: 0.035 } }],
  7: [{ f: 638, cut: true, c: { pos: [1.9, 1.15, 7.4], look: [-0.5, 1.15, 1.0], fov: 40, roll: 0.03 } }, { f: 655, dur: 26, c: { pos: [1.3, 1.08, 6.3], look: [-0.5, 1.12, 1.0], fov: 39, roll: -0.03 } }],
  8: [{ f: 720, cut: true, c: { pos: [0.7, 1.62, 5.2], look: [0.7, 1.52, 1.0], fov: 34 } }, { f: 750, dur: 22, c: { pos: [0.9, 1.56, 4.7], look: [0.7, 1.5, 1.0], fov: 33, roll: 0.035 } }],
  9: [{ f: 788, cut: true, c: { pos: [-7.2, 1.35, 12.5], look: [-2.4, 1.55, 2.0], fov: 42, roll: -0.035 } }, { f: 900, dur: 80, c: { pos: [0.4, 1.25, 12.0], look: [2.6, 1.5, 2.0], fov: 42, roll: 0.035 } }],
  10: [{ f: 1043, cut: true, c: { pos: [1.6, 1.25, 8.2], look: [0.0, 1.15, 1.6], fov: 38, roll: 0.03 } }, { f: 1080, dur: 26, c: { pos: [0.9, 1.1, 7.2], look: [0.2, 1.1, 1.6], fov: 37, roll: -0.03 } }],
  11: [{ f: 1130, c: { pos: [0.0, 2.3, 17.5], look: [0.0, 2.5, -6], fov: 44 } }],
  12: [{ f: 1184, c: { pos: [1.0, 1.65, 11.6], look: [0.4, 1.5, 5.0], fov: 36, roll: -0.03 } }, { f: 1230, dur: 60, c: { pos: [0.5, 1.55, 9.8], look: [0.4, 1.48, 5.0], fov: 35, roll: 0.03 } }],
  13: [{ f: 1406, c: { pos: [-1.4, 1.65, 11.5], look: [-0.6, 1.45, 3.0], fov: 40, roll: 0.03 } }, { f: 1460, dur: 40, c: { pos: [-1.0, 1.5, 10.0], look: [-0.4, 1.4, 3.0], fov: 39, roll: -0.03 } }],
  14: [
    { f: 1556, c: { pos: [1.7, 1.42, 8.4], look: [1.7, 1.38, 3.0], fov: 36 } },
    { f: 1600, dur: 110, c: { pos: [1.6, 1.34, 7.4], look: [1.7, 1.36, 3.0], fov: 35, roll: 0.03 } },
    { f: 1742, cut: true, c: { pos: [2.2, 2.6, 14.5], look: [1.8, 2.4, -3], fov: 44 } },
    { f: 1744, dur: 54, c: { pos: [1.6, 3.4, 20.5], look: [1.2, 3.0, -8], fov: 48, roll: 0 } },
  ],
};
const KICKS: [number, number][] = [[215, 0.8], [1074, 0.7], [1079, 1.0], [1504, 0.5], [1513, 0.5], [1738, 0.6]];
export const kickAt = (t: number) => {
  let a = 0;
  for (const [t0, g] of KICKS) {
    const n = Math.floor((t - t0) * FPS + 1e-6);
    if (n >= 0 && n < 7) a += g * (n % 2 ? -1 : 1) * (1 - n / 7) ** 1.5;
  }
  return a;
};
export const truckX9 = (f: number) => lerp(-7.0, 0.2, clamp01((f - 790) / 258));
export const camAt = (id: number, f: number): Cam => {
  const c = run(CAMS[id], f), a = kickAt(f / FPS);
  if (!a) return c;
  const d: V3 = [c.look[0] - c.pos[0], c.look[1] - c.pos[1], c.look[2] - c.pos[2]];
  const L = Math.hypot(...d), h = Math.hypot(d[0], d[2]) || 1;
  const m = (3 / 640) * Math.tan((c.fov * Math.PI) / 360) * L * a;
  return { ...c, look: [c.look[0] - (d[2] / h) * m, c.look[1] + 0.6 * m, c.look[2] + (d[0] / h) * m], roll: c.roll + a * 0.004 };
};

// ---------------- lens (DOF) ----------------
export type Dof = { f: number; dur?: number; cInf: number; focusDist?: number };
export const DOF: Dof[] = [
  { f: 0, cInf: 0 },
  { f: 95, cInf: 7, focusDist: 11 },
  { f: 215, cInf: 8, focusDist: 5.0 },
  { f: 370, cInf: 5, focusDist: 24 },
  { f: 445, cInf: 13, focusDist: 3.4 },
  { f: 480, cInf: 0 },
  { f: 640, cInf: 10, focusDist: 6.0 },
  { f: 722, cInf: 14, focusDist: 4.2 },
  { f: 790, cInf: 8, focusDist: 10.5 },
  { f: 1045, cInf: 12, focusDist: 6.5 },
  { f: 1134, cInf: 0 },
  { f: 1188, cInf: 11, focusDist: 6.2 },
  { f: 1188 + 50, dur: 40, cInf: 12, focusDist: 4.8 },
  { f: 1410, cInf: 9, focusDist: 8.0 },
  { f: 1560, cInf: 13, focusDist: 5.2 },
  { f: 1742, cInf: 0 },
];
export const dofAt = (f: number) => {
  let i = 0; while (i + 1 < DOF.length && f >= DOF[i + 1].f) i++;
  const d = DOF[i], p = DOF[Math.max(0, i - 1)];
  const k = d.dur ? clamp01((f - d.f) / d.dur) : 1;
  const fd = d.focusDist !== undefined ? lerp(p.focusDist ?? d.focusDist, d.focusDist, k) : undefined;
  return { cInf: lerp(p.cInf, d.cInf, k), focusDist: fd };
};
