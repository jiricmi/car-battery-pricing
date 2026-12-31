// PROTOTYPE (#150), throwaway. Launcher icon and splash screen: five marks (?v=A…E) × background (?ink=) × splash (?splash=),
// on a made-up home screen, light and dark. Tapping the icon plays home → splash → app.
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./icon.css";
import { h } from "../app/dom.ts";
import { INKS, mark, MARKS, type Ink } from "./marks.ts";

const SPLASHES: Record<string, string> = { znak: "Znak na pozadí aplikace", kruh: "Ikona v kruhu", plna: "Celá v barvě ikony", nic: "Jen pozadí aplikace" };
// Only what an AnimatedVectorDrawable can do on Android 12+: paths scaled and revealed by a clip, within 1 s.
const ANIMS: Record<string, string> = { uder: "Úder blesku", nabiti: "Nabití odspodu", blazen: "Úplně šílená", zadna: "Bez animace" };
const MASKS: Record<string, string> = { kruh: "Kruh", squircle: "Zaoblený čtverec" };
const VIEWS: Record<string, string> = { home: "Plocha", splash: "Splash", app: "Aplikace" };
type Scheme = "dark" | "light";
const q = new URLSearchParams(location.search);
const from = (key: string, of: object, or: string) => (Object.hasOwn(of, q.get(key) ?? "") ? q.get(key)! : or);
const st = { v: from("v", MARKS, "A"), ink: from("ink", INKS, "zelena"), splash: from("splash", SPLASHES, "znak"), anim: from("anim", ANIMS, "uder"), mask: from("mask", MASKS, "kruh"), view: from("view", VIEWS, "home"), themed: q.get("themed") === "1", scheme: (q.get("scheme") ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark")) as Scheme };

const svg = (code: string, cls = "") => { const el = h("span", { class: `svg ${cls}` }); el.innerHTML = code; return el; };
const button = (label: string, on: boolean, tap: () => void) => { const b = h("button", { class: "o", type: "button", "aria-pressed": String(on) }, label); b.addEventListener("click", tap); return b; };
const MONO: Record<Scheme, Ink> = { light: { bg: "#dde1f9", stem: "#414659", bolt: "#414659" }, dark: { bg: "#2f3347", stem: "#c1c5dd", bolt: "#c1c5dd" } };
const APP: Record<Scheme, Ink> = { light: { bg: "#f3ede0", stem: "#1d6a35", bolt: "#1d6a35" }, dark: { bg: "#1b1b1a", stem: "#52cf72", bolt: "#52cf72" } };

// Neighbours: made-up apps, only shapes and colours a real home screen has around ours.
const OTHERS: [string, string, string, string][] = [
  ["Mapy", "#fff", "#1a9e5c", "M54 34a14 14 0 0 1 14 14c0 11-14 26-14 26S40 59 40 48a14 14 0 0 1 14-14z"], ["Pošta", "#fff", "#d8402f", "M36 42h36v26H36zM36 42l18 14 18-14"],
  ["Hudba", "#111", "#1ed760", "M54 36a18 18 0 1 0 .1 0z"], ["Kalendář", "#fff", "#2f6fe4", "M39 39h30v30H39z"], ["Banka", "#1d3fbb", "#fff", "M36 48l18-12 18 12v4H36zM40 55h5v14h-5zM52 55h5v14h-5zM63 55h5v14h-5z"],
  ["Fotky", "#fff", "#f2b200", "M54 36v18h18a18 18 0 0 0-18-18zM54 72V54H36a18 18 0 0 0 18 18z"], ["Hodinoid", "#ff7038", "#1b0a02", "M38 32h11v17h10V32h11v44H59V59H49v17H38z"],
];
function home(scheme: Scheme): HTMLElement {
  const app = (name: string, code: string, tap?: () => void) => {
    const el = h(tap ? "button" : "span", { class: "app" }, svg(code, `mask ${st.mask}`), name);
    if (tap) el.addEventListener("click", tap);
    return el;
  };
  const other = ([name, bg, fg, d]: (typeof OTHERS)[number]) => {
    const m = MONO[scheme];
    return app(name, `<svg width="56" height="56" viewBox="18 18 72 72" style="background:${st.themed ? m.bg : bg}"><path fill="${st.themed ? m.stem : fg}" d="${d}"/></svg>`);
  };
  const ours = app("Nabito", mark(st.v, st.themed ? MONO[scheme] : INKS[st.ink]!, 56), play);
  return h("div", { class: "home" }, h("b", {}, "9:41"), h("div", { class: "grid" }, ...OTHERS.slice(0, 5).map(other), ours, ...OTHERS.slice(5).map(other)));
}
/** The mad one, mark A only: the stems fall in, the bolt drills in, N gets a shock, somersaults and lands. */
function mad(ink: Ink, size: number, box: number): string {
  const sparks = Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${i * 36 + 18} 54 54)" d="M54 29l3-4-5-2 3-5" fill="none" stroke="${ink.bolt}" stroke-width="2.2"/>`).join("");
  const part = (cls: string, d: string) => `<path class="${cls}" fill="${ink.bolt}" d="${d}"/>`;
  return `<svg width="${size}" height="${size}" viewBox="${54 - box / 2} ${54 - box / 2} ${box} ${box}" style="background:${ink.bg}" aria-hidden="true"><g class="z-sparks">${sparks}</g><g class="z-jump"><g class="z-jolt"><g transform="translate(54 54) scale(.86) translate(-54 -54)">${part("z-l", "M32 30h10v48h-10z")}${part("z-r", "M66 30h10v48h-10z")}${part("z-bolt", "M36.7 30H46L62.5 56H57L71 78H62L45.5 52H51Z")}</g></g></g></svg>`;
}
function splash(scheme: Scheme): HTMLElement {
  const [app, ink] = [APP[scheme], INKS[st.ink]!];
  const el = h("div", { class: "splash" }, st.splash === "nic" ? "" : st.splash === "kruh" ? svg(mark(st.v, ink, 160), "mask kruh") : svg(mark(st.v, st.splash === "plna" ? ink : app, 288, 108)));
  el.classList.add(st.anim);
  const icon = el.querySelector(".svg");
  if (icon && st.anim === "blazen") icon.innerHTML = st.splash === "kruh" ? mad(ink, 160, 72) : mad(st.splash === "plna" ? ink : app, 288, 108);
  if (icon && st.anim === "nabiti") icon.append(icon.firstElementChild!.cloneNode(true));
  el.style.background = st.splash === "plna" ? ink.bg : app.bg;
  return el;
}

const frames = Object.fromEntries((["dark", "light"] as const).map((scheme) => {
  const layer = h("div", { class: "layer" });
  const el = h("figure", { "data-scheme": scheme }, h("div", { class: "phone" }, h("iframe", { title: scheme, src: `./?bare=1&scheme=${scheme}&scene=zapis-doma` }), layer), h("figcaption", {}, scheme === "dark" ? "Tmavý režim" : "Světlý režim"));
  return [scheme, { el, layer }];
})) as unknown as Record<Scheme, { el: HTMLElement; layer: HTMLElement }>;

let timer = 0;
function set(next: Partial<typeof st>): void {
  clearTimeout(timer);
  Object.assign(st, next);
  history.replaceState(null, "", `?${new URLSearchParams({ ...st, themed: st.themed ? "1" : "0" })}`);
  draw();
}
function play(): void {
  set({ view: "splash" });
  timer = window.setTimeout(() => set({ view: "app" }), st.anim === "zadna" ? 700 : st.anim === "blazen" ? 1900 : 1000);
}
const step = (by: number) => { const keys = Object.keys(MARKS); set({ v: keys[(keys.indexOf(st.v) + by + keys.length) % keys.length]! }); };
onkeydown = (e) => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); };

