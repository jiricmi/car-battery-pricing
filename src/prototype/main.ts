// PROTOTYPE (#148, #149), throwaway, never merge.
// B2, the picked direction, on every screen: `?phone=1&scene=<key of scenes.ts>&scheme=auto|light|dark`.
// The pink strip steps through the scenes; ⌨ switches how the pinned display behaves while the keyboard is open.
// Ruled out by the user, in this branch's history: A (Material You), C (Receipt), D (A + B).
import "./base.css";
import "@fontsource/barlow/400.css";
import "@fontsource/barlow/500.css";
import "@fontsource/barlow/600.css";
import "@fontsource/barlow/700.css";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "./b.css";
import "./warm.css";
import "./rest.css";
import { h } from "../app/dom.ts";
import { applyColours } from "./palette.ts";
import { btn, F, onDraw, resetLives, S, set, toast } from "./model.ts";
import { applyScene, KEYS, SCENES } from "./scenes.ts";
import { operatorPage, pricesPage, settings } from "./rest.ts";
import { B } from "./b.ts";

export type Direction = { name: string; zapis(): HTMLElement; mesice(): HTMLElement; detail(): HTMLElement; editor(): HTMLElement; tab(label: string, tab: string, active: boolean): (Node | string)[] };
const TABS = [["zapis", "Zápis"], ["mesice", "Měsíce"], ["nastaveni", "Nastavení"]] as const;
const SCHEMES = { auto: "auto", light: "světlý", dark: "tmavý" };

const root = document.querySelector<HTMLElement>("#app")!;
const q = new URLSearchParams(location.search);
const bare = q.has("bare");
if (!bare && !q.has("phone") && innerWidth >= 1000) location.replace("style.html");
let scene = KEYS.find((k) => k === q.get("scene")) ?? KEYS[0]!;
let small = q.get("kb") !== "full";
function show(key: string, tell = true): void {
  scene = key;
  const url = new URL(location.href);
  url.searchParams.set("scene", key);
  url.searchParams.set("scheme", S.scheme);
  history.replaceState(null, "", url);
  applyScene(key);
  set({}, true, tell);
}
const go = (step: number) => show(KEYS[(KEYS.indexOf(scene) + step + KEYS.length) % KEYS.length]!);

onDraw(() => {
  resetLives();
  const d: Direction = B;
  const page = S.page !== "";
  root.className = "proto";
  Object.assign(root.dataset, { v: "B2", pub: S.pub, bare: String(bare), kind: S.kind, scheme: S.scheme, page: String(page), small: String(small) });
  document.documentElement.dataset.v = "B2";
  applyColours(document.documentElement, S.green, S.pub);
  document.documentElement.dataset.scheme = S.scheme;
  const nextScheme = S.scheme === "auto" ? "light" : S.scheme === "light" ? "dark" : "auto";
  const picker = h("select", { "aria-label": "Obrazovka" }, ...KEYS.map((k, i) => h("option", { value: k, selected: k === scene }, `${i + 1} ${SCENES[k]!.name}`)));
  picker.addEventListener("change", () => show(picker.value));
  const y = scrollY;
  root.replaceChildren(
    h("div", { class: "p-bar" }, btn("", () => go(-1), "‹"), picker, btn("", () => go(1), "›"),
      btn("p-scheme", () => { small = !small; set({}); }, `⌨ ${small ? "malý" : "celý"}`),
      btn("p-scheme", () => set({ scheme: nextScheme }), SCHEMES[S.scheme])),
    S.page === "editor" ? d.editor() : S.page === "detail" ? d.detail() : S.page === "operator" ? operatorPage() : S.page === "prices" ? pricesPage()
      : S.tab === "zapis" ? d.zapis() : S.tab === "mesice" ? d.mesice() : settings(),
    page ? "" : h("nav", { class: "tabs", "aria-label": "Hlavní navigace" }, ...TABS.map(([tab, label]) => {
      const b = btn("tab", () => set({ tab, page: "" }, true), ...d.tab(label, tab, S.tab === tab));
      if (S.tab === tab) b.setAttribute("aria-current", "page");
      return b;
    })),
  );
  if (S.toast === "ok") toast("Zapsáno veřejně: 38,40 kWh · ≈ 545,60 Kč (odhad)", false, true);
  if (S.toast === "error") toast("Složka pro zálohy není dostupná. Vyberte ji znovu v Nastavení.", true, true);
  scrollTo(0, y);
});

// The keyboard shrinks the page (as in the app's WebView). Then the tab bar leaves and the pinned display gets small.
let [tallest, width] = [innerHeight, innerWidth];
function keyboard(): void {
  if (innerWidth !== width) [tallest, width] = [innerHeight, innerWidth];
  tallest = Math.max(tallest, innerHeight);
  const el = document.activeElement;
  const typing = el instanceof HTMLInputElement && el.type !== "date";
  const is = String(typing && innerHeight < tallest * 0.78);
  if (root.dataset.kb === is) return;
  root.dataset.kb = is;
  if (is === "true") requestAnimationFrame(() => el!.scrollIntoView({ block: "center" }));
}
addEventListener("resize", keyboard);
addEventListener("focusin", keyboard);
onkeydown = (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
  if (e.key === "ArrowLeft") go(-1);
  if (e.key === "ArrowRight") go(1);
};
addEventListener("message", (e) => {
  if (e.origin !== location.origin || e.source !== parent || parent === window) return;
  if (e.data.F) {
    // The other phone moved: the same state here, each keeps its own scheme.
    const { scheme } = S;
    Object.assign(F, e.data.F);
    set({ ...e.data.S, scheme }, false, false);
    return;
  }
  Object.assign(S, { green: e.data.green, pub: e.data.pub });
  show(e.data.scene, false);
});
show(scene, false);
