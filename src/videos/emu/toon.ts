// Our own flat 2D cartoon cast for "La Guerra del Emú": emus, soldiers, farmer, the 1920s truck, the Lewis gun
// and 2D effect cards. Drawn with Canvas2D on a design canvas, thick plum ink, flat fills with painted shading.
export const INK = "#241726";
const TAU = Math.PI * 2;
type P2 = [number, number];
const rad = (d: number) => (d * Math.PI) / 180;

export class Pen {
  g: CanvasRenderingContext2D;
  constructor(g: CanvasRenderingContext2D) { this.g = g; }
  trace(pts: P2[], close: boolean) {
    const g = this.g; g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (close) g.closePath();
  }
  poly(pts: P2[], fill: string | null, ol = 8, ink = INK) {
    const g = this.g; this.trace(pts, true);
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (ol) { g.lineWidth = ol; g.strokeStyle = ink; g.lineJoin = "round"; g.stroke(); }
  }
  ell(cx: number, cy: number, rx: number, ry: number, fill: string | null, ol = 8, rot = 0, ink = INK) {
    this.poly(ellPts(cx, cy, rx, ry, rot), fill, ol, ink);
  }
  stroke(pts: P2[], w: number, col = INK) {
    const g = this.g; g.lineCap = "round"; g.lineJoin = "round";
    this.trace(pts, false); g.strokeStyle = col; g.lineWidth = w; g.stroke();
  }
  line(pts: P2[], fill: string, w: number, ol = 8) {
    this.stroke(pts, w + 2 * ol * 0.9, INK);
    this.stroke(pts, w, fill);
  }
  arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w: number, col = INK) {
    const pts: P2[] = [];
    for (let i = 0; i <= 20; i++) pts.push([cx + rx * Math.cos(rad(a0 + ((a1 - a0) * i) / 20)), cy + ry * Math.sin(rad(a0 + ((a1 - a0) * i) / 20))]);
    this.stroke(pts, w, col);
  }
  dot(cx: number, cy: number, r: number, col = INK) {
    const g = this.g; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = col; g.fill();
  }
  /** flat fill + radial crescent shade away from the light (light = canvas angle the light comes FROM) */
  shade(pts: P2[], base: string, shadow: string, light = -Math.PI / 2, R = 120, flat = 0.7) {
    const g = this.g, n = pts.length;
    let cx = 0, cy = 0; for (const [x, y] of pts) { cx += x / n; cy += y / n; }
    const gx = cx + Math.cos(light) * 0.35 * R, gy = cy + Math.sin(light) * 0.35 * R;
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, R * 1.35);
    gr.addColorStop(0, base); gr.addColorStop(flat, base); gr.addColorStop(1, shadow);
    this.trace(pts, true); g.fillStyle = gr; g.fill();
  }
}

export const ellPts = (cx: number, cy: number, rx: number, ry: number, rot = 0, n = 44): P2[] => {
  const c = Math.cos(rot), s = Math.sin(rot), out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n, x = rx * Math.cos(a), y = ry * Math.sin(a);
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
};
/** fluffy blob: ellipse with feather bumps around the rim */
const fluff = (cx: number, cy: number, rx: number, ry: number, bump: number, n = 40, rot = 0, seed = 0): P2[] => {
  const c = Math.cos(rot), s = Math.sin(rot), out: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n, k = 1 + bump * (0.55 + 0.45 * Math.sin(a * 9 + seed)) * (i % 2 ? 1 : 0.35);
    const x = rx * k * Math.cos(a), y = ry * k * Math.sin(a);
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
};
const curvePts = (a: P2, b: P2, c: P2, d: P2, n = 16): P2[] => {
  const out: P2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, s = 1 - t;
    out.push([s * s * s * a[0] + 3 * s * s * t * b[0] + 3 * s * t * t * c[0] + t * t * t * d[0],
      s * s * s * a[1] + 3 * s * s * t * b[1] + 3 * s * t * t * c[1] + t * t * t * d[1]]);
  }
  return out;
};
const blade = (x0: number, y0: number, x1: number, y1: number, w: number): P2[] => {
  const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
  const mx = x0 + dx * 0.45, my = y0 + dy * 0.45;
  return [[x0 + nx * w, y0 + ny * w], [mx + nx * w * 0.9, my + ny * w * 0.9], [x1, y1], [mx - nx * w * 0.9, my - ny * w * 0.9], [x0 - nx * w, y0 - ny * w]];
};

