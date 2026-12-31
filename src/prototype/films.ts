// PROTOTYPE (#150). Four electric intros, mark A only, on the whole screen over the already loaded app. Common: light draws N.
// Too big for Android's splash icon (a circle in the middle), so they would run in the app, right after a plain system splash.
type C = CanvasRenderingContext2D;
type P = [x: number, y: number];
export type Scheme = "dark" | "light";
type Look = { bg: string; ink: string; glow: string; hot: string; text: string };
const LOOKS: Record<Scheme, Look> = {
  dark: { bg: "#1b1b1a", ink: "#52cf72", glow: "#52cf72", hot: "#f3fff0", text: "#f4eee1" },
  light: { bg: "#f3ede0", ink: "#1d6a35", glow: "#3fbf62", hot: "#3fbf62", text: "#1c1a16" },
};
const U = 288 / 108, LENGTH = 330;
const N = new Path2D("M32 78V30H46L62.5 56H57L66 70.14V30H76V78H62L45.5 52H51L42 37.86V78Z");
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const at = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const out = (x: number) => 1 - (1 - x) ** 3;
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };

type F = { c: C; W: number; H: number; t: number; look: Look; display: DOMRect | null };
const inN = ({ c, W, H }: F, draw: () => void, zoom = 1) => { c.save(); c.translate(W / 2, H / 2); c.scale(U * zoom, U * zoom); c.translate(-54, -54); draw(); c.restore(); };
const sx = ({ W }: F, x: number) => W / 2 + (x - 54) * U;
const sy = ({ H }: F, y: number) => H / 2 + (y - 54) * U;
const fill = ({ c, W, H, look }: F) => { c.fillStyle = look.bg; c.fillRect(0, 0, W, H); };
function room({ c, W, H, look }: F, power: number): void {
  if (power <= 0) return;
  const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.95);
  g.addColorStop(0, look.glow + "88"); g.addColorStop(0.45, look.glow + "22"); g.addColorStop(1, look.glow + "00");
  c.save(); c.globalAlpha *= power; c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
}
/** Two lights run around the outline of N from opposite ends. */
function trace(f: F, k: number, alpha = 1): void {
  const { c, look } = f;
  if (k <= 0 || alpha <= 0) return;
  inN(f, () => {
    c.shadowColor = look.glow; c.globalAlpha *= alpha;
    const run = (inOut(k) * LENGTH) / 2, head = Math.min(run, 14) * clamp((1 - k) * 8);
    for (const start of [0, LENGTH / 2]) {
      c.shadowBlur = 18; c.strokeStyle = look.ink; c.lineWidth = 1.1; c.setLineDash([run, LENGTH * 2]); c.lineDashOffset = -start; c.stroke(N);
      if (head <= 0) continue;
      c.shadowBlur = 30; c.strokeStyle = look.hot; c.lineWidth = 2; c.setLineDash([head, LENGTH * 2]); c.lineDashOffset = -(start + run - head); c.stroke(N);
    }
  });
}
const solid = (f: F, alpha: number, glow = 0, zoom = 1) => { if (alpha > 0) inN(f, () => { const { c, look } = f; c.globalAlpha *= alpha; c.shadowColor = look.glow; c.shadowBlur = 40 * glow; c.fillStyle = look.ink; c.fill(N); }, zoom); };
function line(c: C, pts: P[], colour: string, width: number, glow: string, blur: number, alpha = 1): void {
  if (alpha <= 0 || pts.length < 2) return;
  c.save(); c.globalAlpha *= alpha; c.strokeStyle = colour; c.lineWidth = width; c.shadowColor = glow; c.shadowBlur = blur; c.lineJoin = "miter";
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); c.restore();
}
/** The part of a polyline between two fractions of its length. */
function part(pts: P[], from: number, to: number): P[] {
  const len = pts.slice(1).map(([x, y], i) => Math.hypot(x - pts[i]![0], y - pts[i]![1]));
  const all = len.reduce((a, b) => a + b, 0), res: P[] = [];
  let done = 0;
  len.forEach((l, i) => {
    const [a, b] = [clamp((from * all - done) / l), clamp((to * all - done) / l)];
    const [p, q] = [pts[i]!, pts[i + 1]!];
    if (b > a) { if (!res.length) res.push([mix(p[0], q[0], a), mix(p[1], q[1], a)]); res.push([mix(p[0], q[0], b), mix(p[1], q[1], b)]); }
    done += l;
  });
  return res;
}
const arc = ([x1, y1]: P, [x2, y2]: P, seed: number, amp: number): P[] => Array.from({ length: 9 }, (_, i) => {
  const k = i / 8, off = i % 8 ? (rnd(seed + i) - 0.5) * amp : 0, l = Math.hypot(x2 - x1, y2 - y1) || 1;
  return [mix(x1, x2, k) - ((y2 - y1) / l) * off, mix(y1, y2, k) + ((x2 - x1) / l) * off];
});

