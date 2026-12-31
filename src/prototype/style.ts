// PROTOTYPE (#148), throwaway. The visual language on one page, after hodinoid's prototypes/style:
// two phones (dark, light) kept on the same screen, colour combinations, app icons, contrast, type and rules.
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow/700.css";
import "@fontsource/barlow-condensed/700.css";
import "./style-page.css";
import { h } from "../app/dom.ts";
import { applyColours, contrast, GREEN_KEYS, GREENS, NEUTRAL, PUB_KEYS, PUBS, type GreenKey, type Pair, type PubKey } from "./palette.ts";
import { LOGOS, logo } from "./logos.ts";

const q = new URLSearchParams(location.search);
const st = {
  green: GREEN_KEYS.find((k) => k === q.get("green")) ?? "zelena" as GreenKey, pub: PUB_KEYS.find((k) => k === q.get("pub")) ?? "oranzova" as PubKey,
  tab: "zapis", kind: "public", detail: false,
};
const SCREENS: [string, Partial<typeof st>][] = [["Zápis: Doma", { tab: "zapis", kind: "home", detail: false }], ["Zápis: Veřejně", { tab: "zapis", kind: "public", detail: false }], ["Měsíce", { tab: "mesice", detail: false }], ["Detail měsíce", { tab: "mesice", detail: true }]];
const phones = (["dark", "light"] as const).map((scheme) => h("iframe", { title: scheme === "dark" ? "Tmavý" : "Světlý", src: `./?bare=1&scheme=${scheme}&green=${st.green}&pub=${st.pub}&tab=${st.tab}&kind=${st.kind}` }));
const send = (to: HTMLIFrameElement[]) => to.forEach((p) => p.contentWindow?.postMessage({ ...st }, location.origin));
function set(next: Partial<typeof st>): void {
  Object.assign(st, next);
  history.replaceState(null, "", `?green=${st.green}&pub=${st.pub}`);
  send(phones);
  draw();
}
addEventListener("message", (e) => {
  if (e.origin !== location.origin || !phones.some((p) => p.contentWindow === e.source)) return;
  Object.assign(st, { tab: e.data.tab, kind: e.data.kind, detail: e.data.detail });
  send(phones.filter((p) => p.contentWindow !== e.source));
  draw();
});

const html = (cls: string, code: string) => { const el = h("div", { class: cls }); el.innerHTML = code; return el; };
const pick = (label: string, on: boolean, tap: () => void) => { const b = h("button", { class: "o", type: "button", "aria-pressed": String(on) }, label); b.addEventListener("click", tap); return b; };
const part = (title: string, ...children: (Node | null)[]) => h("section", {}, h("h2", {}, title), ...children);