// ================================================================ EMU
export type EmuOpts = {
  ph?: number; amp?: number; lean?: number; bob?: number; flap?: number;
  mood?: "dead" | "alarm" | "happy" | "smug"; blink?: number; look?: number; headY?: number; stretch?: number; tilt?: number;
};
/** design canvas 600 x 900, feet on y = 850. Body feathers #96745a, beak #f5a63a. */
export const drawEmu = (p: Pen, o: EmuOpts = {}) => {
  const { ph = 0, amp = 0.14, lean = 0, bob = 0, flap = 0, mood = "dead", blink = 0, look = 0, headY = 0, stretch = 0, tilt = 0 } = o;
  const BODY = "#96745a", DARK = "#6f5342", LITE = "#c9a57f";
  const light = -Math.PI / 2 - 0.4;
  // legs
  for (let i = 0; i < 2; i++) {
    const hip: P2 = [i ? 336 : 268, 548 + bob * 0.4];
    const th = TAU * (ph + i * 0.5);
    const a = amp * Math.sin(th);
    const bend = (0.25 + 1.05 * amp) * Math.max(0, Math.sin(th + 1.9));
    const kx = hip[0] + 112 * Math.sin(a), ky = hip[1] + 112 * Math.cos(a);
    const sa = a - bend;
    const fx = kx + 158 * Math.sin(sa), fy = ky + 158 * Math.cos(sa);
    const col = i ? "#6b574c" : "#5a483f";
    const leg: P2[] = [[hip[0], hip[1]], [kx, ky], [fx, fy]];
    if (amp > 0.3) p.line(leg, col, 26, 8); else p.line(leg, col, 28, 8);
    // knee feather tuft
    if (amp > 0.3) p.ell(kx, ky, 20, 16, col, 6);
    // foot: three toes
    for (const [tx, ty] of [[50, 10], [44, -6], [30, 20]] as P2[]) p.line([[fx, fy], [fx + tx, fy + ty]], col, 13, 7);
  }
  // tail feathers
  const fl = Math.max(0, flap);
  for (let i = 0; i < 5; i++) {
    const a = -2.5 - i * 0.22 - fl * 0.35;
    const bx = 170, by = 400 + bob + i * 16;
    p.poly(blade(bx, by, bx + 120 * Math.cos(a), by + 120 * Math.sin(a) - fl * 30, 15), i % 2 ? DARK : "#836349", 7);
  }
  // body (leaning around the hips)
  const c = Math.cos(lean), s = Math.sin(lean);
  const R = (x: number, y: number): P2 => [300 + (x - 300) * c - (y - 548) * s, 548 + (x - 300) * s + (y - 548) * c];
  const BP = (pts: P2[]) => pts.map(([x, y]) => R(x, y + bob));
  const body = BP(fluff(300, 430, 152, 120, 0.055, 40, -0.06, 1));
  p.shade(body, BODY, DARK, light, 150);
  p.poly(body, null, 9);
  // chest fluff
  const chest = BP(fluff(362, 468, 82, 66, 0.07, 26, 0.1, 4));
  p.poly(chest, LITE, 0); p.stroke([...chest, chest[0]], 5, "#7c5f4b");
  // wing
  const wing = BP(ellPts(322, 448, 96, 62, -0.08 + lean * 0.3 - fl * 0.9));
  p.shade(wing, "#84654c", "#5e4738", light, 90);
  p.poly(wing, null, 8);
  for (let k = 0; k < 3; k++) { const a = BP([[270 + k * 14, 432 + k * 16], [330 + k * 10, 452 + k * 14], [386 + k * 6, 444 + k * 14]] as P2[]); p.stroke(a, 5, "#5e4738"); }
  // neck + head
  const [bx, by] = R(378, 356 + bob);
  const hx = 446 + 250 * lean + 46 * stretch, hy = 152 + headY - 16 * stretch + bob * 0.6 + 60 * lean;
  const hc = Math.cos(tilt), hs = Math.sin(tilt);
  const H = (x: number, y: number): P2 => [hx + (x - hx) * hc - (y - hy) * hs, hy + (x - hx) * hs + (y - hy) * hc];
  const neck = curvePts([bx, by], [bx + 92 + 140 * lean, by - 60 + 40 * lean], [hx - 64 + 40 * lean, hy + 38], [hx - 12, hy + 18], 18);
  p.stroke(neck, 62, INK); p.stroke(neck, 42, BODY);
  const neckLite = curvePts([bx + 10, by + 8], [bx + 96 + 140 * lean, by - 54 + 40 * lean], [hx - 44 + 40 * lean, hy + 44], [hx + 2, hy + 26], 14);
  p.stroke(neckLite, 12, LITE);
  // head
  const head = ellPts(hx, hy, 50, 43, 0, 36).map(([x, y]) => H(x, y));
  p.shade(head, BODY, DARK, light, 48);
  p.poly(head, null, 9);
  // beak (upper and lower mandible, slightly open for alarm/happy)
  const open = mood === "alarm" || mood === "happy" ? 16 : 3;
  const upper: P2[] = [H(hx + 34, hy - 16), H(hx + 124, hy - 2), H(hx + 44, hy + 8)];
  const lower: P2[] = [H(hx + 38, hy + 8 + open), H(hx + 104, hy + 16 + open * 1.4), H(hx + 38, hy + 28 + open * 0.5)];
  p.poly(lower, "#d9862a", 8); p.poly(upper, "#f5a63a", 8);
  p.stroke([H(hx + 46, hy - 8), H(hx + 100, hy - 2)], 4, "#c47a25");
  // eye
  const ex = hx + 8, ey = hy - 12;
  const [E0, E1] = [H(ex - 19, ey - 10), H(ex + 24, ey - 8)];
  if (blink > 0.5) { p.stroke([H(ex - 16, ey), H(ex + 18, ey)], 7); }
  else {
    const ew = mood === "alarm" ? 21 : 18, eh = mood === "alarm" ? 22 : 19;
    const eye = ellPts(ex, ey, ew, eh, 0, 28).map(([x, y]) => H(x, y));
    p.poly(eye, "#ffffff", 7);
    const pr = mood === "alarm" ? 6 : 9;
    const [px, py] = H(ex + 3 + look * 7, ey + (mood === "alarm" ? 1 : 2));
    p.dot(px, py, pr);
    if (mood === "dead" || mood === "smug") { // heavy upper lid: deadpan stare
      const lid = [E0, [ex + 6, ey - 15], E1, [ex + 6, ey - 2]].map(([x, y]) => H(x as number, y as number));
      p.poly(lid, BODY, 7);
      if (mood === "smug") p.stroke([H(ex + 26, ey - 6), H(ex + 46, ey - 14)], 8);
    }
    if (mood === "alarm") p.stroke([H(ex - 6, ey - 30), H(ex + 22, ey - 38)], 8);
    if (mood === "happy") p.stroke([H(ex - 4, ey - 30), H(ex + 24, ey - 26)], 8);
  }
};