/** Arcs jump around N, one strike goes through its bolt and splits the screen; the halves slide apart. */
function strike(f: F): void {
  const { c, W, H, t, look } = f;
  const open = inOut(at(t, 1.12, 1.75)), hit = at(t, 0.95, 1.06);
  const crack: P[] = [[W * 0.3, -40], [W * 0.43, H * 0.13], [W * 0.33, H * 0.15], [sx(f, 41), sy(f, 29)], [sx(f, 58.5), sy(f, 54)], [sx(f, 49.5), sy(f, 54)], [sx(f, 67), sy(f, 79)], [W * 0.68, H * 0.83], [W * 0.57, H * 0.85], [W * 0.72, H + 40]];
  for (const side of [-1, 1]) {
    c.save();
    c.translate(side * open * W * 0.95, 0); c.rotate(side * open * 0.06);
    if (t > 1.06) { c.beginPath(); crack.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(W / 2 + side * W * 2, H + 40); c.lineTo(W / 2 + side * W * 2, -40); c.closePath(); c.clip(); }
    fill(f); room(f, at(t, 0.6, 0.7) * 0.7); trace(f, at(t, 0.05, 0.62), 1 - at(t, 0.7, 0.85)); solid(f, at(t, 0.58, 0.66), 0.8);
    if (t > 1.06) line(c, crack, look.hot, 7, look.glow, 30);
    c.restore();
    if (t <= 1.06) break;
  }
  if (t > 0.6 && t < 1.06) for (let i = 0; i < 5; i++) {
    const s = Math.floor(t * 22) * 31 + i * 7, a = rnd(s) * 6.28, r = 74 + rnd(s + 1) * 14, b = a + 0.5 + rnd(s + 2) * 0.7, r2 = 84 + rnd(s + 3) * 34;
    line(c, arc([W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r], [W / 2 + Math.cos(b) * r2, H / 2 + Math.sin(b) * r2], s, 26), look.hot, 1.6, look.glow, 14, 0.9);
  }
  if (hit > 0 && t <= 1.06) line(c, part(crack, 0, hit), look.hot, 6, look.glow, 40);
  const flash = at(t, 1.0, 1.06) * (1 - at(t, 1.06, 1.35));
  if (flash > 0) { c.save(); c.globalAlpha = flash * 0.55; c.fillStyle = look.hot; c.fillRect(0, 0, W, H); c.restore(); }
}

/** N fills like a battery, 0 → 100 %, then grows into the green display of Zápis. */
function charge(f: F): void {
  const { c, W, H, t, look, display } = f;
  const level = inOut(at(t, 0.4, 1.15)), full = at(t, 1.13, 1.2), go = inOut(at(t, 1.28, 1.72)), bye = at(t, 1.7, 1.9);
  c.save(); c.globalAlpha = 1 - at(go, 0.35, 1); fill(f); room(f, 0.25 * level + 0.75 * full * (1 - at(t, 1.2, 1.5))); c.restore();
  if (go === 0) {
    trace(f, at(t, 0.05, 0.6));
    const pop = 1 + 0.09 * Math.sin(Math.PI * at(t, 1.13, 1.28));
    inN(f, () => {
      c.save(); c.clip(N); c.fillStyle = look.ink; c.beginPath();
      const y = 79.5 - level * 52;
      c.moveTo(30, 80); for (let x = 30; x <= 78; x += 1) c.lineTo(x, y + Math.sin(x * 0.32 + t * 16) * 1.6 * (1 - full)); c.lineTo(78, 80); c.fill();
      c.fillStyle = look.hot; for (let i = 0; i < 14; i++) { const by = 79 - ((rnd(i) + t * (0.6 + rnd(i + 5))) % 1) * 50; if (by > y + 2) { c.globalAlpha = 0.75; c.fillRect(32 + rnd(i + 11) * 43, by, 0.9, 2.6); } } // sparks rising in the charge
      c.restore();
    }, pop);
    solid(f, full, full, pop);
    c.save(); c.globalAlpha = at(t, 0.35, 0.5) * (1 - at(t, 1.2, 1.28)); c.fillStyle = look.text; c.textAlign = "center"; c.font = '700 34px "Barlow Condensed"'; c.fillText(`${Math.round(level * 100)} %`, W / 2, H / 2 + 116); c.restore();
    return;
  }
  // The box around N opens into the display; N dissolves in it, both are the same green.
  const from = { x: sx(f, 32), y: sy(f, 30), width: 44 * U, height: 48 * U }, to = display ?? { x: 16, y: 120, width: W - 32, height: 160 };
  const b = { x: mix(from.x, to.x, go), y: mix(from.y, to.y, go), w: mix(from.width, to.width, go), h: mix(from.height, to.height, go) };
  c.save(); c.globalAlpha = 1 - bye; c.fillStyle = look.ink;
  c.save(); c.translate(b.x, b.y); c.scale(b.w / 44, b.h / 48); c.translate(-32, -30); c.fill(N); c.restore();
  c.globalAlpha *= at(go, 0.1, 0.75); c.fillRect(b.x, b.y, b.w, b.h); c.restore();
}

