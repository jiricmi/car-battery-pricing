// PROTOTYPE (#148), throwaway, never merge.
// Visual directions of Zápis, Měsíce and the month detail on the app's own route:
// `?variant=0|A|B|D&tab=zapis|mesice&kind=home|public&detail=1&scheme=auto|light|dark`.
// 0 is the app as it is now (dnes.html). C (Receipt) was ruled out by the user; it is in this branch's history.
// The switcher sits on top, not at the bottom: the tab bar and the log button are part of what's judged.
import "./base.css";
import "./a.css";
import "./b.css";
import "./d.css";
import { h } from "../app/dom.ts";
import { btn, onDraw, resetLives, S, set } from "./model.ts";
import { A } from "./a.ts";
import { B } from "./b.ts";
import { D } from "./d.ts";

export type Direction = { name: string; zapis(): HTMLElement; mesice(): HTMLElement; detail(): HTMLElement; tab(label: string, tab: string, active: boolean): (Node | string)[] };
const ALL = { A, B, D } satisfies Record<string, Direction>;
const KEYS = ["0", "A", "B", "D"] as const;
const TABS = [["zapis", "Zápis"], ["mesice", "Měsíce"], ["nastaveni", "Nastavení"]] as const;
const SCHEMES = { auto: "podle systému", light: "světlý", dark: "tmavý" };

const root = document.querySelector<HTMLElement>("#app")!;
const go = (step: number) => set({ variant: KEYS[(KEYS.indexOf(S.variant) + step + KEYS.length) % KEYS.length]! });

function now(): HTMLElement {
  const frame = h("iframe", { class: "p-now", title: "Dnešní podoba", src: `dnes.html?tab=${S.tab}&kind=${S.kind}&detail=${S.detail ? 1 : 0}` });
  frame.style.colorScheme = S.scheme === "auto" ? "light dark" : S.scheme;
  return frame;
}
addEventListener("message", (e) => {
  if (e.origin === location.origin && S.variant === "0") Object.assign(S, e.data);
});

onDraw(() => {
  resetLives();
  const d: Direction | null = S.variant === "0" ? null : ALL[S.variant];
  const page = S.detail && S.tab === "mesice";
  root.className = "proto";
  Object.assign(root.dataset, { v: S.variant, kind: S.kind, scheme: S.scheme, page: String(page) });
  document.documentElement.dataset.v = S.variant;
  document.documentElement.dataset.scheme = S.scheme;
  const nextScheme = S.scheme === "auto" ? "light" : S.scheme === "light" ? "dark" : "auto";
  const y = scrollY;
  root.replaceChildren(
    h("div", { class: "p-bar" },
      btn("", () => go(-1), "‹"), h("b", {}, d ? `${S.variant} · ${d.name}` : "Dnes"), btn("", () => go(1), "›"),
      btn("p-scheme", () => set({ scheme: nextScheme }), SCHEMES[S.scheme])),
    ...(!d ? [now()] : [S.tab === "zapis" ? d.zapis()
      : S.tab === "nastaveni" ? h("p", { class: "p-none" }, "Nastavení přijde na řadu až s vybraným směrem.")
      : page ? d.detail() : d.mesice(),
    page ? "" : h("nav", { class: "tabs", "aria-label": "Hlavní navigace" }, ...TABS.map(([tab, label]) => {
      const b = btn("tab", () => set({ tab, detail: false }, true), ...d.tab(label, tab, S.tab === tab));
      if (S.tab === tab) b.setAttribute("aria-current", "page");
      return b;
    }))]),
  );
  scrollTo(0, y);
});
onkeydown = (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.key === "ArrowLeft") go(-1);
  if (e.key === "ArrowRight") go(1);
};
set({});
