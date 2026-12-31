// PROTOTYPE (#148). The colours: hodinoid's neutrals, green for Home and a second colour for Public to choose from.
// Every value is [light, dark].
export type Pair = readonly [light: string, dark: string];
export const NEUTRAL = {
  bg: ["#f3ede0", "#1b1b1a"], raised: ["#e6dece", "#2d2d2b"], line: ["#c9bfab", "#474743"],
  text: ["#1c1a16", "#f4eee1"], muted: ["#625c50", "#aaa598"], inv: ["#fff8ec", "#1b1b1a"],
  danger: ["#a3152f", "#ff8d8d"], "on-danger": ["#fff8ec", "#2b0408"],
} satisfies Record<string, Pair>;
/** `fill` with `on` on top of it; `ink`: the colour as text on the background; `warn`: minutes over the limit on `fill`. */
export type Colour = { name: string; fill: Pair; on: Pair; ink: Pair; warn: Pair };
const colour = (name: string, fill: Pair, on: Pair, rest: Partial<Colour> = {}): Colour => ({ name, fill, on, ink: fill, warn: ["#f7e463", "#6e0020"], ...rest });
export const GREENS = {
  zelena: colour("Zelená (vybraná)", ["#1d6a35", "#52cf72"], ["#fff8ec", "#04170a"]),
  limetka: colour("Limetková", ["#4a6608", "#abd943"], ["#fff8ec", "#121a00"]),
  smaragd: colour("Smaragdová", ["#0a6650", "#35cfa0"], ["#fff8ec", "#00190f"]),
};
export const PUBS = {
  oranzova: colour("Oranžová", ["#b03c0c", "#ff7038"], ["#fff8ec", "#1b0a02"], { ink: ["#a8390b", "#ff7038"] }),
  modra: colour("Modrá (vybraná)", ["#22509e", "#7db0ff"], ["#fff8ec", "#03122b"]),
  zluta: colour("Žlutá", ["#f3c62f", "#f7d64f"], ["#1c1a16", "#1b1500"], { ink: ["#6b5000", "#f7d64f"], warn: ["#8a0f2c", "#8a0f2c"] }),
  fialova: colour("Fialová", ["#5b3a9e", "#bca2ff"], ["#fff8ec", "#150a33"]),
  kremova: colour("Krémová (předchozí)", ["#1c1a16", "#f4eee1"], ["#fff8ec", "#1b1b1a"], { warn: ["#ffb3c1", "#a30f35"] }),
};
export type GreenKey = keyof typeof GREENS;
export type PubKey = keyof typeof PUBS;
export const GREEN_KEYS = Object.keys(GREENS) as GreenKey[];
export const PUB_KEYS = Object.keys(PUBS) as PubKey[];

export function applyColours(el: HTMLElement, green: GreenKey, pub: PubKey): void {
  const put = (name: string, [light, dark]: Pair) => el.style.setProperty(`--${name}`, `light-dark(${light}, ${dark})`);
  for (const [name, pair] of Object.entries(NEUTRAL)) put(name, pair);
  const [g, p] = [GREENS[green], PUBS[pub]];
  put("green", g.fill); put("on-green", g.on);
  put("pub", p.fill); put("on-pub", p.on); put("pub-ink", p.ink); put("pub-warn", p.warn);
}

const lum = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string): number => {
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