// ================================================================ SOLDIER / FARMER
export type SoldierOpts = {
  pose?: "stand" | "aim" | "cheer" | "scratch" | "shrug" | "slap" | "paper" | "wave" | "flee";
  expr?: "confident" | "grin" | "flat" | "shock" | "sad" | "squint" | "panic";
  blink?: boolean; hat?: boolean; moustache?: boolean; skin?: string; jacket?: string; pants?: string;
  slap?: number; // 0 raised .. 1 struck
  seed?: number; tilt?: number; armUp?: number; lean?: number; bob?: number;
};
/** design canvas 600 x 1000, soles on y = 975. Returns nothing. */
export const drawMan = (p: Pen, o: SoldierOpts = {}) => {
  const { pose = "stand", expr = "confident", blink = false, hat = true, moustache = false, skin = "#ffd9b8",
    jacket = "#c9a961", pants = "#b1924f", slap = 0, tilt = 0, armUp = 0, lean = 0, bob = 0 } = o;
  const JACK_D = "#9c7f45", SK_D = "#e2b591", BOOT = "#3f2e24";
  const light = -Math.PI / 2 - 0.35;
  const g = p.g;
  g.save();
  if (lean) { g.translate(300, 975); g.rotate(lean); g.translate(-300, -975); }
  const by = bob;
  // ---- legs
  const legs: [P2, P2, P2][] = [[[258, 640 + by], [246, 790], [240, 950]], [[342, 640 + by], [354, 790], [360, 950]]];
  for (const [hip, knee, foot] of legs) {
    p.line([hip, knee], pants, 50, 9);
    p.line([knee, [foot[0], foot[1] - 10]], skin, 30, 8);
    // boot
    p.poly([[foot[0] - 38, foot[1] - 40], [foot[0] + 34, foot[1] - 40], [foot[0] + 46, foot[1] + 8], [foot[0] - 44, foot[1] + 8]], BOOT, 9);
  }
  // ---- torso
  const torso = [[214, 392 + by], [386, 392 + by], [404, 560 + by], [396, 648 + by], [204, 648 + by], [196, 560 + by]] as P2[];
  p.shade(torso, jacket, JACK_D, light, 140);
  p.poly(torso, null, 9);
  // belt + buckle + pockets + buttons
  p.poly([[201, 612 + by], [399, 612 + by], [397, 642 + by], [203, 642 + by]], "#5b4630", 7);
  p.poly([[284, 613 + by], [316, 613 + by], [316, 641 + by], [284, 641 + by]], "#e0b84c", 6);
  p.poly([[224, 470 + by], [272, 470 + by], [272, 514 + by], [224, 514 + by]], "#d8bb73", 6);
  p.poly([[328, 470 + by], [376, 470 + by], [376, 514 + by], [328, 514 + by]], "#d8bb73", 6);
  p.stroke([[300, 400 + by], [300, 606 + by]], 6, JACK_D);
  for (let i = 0; i < 4; i++) p.dot(316, 432 + by + i * 44, 6, "#6b5226");
  // ---- arms (shoulder, elbow, hand)
  const SHL: P2 = [212, 420 + by], SHR: P2 = [388, 420 + by];
  let L: [P2, P2], R: [P2, P2];
  const down = (sh: P2, side: number): [P2, P2] => [[sh[0] + side * 26, sh[1] + 104], [sh[0] + side * 20, sh[1] + 206]];
  switch (pose) {
    case "aim": L = [[SHL[0] + 30, SHL[1] + 60], [SHL[0] + 108, SHL[1] + 48]]; R = [[SHR[0] + 24, SHR[1] + 50], [SHR[0] + 96, SHR[1] + 76]]; break;
    case "cheer": L = [[SHL[0] - 44, SHL[1] - 70], [SHL[0] - 62, SHL[1] - 150]]; R = [[SHR[0] + 44, SHR[1] - 70], [SHR[0] + 62, SHR[1] - 150]]; break;
    case "wave": L = down(SHL, -1); R = [[SHR[0] + 52, SHR[1] - 58], [SHR[0] + 88 + armUp * 24, SHR[1] - 140]]; break;
    case "scratch": L = down(SHL, -1); R = [[SHR[0] + 72, SHR[1] - 42], [SHR[0] + 8, SHR[1] - 168]]; break;
    case "shrug": L = [[SHL[0] - 40, SHL[1] + 70], [SHL[0] - 82, SHL[1] + 40]]; R = [[SHR[0] + 40, SHR[1] + 70], [SHR[0] + 82, SHR[1] + 40]]; break;
    case "slap": {
      const k = slap;
      R = [[SHR[0] + 40, SHR[1] - 40 + 40 * k], [SHR[0] + 92 - 20 * k, SHR[1] - 116 + 176 * k]]; L = [[SHL[0] + 34, SHL[1] + 86], [SHL[0] + 112, SHL[1] + 100]]; break;
    }
    case "paper": L = down(SHL, -1); R = [[SHR[0] + 24, SHR[1] + 84], [SHR[0] + 12, SHR[1] + 158]]; break;
    case "flee": L = [[SHL[0] - 46, SHL[1] - 58], [SHL[0] - 30, SHL[1] - 146]]; R = [[SHR[0] + 46, SHR[1] + 40], [SHR[0] + 90, SHR[1] + 114]]; break;
    default: L = down(SHL, -1); R = down(SHR, 1);
  }
  for (const [sh, el, hand, side] of [[SHL, L[0], L[1], -1], [SHR, R[0], R[1], 1]] as [P2, P2, P2, number][]) {
    p.line([sh, el, hand], jacket, 44, 9);
    p.dot(hand[0], hand[1], 24, INK); p.dot(hand[0], hand[1], 16, skin);
  }
  // ---- head
  const hx = 300, hy = 250 + by;
  p.poly([[282, 372 + by], [318, 372 + by], [322, 400 + by], [278, 400 + by]], SK_D, 8);
  g.save();
  g.translate(hx, hy); g.rotate(tilt); g.translate(-hx, -hy);
  // ears
  p.ell(hx - 96, hy + 8, 20, 28, SK_D, 8); p.ell(hx + 96, hy + 8, 20, 28, SK_D, 8);
  const head = ellPts(hx, hy, 98, 112, 0, 44);
  p.shade(head, skin, SK_D, light, 110);
  p.poly(head, null, 10);
  // hair under hat
  if (!hat) { p.poly([[hx - 88, hy - 62], [hx - 50, hy - 108], [hx + 10, hy - 116], [hx + 72, hy - 96], [hx + 92, hy - 48], [hx + 60, hy - 72], [hx - 10, hy - 82], [hx - 62, hy - 66]], "#4a3426", 8); }
  // eyes
  const eyes: [number, number][] = [[hx - 36, hy - 4], [hx + 36, hy - 4]];
  for (const [ex, ey] of eyes) {
    if (blink || expr === "squint") { p.stroke([[ex - 19, ey], [ex + 19, ey]], 7); continue; }
    const wide = expr === "shock" || expr === "panic";
    p.ell(ex, ey, wide ? 24 : 20, wide ? 27 : 22, "#ffffff", 7);
    const pdx = pose === "aim" || pose === "slap" ? 6 : 0;
    p.dot(ex + pdx, ey + 2, wide ? 7 : 10);
  }
  // brows
  const bw = 10, col = "#3a271c";
  if (expr === "confident") { p.line([[hx - 60, hy - 40], [hx - 18, hy - 26]], col, bw, 3); p.line([[hx + 60, hy - 40], [hx + 18, hy - 26]], col, bw, 3); }
  else if (expr === "shock" || expr === "panic") { p.line([[hx - 58, hy - 44], [hx - 20, hy - 56]], col, bw, 3); p.line([[hx + 58, hy - 44], [hx + 20, hy - 56]], col, bw, 3); }
  else if (expr === "sad") { p.line([[hx - 58, hy - 22], [hx - 20, hy - 40]], col, bw, 3); p.line([[hx + 58, hy - 22], [hx + 20, hy - 40]], col, bw, 3); }
  else if (expr === "grin") { p.line([[hx - 58, hy - 30], [hx - 20, hy - 40]], col, bw, 3); p.line([[hx + 58, hy - 30], [hx + 20, hy - 40]], col, bw, 3); }
  else { p.line([[hx - 56, hy - 34], [hx - 20, hy - 34]], col, bw, 3); p.line([[hx + 56, hy - 34], [hx + 20, hy - 34]], col, bw, 3); }
  // nose + mouth
  p.stroke([[hx + 2, hy + 2], [hx + 12, hy + 30], [hx - 2, hy + 36]], 6, "#b98462");
  const my = hy + 62;
  if (expr === "grin" || expr === "confident") { p.poly([[hx - 40, my - 10], [hx + 42, my - 10], [hx + 26, my + 24], [hx - 22, my + 24]], "#5a1e28", 7); p.poly([[hx - 28, my - 4], [hx + 30, my - 4], [hx + 22, my + 6], [hx - 20, my + 6]], "#ffffff", 0); }
  else if (expr === "shock" || expr === "panic") { p.ell(hx + 2, my + 6, 22, 26, "#5a1e28", 7); }
  else if (expr === "sad") { p.stroke([[hx - 28, my + 16], [hx, my + 4], [hx + 28, my + 16]], 7); }
  else if (expr === "squint") { p.stroke([[hx - 24, my + 8], [hx + 24, my + 4]], 7); }
  else { p.stroke([[hx - 24, my + 6], [hx + 24, my + 6]], 7); }
  if (moustache) {
    p.poly([[hx - 4, hy + 42], [hx - 58, hy + 52], [hx - 64, hy + 68], [hx - 18, hy + 58], [hx, hy + 50]], "#4a3020", 6);
    p.poly([[hx + 4, hy + 42], [hx + 58, hy + 52], [hx + 64, hy + 68], [hx + 18, hy + 58], [hx, hy + 50]], "#4a3020", 6);
  }
  // slouch hat
  if (hat) {
    const HAT = "#b3924e", HAT_D = "#8c6f38";
    p.poly(ellPts(hx, hy - 66, 168, 40, -0.04, 44), HAT_D, 10);
    p.poly([[hx - 92, hy - 72], [hx - 78, hy - 132], [hx - 28, hy - 164], [hx + 34, hy - 166], [hx + 82, hy - 132], [hx + 94, hy - 72]], HAT, 10);
    p.poly([[hx - 92, hy - 100], [hx + 94, hy - 100], [hx + 94, hy - 72], [hx - 92, hy - 72]], "#6b5226", 7);
    p.poly([[hx - 14, hy - 110], [hx + 14, hy - 110], [hx + 14, hy - 92], [hx - 14, hy - 92]], "#e0b84c", 5);
    p.arc(hx, hy - 72, 164, 38, 8, 62, 12, HAT); // upturned right brim
    p.arc(hx, hy - 72, 160, 36, 12, 58, 5, HAT_D);
  }
  g.restore();
  // paper sheet
  if (pose === "paper") {
    g.save(); g.translate(316, 596 + by); g.rotate(-0.12);
    p.poly([[-52, -66], [52, -62], [50, 68], [-54, 64]], "#f6efdc", 8);
    for (let i = 0; i < 4; i++) p.stroke([[-34, -40 + i * 24], [30, -38 + i * 24]], 6, "#8c7d68");
    g.restore();
  }
  g.restore();
};

