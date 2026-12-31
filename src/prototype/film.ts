// PROTOTYPE (#150). The film intro, mark A only, on the whole screen over the already loaded app:
// light traces N → N lights up → the camera flies through the bolt → columns of light part and uncover the app.
// Too big for Android's splash icon (a circle in the middle), so it would run in the app, right after a plain system splash.
export const FILM_S = 1.95;
const N = new Path2D("M32 78V30H46L62.5 56H57L66 70.14V30H76V78H62L45.5 52H51L42 37.86V78Z");
const LENGTH = 330;
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const at = (t: number, from: number, to: number) => clamp((t - from) / (to - from));
const inOut = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const out = (x: number) => 1 - (1 - x) ** 3;
const rnd = (i: number) => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
const COLUMNS = 44;

type Look = { bg: string; ink: string; glow: string; hot: string; columns: string[] };
export const LOOKS: Record<"dark" | "light", Look> = {
  dark: { bg: "#1b1b1a", ink: "#52cf72", glow: "#52cf72", hot: "#f3fff0", columns: ["#52cf72", "#2f9f50", "#1d6a35", "#8cf0a3", "#52cf72", "#17502a", "#7db0ff", "#3dbb60", "#d9ffdf"] },
  light: { bg: "#f3ede0", ink: "#1d6a35", glow: "#52cf72", hot: "#52cf72", columns: ["#1d6a35", "#2f9f50", "#52cf72", "#17502a", "#1d6a35", "#8cf0a3", "#22509e", "#258443", "#fff8ec"] },
};

function frame(c: CanvasRenderingContext2D, W: number, H: number, t: number, look: Look): void {
  c.clearRect(0, 0, W, H);
  const trace = inOut(at(t, 0.05, 0.7)), lit = at(t, 0.6, 0.78), fly = at(t, 1.0, 1.45), part = at(t, 1.45, FILM_S);
  // A small step back before the flight, then exponential zoom into the middle of the bolt.
  const unit = (288 / 108) * (1 + 0.06 * at(t, 0.6, 1)) * (1 - 0.1 * Math.sin(Math.PI * at(t, 0.9, 1.12))) * Math.exp(4.4 * fly ** 2.2);
  const place = () => { c.translate(W / 2, H / 2); c.scale(unit, unit); c.translate(-54, -54); };

  const columns = (split: number, alpha: number) => {
    const w = W / COLUMNS;
    for (let i = 0; i < COLUMNS; i++) {
      const side = (i + 0.5) / COLUMNS - 0.5;
      const gone = out(clamp((split * 1.32 - Math.abs(side) * 0.9 - rnd(i) * 0.3) / 0.55));
      if (gone >= 1) continue;
      const width = (w + 1) * (1 - gone), x = (i + 0.5) * w + side * gone * W * 0.5;
      const colour = look.columns[Math.floor(rnd(i + 50) * look.columns.length)]!;
      c.globalAlpha = alpha;
      c.fillStyle = colour;
      c.fillRect(x - width / 2, 0, width, H);
      // A streak of light racing along the column.
      const y = ((rnd(i + 9) + t * (0.9 + rnd(i + 20) * 1.6)) % 1.4 - 0.2) * H, len = H * (0.15 + 0.3 * rnd(i + 31));
      const g = c.createLinearGradient(0, y - len, 0, y + len);
      g.addColorStop(0, "#fff0"); g.addColorStop(0.5, "#ffffffb0"); g.addColorStop(1, "#fff0");
      c.fillStyle = g;
      c.fillRect(x - width / 2, y - len, width, len * 2);
    }
    c.globalAlpha = 1;
  };

  if (part > 0) { columns(part, 1); return; }
  c.fillStyle = look.bg;
  c.fillRect(0, 0, W, H);
  // The room lights up with N.
  const flash = lit * (1 - 0.65 * at(t, 0.78, 1));
  if (flash > 0) {
    const g = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, W * 0.95);
    g.addColorStop(0, look.glow + "88"); g.addColorStop(0.45, look.glow + "22"); g.addColorStop(1, look.glow + "00");
    c.globalAlpha = flash; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  }
  if (lit > 0) {
    c.save(); place(); c.shadowColor = look.glow; c.shadowBlur = 36 * flash; c.globalAlpha = lit; c.fillStyle = look.ink; c.fill(N); c.restore();
    c.save(); place(); c.clip(N); c.setTransform(c.canvas.width / W, 0, 0, c.canvas.height / H, 0, 0);
    columns(0, at(t, 0.95, 1.25));
    // One gleam across N.
    const x = W / 2 + (at(t, 0.7, 1.05) * 2 - 1) * 130, g = c.createLinearGradient(x - 34, 0, x + 34, 24);
    g.addColorStop(0, "#fff0"); g.addColorStop(0.5, "#ffffffcc"); g.addColorStop(1, "#fff0");
    if (fly === 0) { c.fillStyle = g; c.fillRect(0, 0, W, H); }
    c.restore();
  }
  // Two lights run around the outline from opposite ends.
  const line = 1 - at(t, 0.72, 0.95);
  if (line > 0 && trace > 0) {
    c.save(); place(); c.lineJoin = "miter"; c.lineCap = "butt"; c.shadowColor = look.glow; c.globalAlpha = line;
    for (const [start, sign] of [[0, 1], [LENGTH / 2, 1]] as const) {
      const run = (trace * LENGTH) / 2 * sign;
      c.shadowBlur = 18; c.strokeStyle = look.ink; c.lineWidth = 1.1; c.setLineDash([run, LENGTH * 2]); c.lineDashOffset = -start; c.stroke(N);
      const head = Math.min(run, 16);
      c.shadowBlur = 30; c.strokeStyle = look.hot; c.lineWidth = 2; c.setLineDash([head, LENGTH * 2]); c.lineDashOffset = -(start + run - head); c.stroke(N);
    }
    c.restore();
  }
}

/** Plays once; `?t=1.2` freezes one frame. */
export function film(scheme: "dark" | "light"): HTMLCanvasElement {
  const canvas = document.createElement("canvas"), c = canvas.getContext("2d")!;
  const frozen = new URLSearchParams(location.search).get("t");
  let start = 0;
  const tick = (now: number) => {
    if (!canvas.isConnected) return;
    start ||= now;
    const t = frozen ? Number(frozen) : (now - start) / 1000;
    const [W, H, dpr] = [canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2)];
    if (canvas.width !== Math.round(W * dpr)) { canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); }
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    frame(c, W, H, t, LOOKS[scheme]);
    if (t < FILM_S && !frozen) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  return canvas;
}
