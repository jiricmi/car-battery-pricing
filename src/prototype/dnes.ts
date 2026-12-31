// PROTOTYPE (#148), throwaway. "Dnes": the real app and its real styles in an iframe, on made-up data kept in memory.
// No Price list yet, so the 20. 12. amount is a typed one and the form has no bands.
import "../style.css";
import "../app/forms.css";
import { createController } from "../app/controller.ts";
import { startShell } from "../app/shell.ts";
import { mesiceScreen } from "../screens/mesice.ts";
import { monthDetailPage } from "../screens/mesice/month-detail.ts";
import { nastaveniScreen } from "../screens/nastaveni.ts";
import { zapisScreen } from "../screens/zapis.ts";
import { currentDraft, setDraft } from "../screens/zapis/draft.ts";

const NOW = new Date("2026-12-31T12:00:00");
const q = new URLSearchParams(location.search);
let id = 0;
const common = (date: string, kwh: number, note = "") => ({ id: `s${++id}`, date, kwh, note, created: `${date}T18:00:00.000Z` });
const pct = (date: string, p1: number, p2: number, kwh: number) => ({ ...common(date, kwh), kind: "home", price: 4.03, mode: "pct", p1, p2, cap: 77, loss: 12 });
const kwh = (date: string, value: number, note = "") => ({ ...common(date, value, note), kind: "home", price: 4.03, mode: "kwh" });
const pub = (date: string, value: number, amount: number, place: string, operator: string, power: number, note = "") => ({ ...common(date, value, note), kind: "public", amount, place, operator, power });
let text: string = JSON.stringify({
  format: "car-battery-pricing", schemaVersion: 3, savedAt: NOW.toISOString(), settings: { price: 4.03, battery: { cap: 77, loss: 12 } },
  sessions: [
    pct("2026-12-03", 35, 80, 38.81), pub("2026-12-09", 42.6, 639, "Humpolec, Shell u D1", "Shell", 150), pct("2026-12-14", 20, 80, 51.74),
    pub("2026-12-20", 38.4, 545.6, "Zelený park", "PRE", 150), pub("2026-12-27", 11.2, 0, "Lidl Jihlava", "Lidl", 50, "Při nákupu"),
    { ...kwh("2026-12-29", 12.5, "Po cestě z hor"), updated: "2026-12-30T08:00:00.000Z" },
    kwh("2026-11-10", 206.96), kwh("2026-10-10", 129.35), pub("2026-10-20", 84.2, 1178.8, "Zelený park", "PRE", 150),
    kwh("2026-09-10", 155.22), pub("2026-09-20", 31.5, 409.5, "Humpolec, Shell u D1", "Shell", 150), kwh("2026-08-10", 51.74), pub("2026-08-20", 176.9, 2476.6, "Zelený park", "PRE", 150),
  ],
});
const app = await createController({
  clock: () => new Date(NOW),
  // crypto.randomUUID exists only on https and localhost, not on the LAN address.
  newId: () => `n${++id}`,
  storage: { read: async () => ({ ok: true, text }), write: async (next) => { text = next; return { ok: true }; } },
});
setDraft({ ...currentDraft(NOW), kind: q.get("kind") === "public" ? "public" : "home", p1: "20", p2: "80", publicKwh: "38,4", amount: "545,6", details: { place: "Zelený park", operator: "PRE", operatorOther: false, power: "150", powerOther: false } });
const nav = startShell({ root: document.querySelector<HTMLElement>("#app")!, tabs: [zapisScreen, mesiceScreen, nastaveniScreen], onExit: () => {}, app });
const tab = q.get("tab");
if (tab === "mesice" || tab === "nastaveni") nav.selectTab(tab);
if (tab === "mesice" && q.get("detail") === "1") nav.push(monthDetailPage("2026-12"));
// Lets the switcher open the next direction on the same screen.
document.addEventListener("click", () => setTimeout(() => {
  const at = [...document.querySelectorAll(".tab-bar__tab")].findIndex((b) => b.hasAttribute("aria-current"));
  parent.postMessage({ tab: ["zapis", "mesice", "nastaveni"][at], kind: currentDraft(NOW).kind, detail: document.querySelector(".month-detail") !== null }, location.origin);
}));