// ================================================================ LEWIS GUN (on tripod)
/** design canvas 640 x 440, tripod feet on y = 420, muzzle at (590, 222) */
export const LEWIS_MUZZLE: P2 = [592, 222];
export const drawLewis = (p: Pen, o: { recoil?: number; smoke?: number } = {}) => {
  const rx = -(o.recoil ?? 0) * 14;
  const IRON = "#3d434c", IRON_L = "#5b636e", WOOD = "#7a5232";
  // tripod
  p.line([[300, 236], [176, 416]], IRON, 20, 8); p.line([[320, 236], [472, 416]], IRON, 20, 8); p.line([[308, 240], [298, 418]], "#2c3037", 18, 8);
  p.dot(306, 238, 22, IRON);
  // stock + receiver
  p.poly([[70 + rx, 196], [128 + rx, 184], [206 + rx, 200], [206 + rx, 252], [130 + rx, 252], [76 + rx, 244]], WOOD, 8);
  p.poly([[196 + rx, 186], [340 + rx, 186], [352 + rx, 206], [352 + rx, 252], [196 + rx, 252]], IRON, 9);
  p.poly([[206 + rx, 200], [336 + rx, 200], [336 + rx, 214], [206 + rx, 214]], IRON_L, 0);
  // pan magazine on top
  p.ell(292 + rx, 170, 70, 26, IRON_L, 9); p.ell(292 + rx, 158, 70, 26, IRON, 9); p.ell(292 + rx, 158, 16, 7, IRON_L, 5);
  // cooling jacket + barrel
  p.poly([[344 + rx, 200], [548 + rx, 206], [548 + rx, 242], [344 + rx, 242]], IRON, 9);
  for (let i = 0; i < 7; i++) { p.dot(372 + rx + i * 26, 222, 8, "#1d2025"); }
  p.poly([[540 + rx, 212], [596, 216], [596, 232], [540 + rx, 236]], "#2c3037", 8);
  // grip under receiver
  p.poly([[250 + rx, 250], [286 + rx, 250], [278 + rx, 304], [256 + rx, 304]], WOOD, 8);
  if (o.smoke) { for (let i = 0; i < 3; i++) p.ell(520 + rx - i * 24, 196 - i * 26, 26 + i * 6, 20 + i * 4, `rgba(120,116,110,${0.5 - i * 0.12})`, 0); }
};