/** An oscilloscope wave ties itself into N, snaps back to a flat line and the line opens the app. */
const SPINE: P[] = [[37, 78], [37, 32], [40.5, 32], [58, 54], [50, 54], [67.5, 76], [71, 76], [71, 30]];
function wave(f: F): void {
  const { c, W, H, t, look } = f;
  const tie = inOut(at(t, 0.45, 0.85)), untie = inOut(at(t, 1.12, 1.36)), open = inOut(at(t, 1.38, 1.85)), k = tie * (1 - untie);
  const gap = open * (H / 2 + 20);
  c.save(); c.beginPath(); c.rect(0, 0, W, H / 2 - gap); c.rect(0, H / 2 + gap, W, H); c.clip(); fill(f); room(f, 0.8 * at(t, 0.8, 0.9) * (1 - untie)); c.restore();
  if (open > 0) { for (const y of [H / 2 - gap, H / 2 + gap]) line(c, [[0, y], [W, y]], look.hot, 3, look.glow, 24, 1 - at(open, 0.7, 1)); return; }
  const count = 180, amp = 46 * (1 - at(t, 1.12, 1.2)) * at(t, 0, 0.12);
  const lens = SPINE.slice(1).map(([x, y], i) => Math.hypot(x - SPINE[i]![0], y - SPINE[i]![1])), all = lens.reduce((a, b) => a + b, 0);
  const spine = (q: number): P => { let d = q * all; for (let i = 0; i < lens.length; i++) { if (d <= lens[i]! || i === lens.length - 1) { const s = clamp(d / lens[i]!); return [sx(f, mix(SPINE[i]![0], SPINE[i + 1]![0], s)), sy(f, mix(SPINE[i]![1], SPINE[i + 1]![1], s))]; } d -= lens[i]!; } return [0, 0]; };
  const pts = Array.from({ length: count + 1 }, (_, i): P => {
    const q = i / count, [nx, ny] = spine(q), env = Math.sin(Math.PI * q);
    return [mix(q * W, nx, k), mix(H / 2 + Math.sin(q * 26 - t * 20) * amp * env, ny, k)];
  });
  const shown = inOut(at(t, 0, 0.45)), lit = at(t, 0.8, 0.9) * (1 - at(t, 1.1, 1.14));
  line(c, part(pts, 0, shown), look.ink, mix(3, 9 * U, at(k, 0.75, 1)), look.glow, 20, 1 - lit);
  if (shown < 1) line(c, part(pts, Math.max(0, shown - 0.06), shown), look.hot, 5, look.glow, 30);
  solid(f, lit, lit);
  if (lit > 0) trace(f, at(t, 0.8, 1.1), lit);
}