function combo(green: GreenKey, pub: PubKey): HTMLElement {
  const b = h("button", { class: "combo", type: "button", "aria-pressed": String(green === st.green && pub === st.pub) }, h("b", {}, PUBS[pub].name),
    ...(["dark", "light"] as const).map((scheme) => h("span", { class: `mini ${scheme}` },
      h("span", { class: "home" }, "208 Kč"), h("span", { class: "pub" }, "≈ 545 Kč"), h("span", { class: "bar" }, ...Array.from({ length: 12 }, (_, i) => h("i", { class: i < 4 ? "g" : "p" }))))));
  applyColours(b, green, pub);
  b.addEventListener("click", () => set({ green, pub }));
  return b;
}
function swatches(): HTMLElement {
  const rows: [string, Pair, Pair][] = [
    ["Pozadí", NEUTRAL.bg, NEUTRAL.text], ["Plocha", NEUTRAL.raised, NEUTRAL.text], ["Linka", NEUTRAL.line, NEUTRAL.text], ["Text, vybrané", NEUTRAL.text, NEUTRAL.inv], ["Tlumený text", NEUTRAL.muted, NEUTRAL.bg],
    ["Doma, tlačítka", GREENS[st.green].fill, GREENS[st.green].on], ["Veřejně", PUBS[st.pub].fill, PUBS[st.pub].on],
  ];
  return h("div", { class: "swatches" }, ...rows.flatMap(([name, bg, on]) => [h("span", {}, name), ...[1, 0].map((i) => { const s = h("code", {}, bg[i]!); s.style.background = bg[i]!; s.style.color = on[i]!; return s; })]));
}
function contrasts(): HTMLElement {
  const [g, p] = [GREENS[st.green], PUBS[st.pub]];
  const rows: [string, Pair, Pair][] = [["Text na pozadí", NEUTRAL.text, NEUTRAL.bg], ["Tlumený na ploše", NEUTRAL.muted, NEUTRAL.raised], ["Doma: displej, tlačítko", g.on, g.fill], ["Doma jako text", g.ink, NEUTRAL.bg], ["Doma jako text na ploše", g.ink, NEUTRAL.raised], ["Veřejně: displej", p.on, p.fill], ["Veřejně jako text", p.ink, NEUTRAL.bg], ["Veřejně jako text na ploše", p.ink, NEUTRAL.raised], ["Minuty navíc na displeji", p.warn, p.fill]];
  return h("table", {}, h("tr", {}, h("th", {}), h("th", {}, "tmavý"), h("th", {}, "světlý")), ...rows.map(([name, a, b]) => h("tr", {}, h("td", {}, name), ...[1, 0].map((i) => {
    const c = contrast(a[i]!, b[i]!);
    const aa = h("i", {}, "Aa"); aa.style.background = b[i]!; aa.style.color = a[i]!;
    return h("td", { class: c < 4.5 ? "low" : "" }, aa, ` ${c.toFixed(1).replace(".", ",")}${c < 4.5 ? " málo" : ""}`);
  }))));
}
function icons(): HTMLElement {
  const [g, p] = [GREENS[st.green], PUBS[st.pub]];
  return h("div", { class: "logos" }, ...LOGOS.map(({ name, note }, i) => {
    const green = { bg: g.fill[1], fg: g.on[1], second: "#fff8ec" };
    const dark = { bg: NEUTRAL.bg[1], fg: g.fill[1], second: p.fill[1] };
    const mono = { bg: "#d5e3d3", fg: "#2c4a34", second: "#2c4a34" };
    return h("div", { class: "logo" }, h("div", {}, h("b", {}, name), h("small", {}, note)), html("sizes", logo(i, green, 72, "20px") + logo(i, dark, 72, "20px") + logo(i, green, 44, "50%") + logo(i, dark, 44, "50%") + logo(i, mono, 44, "50%")));
  }));
}
const RULES: [string, string][] = [
  ["Dvě barvy, dva významy.", "Zelená je Doma, druhá barva je Veřejně. Zápis se celý přebarví podle toho, co zapisuješ."],
  ["Vybrané je obrácené.", "Čip, způsob zápisu i pásmo ceníku: krémová na černé, ve světlém režimu naopak."],
  ["Číslo je hlavní.", "Částka je největší věc na obrazovce, haléře poloviční."],
  ["Jeden pruh z článků.", "Baterie, minuty zdarma, poměr Doma / Veřejně."],
  ["Ostré rohy, žádné obrysy ani stíny.", "Plochy dělí barva, řádky tenká linka, části tlustá linka."],
  ["Odhad", "má ≈ před částkou a rámeček „odhad“."],
];
const panel = h("aside", {});
function draw(): void {
  const y = panel.scrollTop;
  panel.replaceChildren(
    h("h1", {}, "Nabito: vizuální jazyk"),
    part("Obrazovka", h("div", {}, ...SCREENS.map(([label, to]) => pick(label, st.tab === to.tab && (to.tab === "mesice" ? st.detail === to.detail : st.kind === to.kind), () => set(to))))),
    part("Druhá barva: Veřejně", h("div", { class: "combos" }, ...PUB_KEYS.map((pub) => combo(st.green, pub)))),
    part("Odstín zelené", h("div", {}, ...GREEN_KEYS.map((k) => pick(GREENS[k].name, st.green === k, () => set({ green: k }))))),
    part("Barvy (tmavý, světlý režim)", swatches()),
    part("Ikona aplikace", icons(), h("p", { class: "note" }, "Zleva: na zelené, na černé, obojí v kruhu a jednobarevná pro tematické ikony Androidu.")),
    part("Písmo", h("p", { class: "t1" }, "1 599,89 Kč"), h("p", { class: "note" }, "Barlow Condensed 700: částky, nadpisy, tlačítka"), h("p", { class: "t2" }, "Žluťoučký kůň nabíjí u dálnice 38,40 kWh"), h("p", { class: "note" }, "Barlow 400–700: všechno ostatní")),
    part("Pravidla", h("ul", {}, ...RULES.map(([a, b]) => h("li", {}, h("b", {}, a), ` ${b}`)))),
    part("Kontrast (text aspoň 4,5)", contrasts()),
  );
  panel.scrollTop = y;
}
draw();
document.body.append(h("main", {}, ...phones.map((p, i) => h("figure", {}, p, h("figcaption", {}, i ? "Světlý režim" : "Tmavý režim")))), panel);