// ================================================================ TRUCK
/** design canvas 960 x 560, wheels rest on y = 520, drives to the right */
export const drawTruck = (p: Pen, o: { wheel?: number; bounce?: number; tilt?: number; holes?: number } = {}) => {
  const { wheel = 0, bounce = 0, tilt = 0 } = o;
  const g = p.g;
  g.save(); g.translate(480, 520); g.rotate(tilt); g.translate(-480, -520 + bounce);
  const OLIVE = "#5c6b42", OLIVE_D = "#3f4d2f", CANVAS = "#b7a77c", CANVAS_D = "#8d7f5b", WOOD = "#70563a";
  // wheels
  for (const wx of [240, 730]) {
    p.ell(wx, 438, 84, 84, "#2a2522", 10);
    p.ell(wx, 438, 52, 52, "#5b4d3a", 8);
    for (let i = 0; i < 6; i++) { const a = wheel + i * (TAU / 6); p.stroke([[wx + 12 * Math.cos(a), 438 + 12 * Math.sin(a)], [wx + 44 * Math.cos(a), 438 + 44 * Math.sin(a)]], 9, "#d8c9a2"); }
    p.dot(wx, 438, 12, "#2a2522");
  }
  // chassis
  p.poly([[56, 388], [900, 388], [900, 420], [56, 420]], "#33382b", 9);
  // bed + tilt cover
  p.poly([[76, 250], [540, 250], [540, 392], [76, 392]], WOOD, 9);
  for (let i = 0; i < 4; i++) p.stroke([[96 + i * 116, 264], [96 + i * 116, 382]], 6, "#4c3a26");
  const cover = [[70, 252], [80, 160], [130, 104], [228, 80], [372, 80], [474, 104], [530, 160], [544, 252]] as P2[];
  p.shade(cover, CANVAS, CANVAS_D, -Math.PI / 2, 240);
  p.poly(cover, null, 9);
  for (let i = 1; i < 5; i++) p.arc(306, 252, 60 + i * 42, 158, 180, 360, 5, "#8d7f5b");
  // cab
  p.poly([[548, 392], [548, 236], [586, 168], [760, 168], [806, 240], [806, 392]], OLIVE, 10);
  p.poly([[596, 238], [756, 238], [756, 316], [596, 316]], "#b7d2dc", 9);
  p.poly([[606, 248], [670, 248], [620, 306], [606, 306]], "#dcebf0", 0);
  p.stroke([[676, 238], [676, 316]], 7);
  p.poly([[560, 250], [596, 242], [596, 392], [560, 392]], OLIVE_D, 0);
  p.stroke([[748, 264], [772, 264]], 8);
  // hood + grille + lights
  p.poly([[806, 268], [894, 268], [900, 300], [900, 392], [806, 392]], OLIVE, 10);
  p.poly([[878, 282], [900, 282], [900, 386], [878, 386]], "#2c3037", 8);
  for (let i = 0; i < 4; i++) p.stroke([[884, 296 + i * 22], [898, 296 + i * 22]], 5, "#8994a0");
  p.ell(848, 300, 22, 24, "#ffe08a", 8);
  // mudguards
  p.arc(240, 438, 100, 100, 188, 352, 22, OLIVE_D); p.arc(240, 438, 100, 100, 188, 352, 12, OLIVE);
  p.arc(730, 438, 100, 100, 188, 352, 22, OLIVE_D); p.arc(730, 438, 100, 100, 188, 352, 12, OLIVE);
  // bumper
  p.poly([[872, 420], [930, 420], [930, 444], [872, 444]], "#3d434c", 8);
  // platform on top of cab for the mounted gun
  p.poly([[570, 160], [770, 160], [762, 140], [580, 140]], "#3d434c", 8);
  g.restore();
};

