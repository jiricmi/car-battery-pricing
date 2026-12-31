// PROTOTYPE (#148), throwaway, never merge.
// B (Dashboard), the direction the user picked, being tuned: Zápis, Měsíce and the month detail on the app's own route,
// `?variant=B|B1|B2&tab=zapis|mesice&kind=home|public&detail=1&scheme=auto|light|dark`.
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
import { h } from "../app/dom.ts";
import { btn, onDraw, resetLives, S, set } from "./model.ts";
import { B } from "./b.ts";

export type Direction = { name: string; zapis(): HTMLElement; mesice(): HTMLElement; detail(): HTMLElement; tab(label: string, tab: string, active: boolean): (Node | string)[] };
const ALL = { B: { ...B, name: "B · původní" }, B1: { ...B, name: "B1 · oranžová" }, B2: { ...B, name: "B2 · zelená" } } satisfies Record<string, Direction>;
const KEYS = ["B", "B1", "B2"] as const;
const TABS = [["zapis", "Zápis"], ["mesice", "Měsíce"], ["nastaveni", "Nastavení"]] as const;
const SCHEMES = { auto: "podle systému", light: "světlý", dark: "tmavý" };

const root = document.querySelector<HTMLElement>("#app")!;
const go = (step: number) => set({ variant: KEYS[(KEYS.indexOf(S.variant) + step + KEYS.length) % KEYS.length]! });

onDraw(() => {
  resetLives();
  const d: Direction = ALL[S.variant];
  const page = S.detail && S.tab === "mesice";
  root.className = "proto";
  Object.assign(root.dataset, { v: S.variant, kind: S.kind, scheme: S.scheme, page: String(page) });
  document.documentElement.dataset.v = S.variant;
  document.documentElement.dataset.scheme = S.scheme;
  const nextScheme = S.scheme === "auto" ? "light" : S.scheme === "light" ? "dark" : "auto";
  const y = scrollY;
  root.replaceChildren(
    h("div", { class: "p-bar" },
      KEYS.length > 1 ? btn("", () => go(-1), "‹") : null, h("b", {}, d.name), KEYS.length > 1 ? btn("", () => go(1), "›") : null,
      btn("p-scheme", () => set({ scheme: nextScheme }), SCHEMES[S.scheme])),
    S.tab === "zapis" ? d.zapis()
      : S.tab === "nastaveni" ? h("p", { class: "p-none" }, "Nastavení přijde na řadu až s vybraným směrem.")
      : page ? d.detail() : d.mesice(),
    page ? "" : h("nav", { class: "tabs", "aria-label": "Hlavní navigace" }, ...TABS.map(([tab, label]) => {
      const b = btn("tab", () => set({ tab, detail: false }, true), ...d.tab(label, tab, S.tab === tab));
      if (S.tab === tab) b.setAttribute("aria-current", "page");
      return b;
    })),
  );
  scrollTo(0, y);
});
onkeydown = (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.key === "ArrowLeft") go(-1);
  if (e.key === "ArrowRight") go(1);
};
set({});
