// PROTOTYPE (#150). Launcher marks on Android's 108 × 108 adaptive-icon canvas; everything within the safe circle (r = 33 around 54,54).
export type Ink = { stem: string; bolt: string; bg: string };
const p = (d: string, fill: string) => `<path fill="${fill}" fill-rule="evenodd" d="${d}"/>`;
const BOLT = "M43 29H53L60 49H55L65 79L47 57H52.5Z";
const FUSED = "M36.7 30H46L62.5 56H57L71 78H62L45.5 52H51Z";
const cells = (x: number, fill: string) => [0, 1, 2, 3].map((i) => p(`M${x} ${30 + i * 12.5}h9v10.5h-9z`, fill)).join("");
/** Down to the optical size of the neighbours on the home screen. */
const fit = (code: string) => `<g transform="translate(54 54) scale(.86) translate(-54 -54)">${code}</g>`;
const fused = ({ stem, bolt }: Ink) => p("M32 30h10v48h-10zM66 30h10v48h-10z", stem) + p(FUSED, bolt);
const today = "M44,34 L64,34 A5,5 0 0 1 69,39 L69,75 A5,5 0 0 1 64,80 L44,80 A5,5 0 0 1 39,75 L39,39 A5,5 0 0 1 44,34 Z M45,38.5 L63,38.5 A1.5,1.5 0 0 1 64.5,40 L64.5,74 A1.5,1.5 0 0 1 63,75.5 L45,75.5 A1.5,1.5 0 0 1 43.5,74 L43.5,40 A1.5,1.5 0 0 1 45,38.5 Z M48.5,29 L59.5,29 A1.5,1.5 0 0 1 61,30.5 L61,34 L47,34 L47,30.5 A1.5,1.5 0 0 1 48.5,29 Z";
export const MARKS: Record<string, { name: string; note: string; draw(ink: Ink): string }> = {
  A: { name: "Srostlé N", note: "Jeden tvar, šikmá má zlom blesku", draw: (ink) => fit(fused(ink)) },
  B: { name: "Blesk mezi dříky", note: "Špičatý blesk stojí volně, dál je to N", draw: ({ stem, bolt }) => fit(p("M31 30h9v48h-9zM68 30h9v48h-9z", stem) + p(BOLT, bolt)) },
  C: { name: "N z článků", note: "Dříky jsou články z displeje", draw: ({ stem, bolt }) => fit(cells(31, stem) + cells(68, stem) + p(BOLT, bolt)) },
  D: { name: "Baterie s N", note: "Plná baterie, N je vyříznuté", draw: ({ stem, bg }) => p("M46 27h16v4h-16zM35 33h38v46h-38z", stem) + `<g transform="translate(54 56) scale(.62) translate(-54 -54)">${fused({ stem: bg, bolt: bg, bg })}</g>` },
  E: { name: "Dnešní", note: "Dnešní obrys baterie s bleskem v nové barvě", draw: ({ stem, bolt }) => p(today, stem) + p("M57.5,41.5 L46.5,59 L53,59 L50.5,72.5 L61.5,54 L55,54 Z", bolt) },
};
export const INKS: Record<string, Ink & { name: string }> = {
  zelena: { name: "Na zelené", bg: "#52cf72", stem: "#04170a", bolt: "#04170a" },
  tmave: { name: "Na tmavě zelené", bg: "#1d6a35", stem: "#fff8ec", bolt: "#fff8ec" },
  cerna: { name: "Na černé", bg: "#1b1b1a", stem: "#52cf72", bolt: "#52cf72" },
  dve: { name: "Na černé, zelený blesk", bg: "#1b1b1a", stem: "#f4eee1", bolt: "#52cf72" },
  kremova: { name: "Na krémové", bg: "#f3ede0", stem: "#1d6a35", bolt: "#1d6a35" },
};
/** `box` 72: what the launcher shows of the 108 canvas; 108: the whole canvas. */
export const mark = (key: string, ink: Ink, size: number, box = 72): string =>
  `<svg width="${size}" height="${size}" viewBox="${54 - box / 2} ${54 - box / 2} ${box} ${box}" style="background:${ink.bg}" aria-hidden="true">${MARKS[key]!.draw(ink)}</svg>`;
