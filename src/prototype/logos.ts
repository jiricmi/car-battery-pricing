// PROTOTYPE (#148, a first look for #150). App icons on a 96 × 96 canvas: `bg`, the motif in `fg`, `second` for Public.
type Ink = { bg: string; fg: string; second: string };
const cells = (fg: string, second: string) => `<rect x="38" y="15" width="20" height="6" fill="${fg}"/>` + [0, 1, 2, 3, 4].map((i) => `<rect x="27" y="${24 + i * 11.4}" width="42" height="8.6" fill="${i === 0 ? second : fg}"/>`).join("");
const today = `<g transform="translate(-19.3 -20.6) scale(1.25)"><path fill-rule="evenodd" d="M44,34 L64,34 A5,5 0 0 1 69,39 L69,75 A5,5 0 0 1 64,80 L44,80 A5,5 0 0 1 39,75 L39,39 A5,5 0 0 1 44,34 Z M45,38.5 L63,38.5 A1.5,1.5 0 0 1 64.5,40 L64.5,74 A1.5,1.5 0 0 1 63,75.5 L45,75.5 A1.5,1.5 0 0 1 43.5,74 L43.5,40 A1.5,1.5 0 0 1 45,38.5 Z"/><path d="M48.5,29 L59.5,29 A1.5,1.5 0 0 1 61,30.5 L61,34 L47,34 L47,30.5 A1.5,1.5 0 0 1 48.5,29 Z"/><path d="M57.5,41.5 L46.5,59 L53,59 L50.5,72.5 L61.5,54 L55,54 Z"/></g>`;
export const LOGOS: { name: string; note: string; draw(ink: Ink): string }[] = [
  { name: "N", note: "Tučné N, sourozenec H z Hodinoidu", draw: ({ fg }) => `<path fill="${fg}" d="M28 21h14l13 31V21h13v54H54L41 44v31H28z"/>` },
  { name: "N s bleskem", note: "Šikmá N je blesk", draw: ({ fg }) => `<path fill="${fg}" d="M22 21h12v54H22zM62 21h12v54H62z"/><path fill="${fg}" d="M36 21h9l9 23h-6l12 31h-9L42 51h6z"/>` },
  { name: "Články", note: "Pruh z displeje jako baterie; horní článek je Veřejně", draw: ({ fg, second }) => cells(fg, second) },
  { name: "Blesk", note: "Jen blesk, hranatý", draw: ({ fg }) => `<path fill="${fg}" d="M54 14 26 54h18l-6 28 32-42H51z"/>` },
  { name: "Dnešní", note: "Dnešní ikona v nové barvě", draw: ({ fg }) => `<g fill="${fg}">${today}</g>` },
];
export const logo = (i: number, ink: Ink, size: number, radius: string): string =>
  `<svg width="${size}" height="${size}" viewBox="0 0 96 96" style="border-radius:${radius};background:${ink.bg}" aria-hidden="true">${LOGOS[i]!.draw(ink)}</svg>`;