/** Current runs along circuit traces from the edges into N; N switches on and its pulse uncovers the app. */
function circuit(f: F): void {
  const { c, W, H, t, look } = f;
  const wires: P[][] = [];
  for (const side of [-1, 1]) {
    [36, 47, 61, 72].forEach((y, i) => { const tx = sx(f, side < 0 ? 32 : 76), ty = sy(f, y), dy = (i - 1.5) * 52, k = tx + side * (10 + 9 * Math.abs(i - 1.5)); wires.push([[side < 0 ? -10 : W + 10, ty + dy], [k + side * Math.abs(dy), ty + dy], [k, ty], [tx, ty]]); });
    for (const x of [37, 71]) { const ty = sy(f, side < 0 ? 30 : 78), tx = sx(f, x), dx = x < 54 ? -34 : 34, k = ty + side * 46; wires.push([[tx + dx, side < 0 ? -10 : H + 10], [tx + dx, k + side * 34], [tx, k], [tx, ty]]); }
  }
  const lit = at(t, 0.8, 0.88), r = inOut(at(t, 1.12, 1.75)) * Math.hypot(W, H) * 0.56;
  const edge = Array.from({ length: 73 }, (_, i): P => { const a = (i / 72) * Math.PI * 2, j = r + (rnd((i % 72) + Math.floor(t * 24) * 80) - 0.5) * 24; return [W / 2 + Math.cos(a) * j, H / 2 + Math.sin(a) * j]; });
  c.save();
  if (r > 0) { c.beginPath(); c.rect(0, 0, W, H); edge.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.clip("evenodd"); }
  fill(f); room(f, lit * 0.9);
  wires.forEach((w, i) => {
    const k = out(at(t, rnd(i) * 0.18, 0.5 + rnd(i) * 0.12));
    line(c, part(w, 0, k), look.ink, 2, look.glow, 6, 0.55 + 0.45 * lit);
    if (k < 1) line(c, part(w, Math.max(0, k - 0.12), k), look.hot, 3.5, look.glow, 22);
    const back = at(t, 0.9, 1.2); // the pulse goes back out
    if (back > 0 && back < 1) line(c, part(w, 1 - back, Math.min(1, 1.18 - back)), look.hot, 4, look.glow, 22);
    const [px, py] = w[1]!; if (k > 0.6) { c.fillStyle = look.bg; c.strokeStyle = look.ink; c.lineWidth = 2; c.fillRect(px - 4, py - 4, 8, 8); c.strokeRect(px - 4, py - 4, 8, 8); }
  });
  inN(f, () => { c.fillStyle = look.bg; c.fill(N); });
  trace(f, at(t, 0.35, 0.82), 1 - at(t, 0.95, 1.1));
  // A tube coming on: two short blinks, then steady.
  solid(f, t > 0.76 && t < 0.8 ? 0.4 : t > 0.84 ? 1 : t > 0.8 ? 0.15 : 0, lit, 1 + 0.06 * Math.sin(Math.PI * at(t, 1.0, 1.2)));
  c.restore();
  if (r > 0) { line(c, edge, look.ink, 6, look.glow, 30, 1 - at(t, 1.6, 1.75)); line(c, edge, look.hot, 2.5, look.glow, 12, 1 - at(t, 1.6, 1.75)); }
}

export const FILMS: Record<string, { name: string; note: string; s: number; draw(f: F): void }> = {
  uder: { name: "1 Úder", note: "Kolem N přeskakují výboje, blesk ho rozřízne a tma se rozevře", s: 1.8, draw: strike },
  nabiti: { name: "2 Nabití", note: "N se nabije na 100 % a roztáhne se do displeje v Zápisu", s: 1.95, draw: charge },
  proud: { name: "3 Proud", note: "Vlna proudu se zaváže do N, napne se v čáru a ta otevře aplikaci", s: 1.9, draw: wave },
  obvod: { name: "4 Obvod", note: "Proud přiteče po spojích, N se rozsvítí a jeho pulz odkryje aplikaci", s: 1.8, draw: circuit },
};

/** Plays once; `?t=1.2` freezes one frame. */
export function film(key: string, scheme: Scheme, display: () => DOMRect | null): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!, { s, draw } = FILMS[key]!;
  const frozen = new URLSearchParams(location.search).get("t");
  let start = 0;
  const tick = (now: number) => {
    if (!canvas.isConnected) return;
    start ||= now;
    const t = frozen ? Number(frozen) : (now - start) / 1000;
    const [W, H, dpr] = [canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2)];
    if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, W, H);
    if (t < s && W) draw({ c, W, H, t, look: LOOKS[scheme], display: display() });
    if (t < s || frozen) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return canvas;
}