const panel = h("aside", {});
const bar = h("nav", { class: "switch" });
function draw(): void {
  document.body.dataset.scheme = st.scheme;
  for (const scheme of ["dark", "light"] as const) {
    frames[scheme].layer.replaceChildren(st.view === "home" ? home(scheme) : st.view === "splash" ? splash(scheme) : "");
    frames[scheme].layer.hidden = st.view === "app";
  }
  const m = MARKS[st.v]!;
  const group = (title: string, of: Record<string, string>, key: "splash" | "anim" | "mask" | "view") => h("section", {}, h("h2", {}, title), ...Object.entries(of).map(([k, name]) => button(name, st[key] === k, () => set({ [key]: k }))));
  const y = panel.scrollTop;
  panel.replaceChildren(
    h("h1", {}, "Ikona a splash"),
    h("section", {}, h("h2", {}, "Tvar × barva (klepnutím vyber)"), h("div", { class: "matrix" }, ...Object.entries(MARKS).flatMap(([v, { name, note }]) => [
      h("div", {}, h("b", {}, `${v} ${name}`), h("small", {}, note)),
      ...Object.entries(INKS).map(([ink, i]) => {
        const b = h("button", { type: "button", title: i.name, "aria-label": `${name}, ${i.name}`, "aria-pressed": String(v === st.v && ink === st.ink) }, svg(mark(v, i, 48), `mask ${st.mask}`));
        b.addEventListener("click", () => set({ v, ink }));
        return b;
      })]))),
    h("section", {}, h("h2", {}, "Barva"), ...Object.entries(INKS).map(([k, { name }]) => button(name, st.ink === k, () => set({ ink: k })))),
    group("Ukázat", VIEWS, "view"), group("Splash", SPLASHES, "splash"), group("Animace splashe", ANIMS, "anim"), h("section", {}, button("▶ Přehrát spuštění", false, play)), group("Maska launcheru", MASKS, "mask"),
    h("section", {}, h("h2", {}, "Tematické ikony (jednobarevné)"), button("Vypnuté", !st.themed, () => set({ themed: false })), button("Zapnuté", st.themed, () => set({ themed: true }))),
    h("section", {}, h("h2", {}, `${st.v} ${m.name}: velikosti a bezpečný kruh`), h("div", { class: "sizes" },
      svg(mark(st.v, INKS[st.ink]!, 144, 108).replace("</svg>", '<circle cx="54" cy="54" r="33" fill="none" stroke="#f0f" stroke-width=".6"/><circle cx="54" cy="54" r="36" fill="none" stroke="#888" stroke-width=".6"/></svg>')),
      ...[72, 48, 32, 24].map((s) => svg(mark(st.v, INKS[st.ink]!, s), `mask ${st.mask}`)),
      ...(["light", "dark"] as const).map((s) => svg(mark(st.v, MONO[s], 48), `mask ${st.mask}`)))),
  );
  panel.scrollTop = y;
  bar.replaceChildren(button("‹", false, () => step(-1)), h("b", {}, `${st.v} (${m.name})`), button("›", false, () => step(1)), button(st.scheme === "dark" ? "tmavý" : "světlý", false, () => set({ scheme: st.scheme === "dark" ? "light" : "dark" })));
}
draw();
document.body.append(h("main", {}, frames.dark.el, frames.light.el), panel, bar);