// ================================================================ EFFECT CARDS (unlit)
export const fxFlash = (p: Pen) => {
  const g = p.g, pts: P2[] = [];
  for (let i = 0; i < 24; i++) { const a = (TAU * i) / 24, r = i % 2 ? 58 : (i % 4 === 0 ? 190 : 120); pts.push([200 + r * Math.cos(a), 200 + r * Math.sin(a)]); }
  p.poly(pts, "#ffb52e", 0);
  for (let i = 0; i < 24; i++) { const a = (TAU * i) / 24, r = i % 2 ? 30 : (i % 4 === 0 ? 130 : 80); pts[i] = [200 + r * Math.cos(a), 200 + r * Math.sin(a)]; }
  p.poly(pts, "#fff3b0", 0);
  p.ell(200, 200, 48, 48, "#ffffff", 0);
};
/** soft puff drawn white; the card material tints it (dust / smoke) */
export const fxPuff = (p: Pen) => {
  const g = p.g;
  for (const [x, y, r, a] of [[150, 190, 100, 0.85], [230, 140, 110, 0.8], [300, 200, 95, 0.75], [210, 220, 120, 0.85], [110, 240, 70, 0.6], [330, 250, 70, 0.6]] as const) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(0.6, `rgba(255,255,255,${a * 0.55})`); gr.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
};
export const fxFeather = (p: Pen) => {
  p.stroke([[40, 190], [120, 110], [210, 60]], 8, "#e8dcc8");
  for (let i = 0; i < 12; i++) {
    const t = 0.12 + i * 0.07, x = 40 + 170 * t, y = 190 - 130 * Math.pow(t, 0.8);
    const l = 50 * Math.sin(Math.PI * t) + 12;
    p.poly(blade(x, y, x - 36 * t + 18, y - l - 14, 9), i % 2 ? "#b08a68" : "#c9a37d", 5);
    p.poly(blade(x, y, x + 40 * t - 8, y + l * 0.7, 8), i % 2 ? "#a37e5e" : "#bb9670", 5);
  }
  p.stroke([[40, 190], [120, 110], [210, 60]], 8, "#e8dcc8");
};
export const fxNote = (p: Pen) => {
  p.ell(96, 250, 46, 34, "#fff3d0", 9, -0.35); p.stroke([[138, 236], [138, 80]], 14, "#fff3d0"); p.stroke([[138, 84], [210, 110], [206, 156]], 18, "#fff3d0");
  p.ell(96, 250, 46, 34, null, 9, -0.35); p.poly(ellPts(96, 250, 46, 34, -0.35), null, 9);
};
export const fxStar = (p: Pen) => {
  const pts: P2[] = [];
  for (let i = 0; i < 16; i++) { const a = (TAU * i) / 16, r = i % 2 ? 34 : 110; pts.push([128 + r * Math.cos(a), 128 + r * Math.sin(a)]); }
  p.poly(pts, "#ffe27a", 0); p.ell(128, 128, 26, 26, "#ffffff", 0);
};
export const fxBlob = (p: Pen) => { // soft dark contact blob
  const g = p.g, gr = g.createRadialGradient(100, 100, 0, 100, 100, 100);
  gr.addColorStop(0, "rgba(40,26,44,0.62)"); gr.addColorStop(0.55, "rgba(40,26,44,0.38)"); gr.addColorStop(1, "rgba(40,26,44,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 200, 200);
};
export const fxCasing = (p: Pen) => { p.poly([[18, 30], [86, 22], [90, 46], [22, 56]], "#e8b84a", 7); p.poly([[86, 22], [106, 12], [112, 34], [90, 46]], "#c9962f", 6); };
export const fxWheat = (p: Pen) => { // wheat tuft card (world prop, unlit painted)
  for (let i = 0; i < 7; i++) {
    const x = 50 + i * 26 + (i % 3) * 6, top = 70 + (i % 2) * 40, sway = (i - 3) * 14;
    p.stroke([[x, 300], [x + sway * 0.4, 190], [x + sway, top + 20]], 8, "#a67f2c");
    for (let k = 0; k < 5; k++) p.ell(x + sway * (0.6 + k * 0.1), top + 16 + k * 20, 12, 16, "#e9bd52", 5, 0.3);
  }
};
